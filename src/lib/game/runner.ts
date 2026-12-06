import { audio } from "@/lib/audio/engine";
import {
  BUG,
  BYTE,
  BYTE_H,
  BYTE_W,
  drawByte,
  drawGrid,
  type EyeMood,
  eachPixel,
  FLY,
  PALETTE,
  SPARK,
} from "@/lib/pixel/sprites";
import { MONTHS } from "@/lib/timeline";

import {
  clamp,
  cloud,
  crescent,
  DATA_CENTER,
  dataCenter,
  disc,
  groundLine,
  hash,
  hills,
  lerp,
  type Palette,
  paletteAt,
  rgb,
  snowfall,
  starfield,
  trees,
} from "./world";

export type GameState = "title" | "run" | "paused" | "done";

/** How a walk ended: the year done, cut short by "Make yours", or out of lives in the endless walk. */
export type FinishOutcome = "won" | "skip" | "over";

export interface GameEvents {
  onFinish?: (result: {
    outcome: FinishOutcome;
    score: number;
    sparks: number;
    stomps: number;
    bumps: number;
  }) => void;
  onLight?: (light: boolean) => void;
  /** Lives left in the endless walk, or `null` while there are none to lose (the year itself). */
  onLives?: (lives: number | null) => void;
  /** `lap` is 0 during the year itself and counts up in the endless walk after it. */
  onMonth?: (month: number, lap: number) => void;
  /** `delta` is what just changed it: negative when a bug knocked points off. */
  onScore?: (score: number, delta: number) => void;
  onState?: (state: GameState) => void;
}

interface Bug {
  alive: boolean;
  /** Walked into it: it can't be stomped (the knockback hop lands on it) or bump again. */
  bumped: boolean;
  phase: number;
  x: number;
}
interface Fly {
  alive: boolean;
  /** Walked into it: it can't be stomped (the knockback hop lands on it) or bump again. */
  bumped: boolean;
  /** Height of its belly above the path, in canvas pixels, before it bobs. */
  lift: number;
  phase: number;
  x: number;
}
interface Pickup {
  lift: number;
  x: number;
}
interface Particle {
  color: string;
  life: number;
  max: number;
  size: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
}
interface Popup {
  bad: boolean;
  life: number;
  text: string;
  x: number;
  y: number;
}

const STEP = 1 / 120;
const GRAVITY = 2900;
const JUMP_V = 900;
const DOUBLE_JUMP_V = 780;
const STOMP_BOUNCE = 640;
/** Points lost for walking into a bug instead of over (or onto) it. */
const BUMP_PENALTY = 50;
/** Bumps the endless walk takes before it ends. */
export const MAX_LIVES = 3;
/** How fast flying bugs close in on their own, on top of the walk. Ground bugs crawl at 40. */
const FLY_SPEED = 70;
/**
 * From round 2 the walk speeds up steadily with time walked, like the dino game:
 * 2.5% of the speed it ended the year at every second, so it doubles in 40
 * seconds and hits the cap after two minutes.
 */
const SPEEDUP_PER_SECOND = 0.025;
/** The endless walk never goes faster than this times its starting speed, fast-forward included. */
const MAX_SPEEDUP = 4;
/** Grace period after unpausing, so a bug right ahead can't land a hit before you react. */
const UNPAUSE_GRACE = 0.6;
/** Byte strolls into the data center at this share of the speed the year ended at. */
const STROLL = 0.7;
/** Fireworks over the data center once Byte is inside, and the gap between them in seconds. */
const FIREWORKS = 4;
const FIREWORK_GAP = 0.3;

/** The spark grown by one pixel on every side: drawn behind it so it reads on light skies. */
const SPARK_OUTLINE = outline(SPARK.rows);

function outline(rows: readonly string[]) {
  const h = rows.length + 2;
  const w = rows[0].length + 2;
  const filled = (x: number, y: number) => rows[y]?.[x] === "#";
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = "";
    for (let x = 0; x < w; x++) {
      const sx = x - 1;
      const sy = y - 1;
      const edge =
        filled(sx - 1, sy) ||
        filled(sx + 1, sy) ||
        filled(sx, sy - 1) ||
        filled(sx, sy + 1);
      row += edge ? "#" : ".";
    }
    out.push(row);
  }
  return out;
}

/**
 * "Walk through 2026": a small endless-runner style walk across the year.
 * Jump over bugs (or land on them), collect sparks, and watch the seasons change.
 * During the year nothing can end the walk early; bumping into a bug only makes you stumble.
 * The endless walk after it has lives, the third bump ends it, and bugs start to fly:
 * low ones to jump over, high ones to stay under.
 */
export class Runner {
  // biome-ignore lint/correctness/noUnusedPrivateClassMembers: read through `const { ctx } = this` in the draw methods.
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private readonly events: GameEvents;
  private readonly still: boolean;

  private width = 0;
  private height = 0;
  private dpr = 1;
  private px = 4;
  private dotStep = 14;
  private groundY = 0;
  private charX = 0;
  private monthLen = 2200;

  state: GameState = "title";
  private time = 0;
  private stateTime = 0;
  private dist = 0;
  private lift = 0;
  private vy = 0;
  private jumps = 0;
  private holding = false;
  private holdTime = 0;
  private fast = false;
  private month = -1;
  private stumble = 0;
  private invulnerable = 0;
  private light = false;
  /** Set once the walk carries on past December 31. */
  private endless = false;
  /** Seconds walked in the endless walk, which sets how much faster it has got. */
  private endlessTime = 0;
  /** Lives left in the endless walk. */
  private lives = MAX_LIVES;
  private outcome: FinishOutcome = "won";
  /** How far Byte has walked past the END mark towards the data center's door, in canvas pixels. */
  private walked = 0;
  /** When Byte made it into the data center (on the `time` clock), or null until then. */
  private litAt: number | null = null;
  private fireworks = 0;

  private bugs: Bug[] = [];
  private flies: Fly[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private nextSpawn = 0;

  private score = 0;
  private sparks = 0;
  private stomps = 0;
  private bumps = 0;
  private combo = 0;

  private raf = 0;
  private last = 0;
  private acc = 0;
  private running = false;

  constructor(
    canvas: HTMLCanvasElement,
    events: GameEvents,
    { still = false } = {}
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D is not available");
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.events = events;
    this.still = still;
    this.measure();
  }

  /* ---------- lifecycle ---------- */

  start() {
    if (this.running) {
      return;
    }
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  measure() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    const small = this.width < 640 || this.height < 520;
    this.px = small ? 3 : 4;
    this.dotStep = small ? 11 : 15;
    this.groundY =
      Math.floor(
        (this.height - clamp(this.height * 0.08, 48, 80)) / this.dotStep
      ) * this.dotStep;
    this.charX = Math.round(clamp(this.width * 0.14, 36, 220));
    this.monthLen = Math.round(2300 * clamp(this.width / 1200, 0.65, 1));
  }

  private get total() {
    return this.monthLen * 12;
  }

  private get scale() {
    return this.px / 4;
  }

  /** Position in the year in months, 0–12. The endless walk loops back to January. */
  private get monthPos() {
    const pos = this.dist / this.monthLen;
    return this.endless && pos > 12 ? pos % 12 : pos;
  }

  /* ---------- input ---------- */

  begin(startMonth = 0) {
    this.dist = clamp(startMonth, 0, 11) * this.monthLen;
    this.lift = 0;
    this.vy = 0;
    this.jumps = 0;
    this.fast = false;
    this.month = -1;
    this.stumble = 0;
    this.invulnerable = 0;
    this.bugs = [];
    this.flies = [];
    this.pickups = [];
    this.particles = [];
    this.popups = [];
    this.nextSpawn = this.dist + this.width * 0.9 + 200;
    this.score = 0;
    this.sparks = 0;
    this.stomps = 0;
    this.bumps = 0;
    this.combo = 0;
    this.endless = false;
    this.endlessTime = 0;
    this.leaveDataCenter();
    this.setLives(MAX_LIVES, false);
    this.events.onScore?.(0, 0);
    this.setState("run");
  }

  /**
   * Pick the walk back up after a pause, or after it ended, keeping the score.
   * Past December the year loops and the endless walk starts with full lives.
   */
  resume() {
    if (this.state === "paused") {
      this.invulnerable = Math.max(this.invulnerable, UNPAUSE_GRACE);
      this.setState("run");
      return;
    }
    if (this.state !== "done" || this.outcome === "over") {
      return;
    }
    if (this.dist >= this.total && !this.endless) {
      this.endless = true;
      this.setLives(MAX_LIVES, true);
      // step back out of the data center's door and walk on from there
      this.dist += this.walked;
    }
    this.walked = 0;
    this.vy = 0;
    this.lift = Math.max(0, this.lift);
    this.invulnerable = 1.2;
    this.nextSpawn = Math.max(this.nextSpawn, this.dist + this.width * 0.7);
    this.setState("run");
  }

  /** Jump, or double jump while in the air. */
  press() {
    if (this.state !== "run") {
      return;
    }
    if (this.jumps === 0 && this.lift <= 0.01) {
      this.vy = JUMP_V * this.scale;
      this.jumps = 1;
      this.holding = true;
      this.holdTime = 0;
      audio.sfx("jump");
    } else if (this.jumps < 2) {
      this.vy = DOUBLE_JUMP_V * this.scale;
      this.jumps = 2;
      this.holding = true;
      this.holdTime = 0;
      audio.sfx("doubleJump");
      this.burst(
        this.charX + (BYTE_W * this.px) / 2,
        this.groundY - this.lift,
        6,
        [PALETTE.paper],
        90
      );
    }
  }

  release() {
    this.holding = false;
  }

  setFast(on: boolean) {
    this.fast = on && this.state === "run";
  }

  /** Freeze the endless walk. Returns false (and does nothing) during the year itself. */
  pause() {
    if (!(this.state === "run" && this.endless)) {
      return false;
    }
    this.fast = false;
    this.holding = false;
    this.setState("paused");
    return true;
  }

  /** End the walk right away (the "Make yours" shortcut). */
  skip() {
    if (this.state === "run") {
      this.finish("skip");
    }
  }

  reset() {
    this.setState("title");
    this.endless = false;
    this.endlessTime = 0;
    this.leaveDataCenter();
    this.setLives(MAX_LIVES, false);
    this.dist = 0;
    this.month = -1;
    this.bugs = [];
    this.flies = [];
    this.pickups = [];
  }

  /** Back to a data center Byte hasn't reached yet: lights off, nobody inside. */
  private leaveDataCenter() {
    this.walked = 0;
    this.litAt = null;
    this.fireworks = 0;
  }

  private setState(state: GameState) {
    this.state = state;
    this.stateTime = 0;
    this.events.onState?.(state);
  }

  private setLives(lives: number, shown: boolean) {
    this.lives = lives;
    this.events.onLives?.(shown ? lives : null);
  }

  private finish(outcome: FinishOutcome) {
    this.fast = false;
    this.outcome = outcome;
    this.setState("done");
    if (outcome === "won") {
      audio.sfx("win");
      this.vy = JUMP_V * this.scale * 0.7;
    }
    this.events.onFinish?.({
      bumps: this.bumps,
      outcome,
      score: this.score,
      sparks: this.sparks,
      stomps: this.stomps,
    });
  }

  /* ---------- simulation ---------- */

  private readonly frame = (now: number) => {
    if (!this.running) {
      return;
    }
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    this.acc += dt;
    while (this.acc >= STEP) {
      this.update(STEP);
      this.acc -= STEP;
    }
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  /** How many times faster than the end of the year the endless walk is going. */
  private speedup() {
    return this.endless
      ? Math.min(MAX_SPEEDUP, 1 + this.endlessTime * SPEEDUP_PER_SECOND)
      : 1;
  }

  private speed() {
    const progress = clamp(this.dist / this.total, 0, 1);
    let v = lerp(330, 440, progress) * clamp(this.width / 1200, 0.65, 1);
    let boost = this.speedup();
    if (this.fast) {
      boost *= 2.3;
    }
    v *= this.endless ? Math.min(MAX_SPEEDUP, boost) : boost;
    if (this.stumble > 0) {
      v *= 0.45;
    }
    return v;
  }

  private update(dt: number) {
    if (this.state === "paused") {
      return;
    }
    this.time += dt;
    this.stateTime += dt;
    this.stumble = Math.max(0, this.stumble - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.updateEffects(dt);

    if (this.state === "title") {
      this.updateLight(0);
      return;
    }
    this.updateJump(dt);
    if (this.state === "done") {
      if (this.outcome === "won") {
        this.walkIn(dt);
      }
      if (this.outcome !== "over") {
        this.celebrate(dt);
      }
      return;
    }
    this.advance(dt);
  }

  /** Particles fall and fade; score popups expire. */
  private updateEffects(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life > p.max) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].life += dt;
      if (this.popups[i].life > 0.9) {
        this.popups.splice(i, 1);
      }
    }
  }

  /** Holding the jump button briefly softens gravity for a higher jump. */
  private updateJump(dt: number) {
    if (this.lift > 0 || this.vy > 0) {
      const holdBoost = this.holding && this.vy > 0 && this.holdTime < 0.24;
      if (holdBoost) {
        this.holdTime += dt;
      }
      this.vy -= GRAVITY * this.scale * (holdBoost ? 0.5 : 1) * dt;
      this.lift += this.vy * dt;
      if (this.lift <= 0) {
        this.lift = 0;
        this.vy = 0;
        this.jumps = 0;
      }
    }
  }

  /**
   * Where the data center stands, just past the END mark with room to walk
   * up to it: its dot step, its left edge and its door's left edge in world x.
   */
  private dataCenter() {
    const step = this.dotStep * 0.55;
    const width = DATA_CENTER.cols * step;
    const gap = Math.max(
      BYTE_W * this.px * 1.5,
      Math.min(this.width * 0.2, this.width - this.charX - width - 16, 360)
    );
    const x = this.total + gap;
    return {
      door: x + DATA_CENTER.door.from * step,
      height: DATA_CENTER.rows * step,
      step,
      width,
      x,
    };
  }

  /** The year is done: once the hop lands, Byte strolls into the data center and the lights come on. */
  private walkIn(dt: number) {
    if (this.litAt !== null || this.lift > 0 || this.vy > 0) {
      return;
    }
    const target = this.dataCenter().door - this.dist;
    this.walked = Math.min(target, this.walked + this.speed() * STROLL * dt);
    if (this.walked >= target) {
      this.litAt = this.time;
      audio.sfx("reveal");
    }
  }

  /** Confetti off the finish-line hop, then fireworks over the data center once Byte is in. */
  private celebrate(dt: number) {
    const confetti = this.outcome === "won" ? 0.6 : 2.2;
    if (this.stateTime < confetti && Math.random() < dt * 24) {
      this.burst(
        this.charX + this.walked + (BYTE_W * this.px) / 2,
        this.groundY - BYTE_H * this.px,
        3,
        [PALETTE.clay, PALETTE.accent, PALETTE.paper],
        420
      );
    }
    if (
      this.litAt === null ||
      this.fireworks >= FIREWORKS ||
      this.time - this.litAt < 0.2 + this.fireworks * FIREWORK_GAP
    ) {
      return;
    }
    this.fireworks++;
    if (this.still) {
      return;
    }
    const { x, width, height } = this.dataCenter();
    const left = x - this.dist + this.charX;
    this.burst(
      left + width * (0.15 + Math.random() * 0.7),
      this.groundY - height - (40 + Math.random() * 70) * this.scale,
      18,
      [PALETTE.clay, PALETTE.accent, PALETTE.paper],
      300
    );
    audio.sfx("firework");
  }

  /** Walk forward through the year: month changes, the finish line, new bugs. */
  private advance(dt: number) {
    if (this.endless) {
      this.endlessTime += dt;
    }
    this.dist += this.speed() * dt;
    const months = Math.floor(this.dist / this.monthLen);
    const month = this.endless ? months % 12 : Math.min(11, months);
    if (month !== this.month) {
      this.month = month;
      this.events.onMonth?.(
        month,
        this.endless ? Math.floor(this.dist / this.total) : 0
      );
      if (this.stateTime > 0.5) {
        audio.sfx("month");
      }
    }
    this.updateLight(this.monthPos);

    if (!this.endless && this.dist >= this.total) {
      this.dist = this.total;
      this.finish("won");
      return;
    }

    while (
      this.nextSpawn < this.dist + this.width + 160 &&
      (this.endless || this.nextSpawn < this.total - 600)
    ) {
      this.spawn();
    }
    this.collide(dt);
  }

  private updateLight(month: number) {
    const light = paletteAt(month).light > 0.5;
    if (light !== this.light) {
      this.light = light;
      this.events.onLight?.(light);
    }
  }

  private spawn() {
    const base =
      lerp(330, 440, clamp(this.nextSpawn / this.total, 0, 1)) *
      clamp(this.width / 1200, 0.65, 1);
    const progress = clamp(this.nextSpawn / this.total, 0, 1);
    this.bugs.push({
      alive: true,
      bumped: false,
      phase: Math.random() * 10,
      x: this.nextSpawn,
    });
    // later in the year bugs come in pairs now and then
    if (progress > 0.4 && Math.random() < 0.25) {
      this.bugs.push({
        alive: true,
        bumped: false,
        phase: Math.random() * 10,
        x: this.nextSpawn + 26 * this.px,
      });
    }
    // gaps stretch with the speed-up so a bug ahead is always the same time
    // away, and a faster, longer jump can still land between two of them
    const gap =
      base * this.speedup() * (1.25 + Math.random() * (1.5 - progress * 0.5));
    // every lap of the endless walk sends a few more flying bugs, half of them
    // low enough to jump over and half high enough to walk under
    const lap = Math.floor(this.nextSpawn / this.total);
    const flying =
      this.endless &&
      lap > 0 &&
      Math.random() < Math.min(0.5, 0.15 + lap * 0.1);
    if (flying) {
      const high = Math.random() < 0.5;
      this.flies.push({
        alive: true,
        bumped: false,
        lift: (high ? 15 + Math.random() * 5 : 3 + Math.random() * 2) * this.px,
        phase: Math.random() * 10,
        // between two ground bugs, so jumping one never means flying into it
        x: this.nextSpawn + gap * 0.8,
      });
    } else if (Math.random() < 0.6) {
      const n = 3 + Math.floor(Math.random() * 3);
      const height = (40 + Math.random() * 90) * this.scale;
      const arc = Math.random() < 0.5;
      for (let i = 0; i < n; i++) {
        this.pickups.push({
          lift:
            height +
            (arc ? Math.sin((i / (n - 1)) * Math.PI) * 40 * this.scale : 0),
          x: this.nextSpawn + gap * 0.45 + i * 44 * this.scale,
        });
      }
    }
    this.nextSpawn += gap;
  }

  private collide(dt: number) {
    if (this.collideBugs(dt) || this.collideFlies(dt)) {
      return;
    }
    this.collectPickups();
  }

  /** Byte's hitbox in world coordinates: x along the walk, heights above the path. */
  private hitbox() {
    const { px } = this;
    return {
      bottom: this.lift,
      left: this.dist + 2 * px,
      right: this.dist + (BYTE_W - 2) * px,
      top: this.lift + 10 * px,
    };
  }

  /** Returns true when a bump ended the walk. */
  private collideBugs(dt: number) {
    const { px } = this;
    const { bottom, left, right } = this.hitbox();
    const bugH = BUG.h * px;
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const bug = this.bugs[i];
      bug.phase += dt;
      bug.x -= 40 * this.scale * dt;
      const bx = bug.x - this.dist + this.charX;
      if (bx < -80) {
        this.bugs.splice(i, 1);
        continue;
      }
      if (!bug.alive || bug.bumped) {
        continue;
      }
      const overlaps =
        right > bug.x + px && left < bug.x + (BUG.w - 1) * px && bottom < bugH;
      if (!overlaps) {
        continue;
      }
      if (this.vy < 0 && bottom > bugH * 0.35) {
        bug.alive = false;
        this.squash(bx + (BUG.w * px) / 2, bugH / 2, bugH, 25);
      } else if (this.invulnerable <= 0) {
        bug.bumped = true;
        if (this.bump()) {
          return true;
        }
      }
    }
    return false;
  }

  /** Returns true when a bump ended the walk. */
  private collideFlies(dt: number) {
    const { px } = this;
    const { bottom, left, right, top } = this.hitbox();
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const fly = this.flies[i];
      fly.phase += dt;
      fly.x -= FLY_SPEED * this.scale * dt;
      const fx = fly.x - this.dist + this.charX;
      if (fx < -80) {
        this.flies.splice(i, 1);
        continue;
      }
      if (!fly.alive || fly.bumped) {
        continue;
      }
      const flyBottom = this.flyLift(fly);
      const flyH = FLY.h * px;
      const overlaps =
        right > fly.x + px &&
        left < fly.x + (FLY.w - 1) * px &&
        bottom < flyBottom + flyH &&
        top > flyBottom;
      if (!overlaps) {
        continue;
      }
      if (this.vy < 0 && bottom > flyBottom + flyH * 0.35) {
        fly.alive = false;
        this.squash(
          fx + (FLY.w * px) / 2,
          flyBottom + flyH / 2,
          flyBottom + flyH,
          50
        );
      } else if (this.invulnerable <= 0) {
        fly.bumped = true;
        if (this.bump()) {
          return true;
        }
      }
    }
    return false;
  }

  private collectPickups() {
    const { px } = this;
    const { bottom, left, right, top } = this.hitbox();
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const sx = p.x - this.dist + this.charX;
      if (sx < -40) {
        this.pickups.splice(i, 1);
        continue;
      }
      const half = 4 * px;
      if (
        right + 6 > p.x - half &&
        left - 6 < p.x + half &&
        top + 8 > p.lift - half &&
        bottom - 8 < p.lift + half
      ) {
        this.pickups.splice(i, 1);
        this.sparks++;
        this.addScore(10, sx, this.groundY - p.lift - 14);
        audio.sfx("spark");
        this.burst(
          sx,
          this.groundY - p.lift,
          7,
          [PALETTE.clay, PALETTE.paper],
          150
        );
      }
    }
  }

  /** Landed on a bug: it pops, Byte bounces, and back-to-back stomps score more. `y` and `top` are heights above the path. */
  private squash(x: number, y: number, top: number, base: number) {
    this.vy = STOMP_BOUNCE * this.scale;
    this.jumps = 1;
    this.combo++;
    this.stomps++;
    this.addScore(base * Math.min(4, this.combo), x, this.groundY - top - 10);
    audio.sfx("stomp");
    this.burst(x, this.groundY - y, 10, [PALETTE.bug, PALETTE.paper], 220);
  }

  /** A flying bug's height right now, bobbing around its lane. */
  private flyLift(fly: Fly) {
    return this.still
      ? fly.lift
      : fly.lift + Math.sin(fly.phase * 3) * 1.5 * this.px;
  }

  /** Walked into a bug: stumble and lose points, and in the endless walk a life. Returns true when that ends the walk. */
  private bump() {
    const { px } = this;
    this.stumble = 0.6;
    this.invulnerable = 1.2;
    this.combo = 0;
    this.bumps++;
    this.vy = 360 * this.scale;
    this.lift = Math.max(this.lift, 1);
    this.addScore(
      -BUMP_PENALTY,
      this.charX + (BYTE_W * px) / 2,
      this.groundY - BYTE_H * px - 10
    );
    audio.sfx("bump");
    this.burst(
      this.charX + (BYTE_W * px) / 2,
      this.groundY - 6 * px,
      8,
      [PALETTE.clay, PALETTE.clayDeep],
      160
    );
    if (!this.endless) {
      return false;
    }
    this.setLives(this.lives - 1, true);
    if (this.lives > 0) {
      return false;
    }
    this.invulnerable = 0;
    this.finish("over");
    return true;
  }

  /** Add (or, for a bump, take away) points. The score never drops below zero. */
  private addScore(points: number, x: number, y: number) {
    const delta = Math.max(points, -this.score);
    if (delta === 0) {
      return;
    }
    this.score += delta;
    this.popups.push({
      bad: delta < 0,
      life: 0,
      text: delta > 0 ? `+${delta}` : `−${-delta}`,
      x,
      y,
    });
    this.events.onScore?.(this.score, delta);
  }

  private burst(
    x: number,
    y: number,
    n: number,
    colors: string[],
    power: number
  ) {
    if (this.still) {
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random()) * power;
      this.particles.push({
        color: colors[i % colors.length],
        life: 0,
        max: 0.4 + Math.random() * 0.6,
        size: Math.random() < 0.5 ? this.px : this.px * 1.5,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - power * 0.5,
        x,
        y,
      });
    }
  }

  /* ---------- drawing ---------- */

  private draw() {
    const { ctx, width: W, height: H, groundY, dotStep: s } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const monthPos = this.state === "title" ? 0 : this.monthPos;
    const pal = paletteAt(monthPos);
    const wx = this.dist;
    const r = s * 0.2;

    ctx.fillStyle = rgb(pal.sky);
    ctx.fillRect(0, 0, W, H);

    starfield(ctx, {
      alpha: pal.stars,
      count: W > 760 ? 70 : 36,
      height: groundY * 0.75,
      still: this.still,
      time: this.time,
      width: W,
    });
    this.drawSkyBodies(pal, monthPos);
    this.drawClouds(pal, wx);

    hills(ctx, {
      amplitude: H * 0.24,
      base: groundY - s,
      color: rgb(pal.far),
      offset: wx * 0.12,
      radius: r * 0.9,
      seed: 1.3,
      step: s,
      wavelength: 260,
      width: W,
    });
    hills(ctx, {
      amplitude: H * 0.17,
      backing: rgb(pal.sky),
      base: groundY - s,
      color: rgb(pal.mid),
      offset: wx * 0.3 + 400,
      radius: r,
      seed: 4.1,
      step: s,
      wavelength: 190,
      width: W,
    });
    trees(ctx, {
      base: groundY - s * 0.5,
      color: rgb(pal.near),
      every: 150,
      offset: wx * 0.6,
      radius: r * 1.05,
      seed: 7,
      snow: pal.snow > 0.4 ? rgb([239, 234, 226], pal.snow * 0.8) : undefined,
      step: s * 0.62,
      width: W,
    });
    hills(ctx, {
      amplitude: s * 2.2,
      base: groundY - s,
      color: rgb(pal.near),
      offset: wx * 0.85,
      radius: r,
      seed: 9.2,
      step: s,
      wavelength: 70,
      width: W,
    });
    this.drawDataCenter(pal);
    groundLine(ctx, {
      color: rgb(pal.ground),
      offset: wx,
      radius: r * 1.25,
      step: s,
      width: W,
      y: groundY,
    });

    this.drawMonthMarks(pal);
    this.drawPickups(pal);
    this.drawBugs();
    this.drawFlies();
    this.drawPlayer();
    this.drawParticles();
    snowfall(ctx, {
      alpha: pal.snow * (this.still ? 0 : 1),
      height: groundY,
      offset: wx,
      time: this.time,
      width: W,
    });
  }

  private drawSkyBodies(pal: Palette, monthPos: number) {
    const { ctx, width: W, height: H, groundY, dotStep: s } = this;
    const radius = Math.min(W, H) * 0.12;
    if (pal.sun > 0.02) {
      const sx = W * lerp(0.62, 0.78, clamp(monthPos / 12, 0, 1));
      const sy = lerp(groundY + radius * 0.4, H * 0.3, pal.sun);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, groundY - s * 0.5);
      ctx.clip();
      disc(
        ctx,
        Math.round(sx),
        Math.round(sy),
        radius,
        s * 0.55,
        s * 0.2,
        PALETTE.clay
      );
      ctx.restore();
    }
    if (pal.moon > 0.02) {
      const mr = Math.min(W, H) * 0.065;
      const mx = W * (W > 760 ? 0.14 : 0.78);
      const my = lerp(groundY, H * 0.42, pal.moon);
      ctx.save();
      ctx.globalAlpha = pal.moon;
      ctx.beginPath();
      ctx.rect(0, 0, W, groundY - s * 0.5);
      ctx.clip();
      crescent(
        ctx,
        Math.round(mx),
        Math.round(my),
        mr,
        s * 0.36,
        s * 0.13,
        "#D6D1C7"
      );
      ctx.restore();
    }
  }

  private drawClouds(pal: Palette, wx: number) {
    const { ctx, width: W, groundY, dotStep: s } = this;
    const color =
      pal.light > 0.5 ? rgb([120, 112, 104], 0.55) : rgb([70, 66, 62], 0.9);
    const span = W + 400;
    const n = W > 760 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const scale = 0.6 + hash(i + 50) * 0.6;
      const drift = this.still ? 0 : this.time * (5 + hash(i + 70) * 6);
      const x =
        ((((hash(i + 60) * span + drift - wx * (0.05 + hash(i + 80) * 0.06)) %
          span) +
          span) %
          span) -
        200;
      const y = Math.round(((0.1 + hash(i + 90) * 0.32) * groundY) / s) * s;
      cloud(ctx, x, y, s * 0.55 * scale, s * 0.17 * scale, color);
    }
  }

  private drawDataCenter(pal: Palette) {
    const { x, step, width } = this.dataCenter();
    const left = x - this.dist + this.charX;
    if (left > this.width || left + width < 0) {
      return;
    }
    const { ctx } = this;
    dataCenter(ctx, {
      base: this.groundY - this.dotStep * 0.3,
      colors: {
        beacon: PALETTE.clay,
        glow: PALETTE.clayDeep,
        light: PALETTE.clay,
      },
      pal,
      power:
        this.litAt === null ? 0 : clamp((this.time - this.litAt) / 0.8, 0, 1),
      step,
      still: this.still,
      time: this.time,
      x: left,
    });
  }

  private drawMonthMarks(pal: Palette) {
    if (this.state === "title") {
      return;
    }
    const { ctx, groundY } = this;
    ctx.font = `500 ${Math.round(10 * Math.max(1, this.scale))}px ui-monospace, "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.fillStyle = rgb(pal.ground);
    const first = Math.max(
      1,
      Math.ceil((this.dist - this.charX - 40) / this.monthLen)
    );
    let last = Math.floor(
      (this.dist - this.charX + this.width + 40) / this.monthLen
    );
    if (!this.endless) {
      last = Math.min(12, last);
    }
    for (let m = first; m <= last; m++) {
      const x = m * this.monthLen - this.dist + this.charX;
      ctx.fillRect(Math.round(x), groundY + 6, 1, 6);
      ctx.fillText(m === 12 ? "END" : MONTHS[m % 12], x, groundY + 26);
    }
  }

  private drawPickups(pal: Palette) {
    const { ctx, px, groundY } = this;
    // paper sparks vanish against a daytime sky, so give them an ink outline that fades in with the light
    const edge = pal.light > 0.02 ? rgb([31, 30, 28], 0.85 * pal.light) : null;
    for (const p of this.pickups) {
      const x = p.x - this.dist + this.charX;
      const bob = this.still ? 0 : Math.sin(this.time * 4 + p.x * 0.05) * 3;
      const left = x - (SPARK.w * px) / 2;
      const top = groundY - p.lift - (SPARK.h * px) / 2 + bob;
      if (edge) {
        drawGrid(ctx, SPARK_OUTLINE, left - px, top - px, px, edge);
      }
      drawGrid(ctx, SPARK.rows, left, top, px, PALETTE.paper);
      ctx.fillStyle = PALETTE.clay;
      ctx.fillRect(
        Math.round(x - px / 2),
        Math.round(groundY - p.lift - px / 2 + bob),
        px,
        px
      );
    }
  }

  private drawBugs() {
    const { ctx, px, groundY } = this;
    for (const bug of this.bugs) {
      if (!bug.alive) {
        continue;
      }
      const x = Math.round(bug.x - this.dist + this.charX);
      const y = groundY - BUG.h * px - Math.round(px * 0.5);
      const step = Math.floor(bug.phase * 8) % 2;
      const rows = step ? BUG.rows : [...BUG.rows.slice(0, 5), ".#.#.#.#."];
      drawGrid(ctx, rows, x, y, px, PALETTE.bug);
      ctx.fillStyle = PALETTE.bugEye;
      ctx.fillRect(x + px, y + 3 * px, px, px);
    }
  }

  private drawFlies() {
    const { ctx, px, groundY } = this;
    for (const fly of this.flies) {
      if (!fly.alive) {
        continue;
      }
      const x = Math.round(fly.x - this.dist + this.charX);
      const lift = this.flyLift(fly);
      const y = Math.round(groundY - lift - FLY.h * px - px * 0.5);
      // a shadow on the path that shrinks with height, so its lane reads at a glance
      const shadow = Math.max(3, FLY.w - Math.round(fly.lift / px / 3)) * px;
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = PALETTE.bug;
      ctx.fillRect(
        x + Math.round((FLY.w * px - shadow) / 2),
        groundY - Math.round(px * 1.5),
        shadow,
        px
      );
      const rows = FLY.frames[this.still ? 0 : Math.floor(fly.phase * 12) % 2];
      const wing = this.light ? PALETTE.bug : PALETTE.bugEye;
      eachPixel(rows, (cx, cy, kind) => {
        const isWing = kind === "w";
        ctx.globalAlpha = isWing ? 0.6 : 1;
        ctx.fillStyle = isWing ? wing : PALETTE.bug;
        ctx.fillRect(x + cx * px, y + cy * px, px, px);
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = PALETTE.bugEye;
      ctx.fillRect(x + 2 * px, y + 3 * px, px, px);
    }
  }

  /** Byte's frame and face for this moment of the walk. */
  private pose(walking: boolean) {
    let frame = BYTE.idle;
    let mood: EyeMood = "open";
    if (this.state === "title") {
      const t = this.time % 4;
      mood = t > 3.85 ? "blink" : "open";
    } else if (this.lift > 0.5) {
      frame = BYTE.air;
    } else if (walking) {
      const cycle = Math.floor(this.time * (this.fast ? 18 : 10)) % 2;
      frame = cycle ? BYTE.walkA : BYTE.walkB;
    }
    if (
      this.stumble > 0 ||
      (this.state === "done" && this.outcome === "over")
    ) {
      mood = "hurt";
    } else if (this.state === "done") {
      mood = "happy";
    }
    return { frame, mood };
  }

  private drawPlayer() {
    const { ctx, px, groundY } = this;
    // walking into the data center at the end of the year
    const entering = this.state === "done" && this.outcome === "won";
    if (entering && this.litAt !== null) {
      return;
    }
    const { frame, mood } = this.pose(
      this.state === "run" || (entering && this.walked > 0)
    );
    if (this.invulnerable > 0 && Math.floor(this.time * 16) % 2 === 0) {
      return;
    }
    const lift = frame.lift ?? 0;
    const y =
      groundY -
      BYTE_H * px -
      Math.round(px * 0.5) -
      Math.round(this.lift) -
      lift * px;
    if (entering) {
      // the doorway swallows Byte as it walks through
      const door = this.dataCenter().door - this.dist + this.charX;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, door, this.height);
      ctx.clip();
    }
    drawByte(ctx, frame, this.charX + this.walked, y, px, {
      look: this.state === "run" || this.walked > 0 ? 1 : 0,
      mood,
    });
    if (entering) {
      ctx.restore();
    }
  }

  private drawParticles() {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.font = `600 ${Math.round(12 * Math.max(1, this.scale))}px ui-monospace, "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    for (const pop of this.popups) {
      ctx.globalAlpha = 1 - pop.life / 0.9;
      if (pop.bad) {
        ctx.fillStyle = this.light ? PALETTE.clayDeep : PALETTE.clay;
      } else {
        ctx.fillStyle = this.light ? PALETTE.ink : PALETTE.paper;
      }
      ctx.fillText(pop.text, pop.x, pop.y - pop.life * 40);
    }
    ctx.globalAlpha = 1;
  }
}
