"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { GithubIcon } from "@hugeicons/core-free-icons";
import { cn } from "cn";

import { DotText } from "@/components/pixel/dot-text";
import { SoundToggle } from "@/components/sound-toggle";
import { Icon } from "@/components/ui/icon";
import { config } from "@/config/site";
import { audio } from "@/lib/audio/engine";
import {
  type FinishOutcome,
  type GameState,
  MAX_LIVES,
  Runner,
} from "@/lib/game/runner";
import { MONTH_NAMES, MONTHS, TIMELINE_2026 } from "@/lib/timeline";

import { MakeYoursSheet } from "./make-yours-sheet";

interface Finish {
  bumps: number;
  outcome: "won" | "over";
  score: number;
  sparks: number;
  stomps: number;
}

/** What the sheet shows: a finished walk, a paused endless walk, or the plain "Make yours". */
type Sheet = Finish | "paused" | "skip" | null;

function finishOf(sheet: Sheet) {
  return typeof sheet === "object" ? sheet : null;
}

const FACT_MS = 4400;

/** How long the walk's ending plays before the sheet opens. "Make yours" mid-walk was a click, so it opens at once. */
const FINISH_DELAY: Record<FinishOutcome, number> = {
  over: 1600,
  skip: 0,
  // the finish-line hop, the walk into the data center, and its fireworks
  won: 3000,
};

const TYPING_TAGS = /^(INPUT|TEXTAREA|SELECT)$/;
const JUMP_KEYS = new Set([" ", "ArrowUp", "w", "W"]);
const FAST_KEYS = new Set(["ArrowRight", "d", "D"]);

/** Keys that belong to something else: shortcuts, text fields, or a focused button's own activation. */
function ignoreKey(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return true;
  }
  const { target } = event;
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable || TYPING_TAGS.test(target.tagName)) {
    return true;
  }
  return (
    target instanceof HTMLButtonElement &&
    (event.key === " " || event.key === "Enter")
  );
}

export function Landing({ prompt, year }: { prompt: string; year: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runnerRef = useRef<Runner | null>(null);
  const finishTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [state, setState] = useState<GameState>("title");
  const [month, setMonth] = useState(0);
  const [score, setScore] = useState(0);
  // bumped on every penalty so the score can replay its "ouch" animation
  const [hit, setHit] = useState(0);
  const [light, setLight] = useState(false);
  const [fact, setFact] = useState<number | null>(null);
  // lives left in the endless walk; null during the year itself
  const [lives, setLives] = useState<number | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [howto, setHowto] = useState(false);
  const [coarse, setCoarse] = useState(false);
  const sheetOpen = sheet !== null;

  /* ---------- game wiring ---------- */

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setCoarse(window.matchMedia("(pointer: coarse)").matches);
    // Next keeps this page alive while another route is shown and re-runs this
    // effect on the way back, so an existing walk carries on where it was.
    const runner =
      runnerRef.current ??
      new Runner(
        canvas,
        {
          onFinish: ({ outcome, ...stats }) => {
            setFact(null);
            const over = outcome === "over";
            if (over) {
              audio.stopMusic();
            }
            finishTimer.current = setTimeout(
              () => setSheet({ ...stats, outcome: over ? "over" : "won" }),
              FINISH_DELAY[outcome]
            );
          },
          onLight: setLight,
          onLives: setLives,
          onMonth: (m, lap) => {
            setMonth(m);
            // the timeline cards belong to the year itself, not the laps after it
            setFact(lap === 0 ? m : null);
          },
          onScore: (next, delta) => {
            setScore(next);
            if (delta < 0) {
              setHit((h) => h + 1);
            }
          },
          onState: setState,
        },
        { still }
      );
    runnerRef.current = runner;
    runner.measure();
    runner.start();
    const onResize = () => runner.measure();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(finishTimer.current);
      window.removeEventListener("resize", onResize);
      runner.stop();
      audio.stopMusic();
    };
  }, []);

  useEffect(() => {
    if (fact === null) {
      return;
    }
    const id = setTimeout(() => setFact(null), FACT_MS);
    return () => clearTimeout(id);
  }, [fact]);

  useEffect(() => {
    if (!howto) {
      return;
    }
    const id = setTimeout(() => setHowto(false), 6000);
    return () => clearTimeout(id);
  }, [howto]);

  const startWalk = useCallback(() => {
    const runner = runnerRef.current;
    if (!runner) {
      return;
    }
    setSheet(null);
    const params = new URLSearchParams(window.location.search);
    const m = Number.parseInt(params.get("m") ?? "", 10);
    runner.begin(Number.isFinite(m) ? m : 0);
    setHowto(true);
    audio.startMusic();
  }, []);

  const keepPlaying = useCallback(() => {
    const runner = runnerRef.current;
    if (!(runner?.state === "done" || runner?.state === "paused")) {
      return;
    }
    setSheet(null);
    runner.resume();
    audio.startMusic();
  }, []);

  /** Pause the endless walk behind the sheet. Does nothing during the year itself. */
  const pauseWalk = useCallback(() => {
    if (!runnerRef.current?.pause()) {
      return false;
    }
    audio.stopMusic();
    setSheet("paused");
    return true;
  }, []);

  /** The endless walk pauses behind the sheet; during the year "Make yours" ends the walk. */
  const openSheet = useCallback(() => {
    if (pauseWalk()) {
      return;
    }
    const runner = runnerRef.current;
    if (runner?.state === "run") {
      runner.skip();
      return;
    }
    setFact(null);
    setSheet("skip");
  }, [pauseWalk]);

  /** Closing the sheet picks a paused walk back up, and sends a finished one back to the title. */
  const closeSheet = useCallback(() => {
    const runner = runnerRef.current;
    if (runner?.state === "paused") {
      keepPlaying();
      return;
    }
    setSheet(null);
    if (runner?.state === "done") {
      runner.reset();
    }
  }, [keepPlaying]);

  /* ---------- input ---------- */

  useEffect(() => {
    const jump = (runner: Runner, event: KeyboardEvent) => {
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      if (runner.state === "run") {
        runner.press();
      } else if (runner.state === "title") {
        startWalk();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const runner = runnerRef.current;
      if (!runner || ignoreKey(event)) {
        return;
      }
      // Escape closes the sheet, or pauses the endless walk and opens it
      if (event.key === "Escape") {
        if (sheetOpen) {
          closeSheet();
        } else {
          pauseWalk();
        }
        return;
      }
      if (sheetOpen) {
        return;
      }
      if (FAST_KEYS.has(event.key)) {
        event.preventDefault();
        runner.setFast(true);
      } else if (JUMP_KEYS.has(event.key)) {
        jump(runner, event);
      }
    };
    const onKeyUp = ({ key }: KeyboardEvent) => {
      if (JUMP_KEYS.has(key)) {
        runnerRef.current?.release();
      } else if (FAST_KEYS.has(key)) {
        runnerRef.current?.setFast(false);
      }
    };
    const onBlur = () => runnerRef.current?.setFast(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [closeSheet, pauseWalk, sheetOpen, startWalk]);

  // touch and mouse: a quick tap jumps, press and hold fast-forwards
  const hold = useRef<{
    timer: ReturnType<typeof setTimeout>;
    held: boolean;
  } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button > 0) {
      return;
    }
    const runner = runnerRef.current;
    if (runner?.state !== "run") {
      return;
    }
    const entry = {
      held: false,
      timer: setTimeout(() => {
        entry.held = true;
        runner.setFast(true);
      }, 240),
    };
    hold.current = entry;
  };
  const onPointerUp = () => {
    const entry = hold.current;
    const runner = runnerRef.current;
    if (!(entry && runner)) {
      return;
    }
    clearTimeout(entry.timer);
    if (entry.held) {
      runner.setFast(false);
    } else {
      runner.press();
      runner.release();
    }
    hold.current = null;
  };

  /* ---------- render ---------- */

  const hudTone = light ? "text-ink/75" : "text-paper/75";
  const beat = fact === null ? null : TIMELINE_2026[fact];

  return (
    <main className="fixed inset-0 select-none overflow-hidden bg-night">
      <canvas
        aria-label={`A walk through ${year} with Byte. Press space or tap to jump.`}
        className="absolute inset-0 size-full touch-none"
        onPointerCancel={onPointerUp}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        ref={canvasRef}
        role="img"
      />
      <div
        aria-hidden="true"
        className="grain fixed inset-0 z-10 opacity-[0.05]"
      />

      {/* HUD */}
      <header
        className={cn(
          "absolute inset-x-0 top-0 z-20 flex items-center gap-3 px-[clamp(14px,3.4vw,44px)] pt-4 font-mono text-[11px] tracking-[0.08em] transition-colors duration-700 sm:gap-4",
          hudTone
        )}
        inert={sheetOpen}
      >
        <span className="flex items-center gap-2 font-semibold uppercase tracking-[0.16em]">
          <span aria-hidden="true" className="text-clay text-sm">
            ✻
          </span>
          {/* phones keep the spark alone, so the controls on the right fit */}
          <span className="hidden sm:inline">Wrapped</span>
        </span>
        <span className="mx-auto flex items-center gap-2.5 uppercase tracking-[0.14em]">
          <span className="sr-only">Month: {MONTH_NAMES[month]}</span>
          <span aria-hidden="true" className="w-8 text-right">
            {MONTHS[month]}
          </span>
          <span aria-hidden="true" className="hidden gap-[3px] sm:flex">
            {MONTHS.map((m, i) => (
              <b
                className={cn(
                  "h-[3px] w-1.5 rounded-full transition-colors sm:w-2.5",
                  state !== "title" && i <= month
                    ? "bg-clay"
                    : "bg-current opacity-25"
                )}
                key={m}
              />
            ))}
          </span>
        </span>
        <span className="flex items-center gap-3 sm:gap-4">
          <Lives left={lives} />
          <span
            className={cn(
              "flex items-center gap-1.5 transition-opacity duration-500",
              state === "title" ? "opacity-0" : "opacity-100"
            )}
          >
            <span aria-hidden="true" className="text-clay text-sm">
              ✦
            </span>
            <span className="sr-only">Score</span>
            <span
              className={cn(
                "inline-block font-semibold text-[13px] tabular-nums tracking-[0.04em] transition-colors duration-700",
                light ? "text-ink" : "text-paper",
                hit > 0 && "score-hit"
              )}
              key={hit}
            >
              {score.toString().padStart(4, "0")}
            </span>
          </span>
          <button
            className="cursor-pointer whitespace-nowrap py-1.5 font-sans font-semibold text-[11px] tracking-[0.06em] shadow-[inset_0_-1px_0_currentColor] transition-colors hover:text-clay"
            onClick={openSheet}
            type="button"
          >
            Make yours
          </button>
          <SoundToggle
            onToggle={(on) => {
              if (on && runnerRef.current?.state === "run") {
                audio.startMusic();
              }
            }}
          />
          <a
            aria-label="Claude Wrapped on GitHub"
            className="hitbox-2 -ml-1.5 grid size-8 place-items-center rounded-full transition-colors hover:text-clay sm:-ml-2.5"
            href={config.socials.github}
            rel="noopener noreferrer"
            target="_blank"
            title="GitHub"
          >
            <Icon icon={GithubIcon} size={16} strokeWidth={1.6} />
          </a>
        </span>
      </header>

      {/* title: inert while hidden, so its buttons leave the tab order with it */}
      <section
        className={cn(
          "absolute inset-x-0 top-[clamp(64px,13vh,140px)] z-20 flex flex-col items-center px-4 text-center transition-[opacity,translate] duration-500 ease-out-expo",
          state === "title" && !sheetOpen
            ? "opacity-100"
            : "pointer-events-none -translate-y-3 opacity-0 motion-reduce:translate-y-0"
        )}
        inert={!(state === "title" && !sheetOpen)}
      >
        <DotText
          className="w-[min(78vw,860px)] text-paper"
          stagger={70}
          text="WRAPPED"
        />
        <h1 className="mt-[clamp(20px,4vh,40px)] text-balance font-serif text-[clamp(1.7rem,4.6vmin,2.9rem)] text-paper leading-[1.1] tracking-[-0.02em]">
          Make <em className="text-clay">your own</em> Claude Wrapped.
        </h1>
        <p className="mt-2.5 max-w-[34em] text-balance text-[clamp(.95rem,2.2vmin,1.1rem)] text-paper/70 leading-[1.45]">
          Your streaks, top projects and Claude personality, straight from your
          Claude Code logs. One prompt, no installs.
        </p>
        <div className="mt-6 flex w-full max-w-[300px] flex-col gap-3.5 sm:max-w-none sm:flex-row sm:justify-center">
          <button className="btn-pixel" onClick={openSheet} type="button">
            Make yours <span aria-hidden="true">→</span>
          </button>
          <button className="btn-ghost" onClick={startWalk} type="button">
            Walk through {year}
            <kbd className="hidden rounded-[3px] bg-paper/12 px-1.5 py-0.5 font-medium text-[10px] text-paper/70 lowercase tracking-[0.06em] sm:inline">
              space
            </kbd>
          </button>
        </div>
      </section>

      {/* how to play */}
      <p
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+14px)] z-20 text-center font-mono text-[11px] transition-opacity duration-500",
          hudTone,
          howto && state === "run" ? "opacity-100" : "opacity-0"
        )}
      >
        {coarse
          ? "Tap to jump · tap again in the air to double jump · hold to speed up"
          : "Space to jump · again in the air to double jump · hold → to speed up"}
      </p>

      {/* month card */}
      <div
        aria-live="polite"
        className={cn(
          "absolute top-[clamp(56px,10vh,96px)] left-1/2 z-20 w-[min(88vw,520px)] -translate-x-1/2 rounded-[3px] border border-ink/20 bg-paper px-5 pt-4 pb-4 text-ink shadow-[0_18px_28px_-18px_rgba(0,0,0,.55)] transition-[opacity,translate,rotate] duration-500 ease-out-expo",
          beat && state === "run"
            ? "-rotate-[1.2deg] opacity-100"
            : "translate-y-2 -rotate-[1.2deg] opacity-0 motion-reduce:translate-y-0"
        )}
      >
        {beat && fact !== null ? (
          <>
            <b className="block font-mono font-semibold text-[11px] text-clay-ink uppercase tracking-[0.16em]">
              {MONTH_NAMES[fact]} {year}
            </b>
            <span className="mt-1 block text-balance font-serif text-[clamp(1.3rem,3.4vmin,1.75rem)] leading-[1.18] tracking-[-0.01em]">
              {beat.headline}
            </span>
            {beat.more ? (
              <em className="mt-2.5 flex items-center gap-2 border-ink/15 border-t pt-2 font-mono text-[12px] text-ink/70 not-italic">
                <span aria-hidden="true" className="text-clay-ink">
                  ✻
                </span>
                {beat.more}
              </em>
            ) : null}
          </>
        ) : null}
      </div>

      {/* year done banner */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-[12%] z-20 text-center font-serif text-[clamp(2.6rem,9vmin,6rem)] leading-none tracking-[-0.03em] transition-[opacity,translate] duration-700 ease-out-expo",
          light ? "text-ink" : "text-paper",
          state === "done" && !sheetOpen
            ? "opacity-100"
            : "translate-y-3 opacity-0 motion-reduce:translate-y-0"
        )}
      >
        <DoneBanner over={lives === 0} />
      </div>

      <MakeYoursSheet
        finish={finishOf(sheet)}
        onClose={closeSheet}
        onContinue={keepPlaying}
        onWalk={startWalk}
        open={sheetOpen}
        paused={sheet === "paused"}
        prompt={prompt}
        year={year}
      />
    </main>
  );
}

/** Hearts for the endless walk: the ones already lost stay behind, faded. */
function Lives({ left }: { left: number | null }) {
  if (left === null) {
    return null;
  }
  return (
    <span className="flex items-center gap-1">
      <span className="sr-only">
        Lives: {left} of {MAX_LIVES}
      </span>
      {Array.from({ length: MAX_LIVES }, (_, i) => (
        <svg
          aria-hidden="true"
          className={cn(
            "size-3.5 transition-[color,opacity] duration-300",
            i < left ? "text-clay" : "opacity-25"
          )}
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row of hearts
          key={i}
          shapeRendering="crispEdges"
          viewBox="0 0 7 6"
        >
          <path
            d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"
            fill="currentColor"
          />
        </svg>
      ))}
    </span>
  );
}

function DoneBanner({ over }: { over: boolean }) {
  return over ? (
    <>
      Game <em className="text-clay">over.</em>
    </>
  ) : (
    <>
      Year <em className="text-clay">wrapped.</em>
    </>
  );
}
