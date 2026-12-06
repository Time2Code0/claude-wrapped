/**
 * The dot-matrix world: everything is drawn as dots on a grid.
 * The look changes over the year, from a snowy January night through a warm
 * summer day and back to a December night.
 */

import { GLYPH_H, textPixels, textWidth } from "@/lib/pixel/font";

const TAU = Math.PI * 2;

export function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return x - Math.floor(x);
}

export function clamp(x: number, min: number, max: number) {
  return Math.min(max, Math.max(min, x));
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [
    Number.parseInt(h.slice(0, 2), 16),
    Number.parseInt(h.slice(2, 4), 16),
    Number.parseInt(h.slice(4, 6), 16),
  ];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function rgb(c: Rgb, alpha = 1) {
  return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;
}

/* ---------- the year's look ---------- */

interface Look {
  at: number;
  far: string;
  ground: string;
  /** 0 = dark ui, 1 = light ui */
  light: number;
  mid: string;
  moon: number;
  near: string;
  sky: string;
  snow: number;
  stars: number;
  sun: number;
}

/** Keyframes along the year, `at` in months (0 = Jan 1, 12 = Dec 31). */
const LOOKS: Look[] = [
  {
    at: 0,
    far: "#232120",
    ground: "#55504A",
    light: 0,
    mid: "#2C2A28",
    moon: 1,
    near: "#3A3734",
    sky: "#191817",
    snow: 0.7,
    stars: 1,
    sun: 0,
  },
  {
    at: 0.9,
    far: "#2B2522",
    ground: "#5E534C",
    light: 0,
    mid: "#38302C",
    moon: 0.6,
    near: "#463B35",
    sky: "#2A2220",
    snow: 0.3,
    stars: 0.6,
    sun: 0.2,
  },
  {
    at: 1.6,
    far: "#A8887A",
    ground: "#8C6A5A",
    light: 1,
    mid: "#9E7B6B",
    moon: 0,
    near: "#8F6E5E",
    sky: "#B9998A",
    snow: 0,
    stars: 0,
    sun: 0.55,
  },
  {
    at: 3,
    far: "#D6CBBB",
    ground: "#A79A88",
    light: 1,
    mid: "#C9BCA9",
    moon: 0,
    near: "#B9AB97",
    sky: "#ECE5D9",
    snow: 0,
    stars: 0,
    sun: 0.85,
  },
  {
    at: 6,
    far: "#E0D3BE",
    ground: "#B0A089",
    light: 1,
    mid: "#D2C2AA",
    moon: 0,
    near: "#C2B097",
    sky: "#F4ECDF",
    snow: 0,
    stars: 0,
    sun: 1,
  },
  {
    at: 8.2,
    far: "#DDC2A4",
    ground: "#AD8F74",
    light: 1,
    mid: "#D0B192",
    moon: 0,
    near: "#C09F81",
    sky: "#EFD9C0",
    snow: 0,
    stars: 0,
    sun: 0.75,
  },
  {
    at: 9.4,
    far: "#B87358",
    ground: "#8F5A45",
    light: 1,
    mid: "#A6654C",
    moon: 0,
    near: "#985B44",
    sky: "#CF8A6A",
    snow: 0,
    stars: 0.1,
    sun: 0.3,
  },
  {
    at: 10.4,
    far: "#3A2B27",
    ground: "#6A5249",
    light: 0,
    mid: "#45332E",
    moon: 0.7,
    near: "#523D36",
    sky: "#2B211F",
    snow: 0,
    stars: 0.7,
    sun: 0,
  },
  {
    at: 12,
    far: "#232120",
    ground: "#55504A",
    light: 0,
    mid: "#2C2A28",
    moon: 1,
    near: "#3A3734",
    sky: "#191817",
    snow: 1,
    stars: 1,
    sun: 0,
  },
];

export interface Palette {
  far: Rgb;
  ground: Rgb;
  light: number;
  mid: Rgb;
  moon: number;
  near: Rgb;
  sky: Rgb;
  snow: number;
  stars: number;
  sun: number;
}

export function paletteAt(month: number): Palette {
  const m = clamp(month, 0, 12);
  let i = 1;
  while (i < LOOKS.length - 1 && LOOKS[i].at < m) {
    i++;
  }
  const a = LOOKS[i - 1];
  const b = LOOKS[i];
  const t = clamp((m - a.at) / (b.at - a.at || 1), 0, 1);
  const s = t * t * (3 - 2 * t);
  return {
    far: mixRgb(hexToRgb(a.far), hexToRgb(b.far), s),
    ground: mixRgb(hexToRgb(a.ground), hexToRgb(b.ground), s),
    light: lerp(a.light, b.light, s),
    mid: mixRgb(hexToRgb(a.mid), hexToRgb(b.mid), s),
    moon: lerp(a.moon, b.moon, s),
    near: mixRgb(hexToRgb(a.near), hexToRgb(b.near), s),
    sky: mixRgb(hexToRgb(a.sky), hexToRgb(b.sky), s),
    snow: lerp(a.snow, b.snow, s),
    stars: lerp(a.stars, b.stars, s),
    sun: lerp(a.sun, b.sun, s),
  };
}

/* ---------- primitives ---------- */

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

function hillHeight(x: number, wavelength: number, seed: number) {
  return (
    (Math.sin(x / wavelength + seed) * 0.55 +
      Math.sin(x / (wavelength * 0.43) + seed * 2.1) * 0.3 +
      Math.sin(x / (wavelength * 0.19) + seed * 4.7) * 0.15) *
      0.5 +
    0.5
  );
}

interface HillOptions {
  amplitude: number;
  backing?: string;
  base: number;
  color: string;
  offset: number;
  radius: number;
  seed: number;
  step: number;
  wavelength: number;
  width: number;
}

/** Rolling hills of dots, filled down to `base`. */
export function hills(ctx: CanvasRenderingContext2D, o: HillOptions) {
  const first = Math.floor(o.offset / o.step);
  const shift = o.offset - first * o.step;
  const cols = Math.ceil(o.width / o.step) + 2;
  if (o.backing) {
    ctx.fillStyle = o.backing;
    for (let k = -1; k < cols; k++) {
      const top = Math.round(
        (hillHeight((first + k) * o.step, o.wavelength, o.seed) * o.amplitude) /
          o.step
      );
      ctx.fillRect(
        Math.floor(k * o.step - shift - o.step / 2),
        o.base - top * o.step - o.step / 2,
        Math.ceil(o.step) + 1,
        top * o.step + o.step
      );
    }
  }
  ctx.fillStyle = o.color;
  ctx.beginPath();
  for (let k = -1; k < cols; k++) {
    const x = k * o.step - shift;
    const top = Math.round(
      (hillHeight((first + k) * o.step, o.wavelength, o.seed) * o.amplitude) /
        o.step
    );
    for (let j = top; j >= 0; j--) {
      dot(ctx, x, o.base - j * o.step, o.radius);
    }
  }
  ctx.fill();
}

/** The dotted path everyone walks on. */
export function groundLine(
  ctx: CanvasRenderingContext2D,
  {
    width,
    y,
    step,
    radius,
    offset,
    color,
  }: {
    width: number;
    y: number;
    step: number;
    radius: number;
    offset: number;
    color: string;
  }
) {
  const shift = offset - Math.floor(offset / step) * step;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let x = -shift; x < width + step; x += step) {
    dot(ctx, x, y, radius);
  }
  ctx.fill();
}

const PINE = [1, 1, 3, 3, 5, 5, 7, 7];

/** Dot pine trees scattered along the ground. */
export function trees(
  ctx: CanvasRenderingContext2D,
  {
    width,
    base,
    step,
    radius,
    offset,
    every,
    seed,
    color,
    snow,
  }: {
    width: number;
    base: number;
    step: number;
    radius: number;
    offset: number;
    every: number;
    seed: number;
    color: string;
    snow?: string;
  }
) {
  const first = Math.floor(offset / every) - 1;
  const count = Math.ceil(width / every) + 3;
  for (let k = 0; k < count; k++) {
    const id = first + k;
    if (hash(id * 3.7 + seed) < 0.3) {
      continue;
    }
    const size = 0.7 + hash(id * 1.9 + seed) * 0.6;
    const x = id * every + hash(id + seed * 9) * every * 0.6 - offset;
    const s = step * size;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let t = 0; t < 2; t++) {
      dot(ctx, x, base - (t + 1) * s, radius * size);
    }
    for (let i = 0; i < PINE.length; i++) {
      const n = PINE[i];
      const y = base - (2 + PINE.length - i) * s;
      for (let c = 0; c < n; c++) {
        dot(ctx, x + (c - (n - 1) / 2) * s, y, radius * size);
      }
    }
    ctx.fill();
    if (snow) {
      ctx.fillStyle = snow;
      ctx.beginPath();
      for (let i = 0; i < PINE.length; i += 2) {
        const n = PINE[i];
        const y = base - (2 + PINE.length - i) * s;
        dot(ctx, x - ((n - 1) / 2) * s, y, radius * size);
        dot(ctx, x + ((n - 1) / 2) * s, y, radius * size);
      }
      ctx.fill();
    }
  }
}

/** A dot-matrix disc: the sun or the moon. */
export function disc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  step: number,
  r: number,
  color: string
) {
  const n = Math.ceil(radius / step);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      if (i * i + j * j <= n * n + n * 0.4) {
        dot(ctx, cx + i * step, cy + j * step, r);
      }
    }
  }
  ctx.fill();
}

/** A crescent moon: a disc of dots with a bite taken out of it. */
export function crescent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  step: number,
  r: number,
  color: string
) {
  const n = Math.ceil(radius / step);
  const bx = n * 0.55;
  const by = -n * 0.3;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const inside = i * i + j * j <= n * n + n * 0.4;
      const bitten = (i - bx) ** 2 + (j - by) ** 2 <= (n * 0.92) ** 2;
      if (inside && !bitten) {
        dot(ctx, cx + i * step, cy + j * step, r);
      }
    }
  }
  ctx.fill();
}

const CLOUD: [number, number][] = [
  [2, 3],
  [1, 6],
  [0, 8],
  [1, 6],
];

export function cloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  step: number,
  r: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let row = 0; row < CLOUD.length; row++) {
    const [indent, length] = CLOUD[row];
    for (let c = 0; c < length; c++) {
      dot(ctx, x + (indent + c) * step, y + row * step, r);
    }
  }
  ctx.fill();
}

export function starfield(
  ctx: CanvasRenderingContext2D,
  {
    width,
    height,
    count,
    time,
    alpha,
    still,
  }: {
    width: number;
    height: number;
    count: number;
    time: number;
    alpha: number;
    still: boolean;
  }
) {
  if (alpha <= 0.01) {
    return;
  }
  ctx.fillStyle = "#B8B2A8";
  for (let i = 0; i < count; i++) {
    const twinkle = still
      ? 0.8
      : 0.55 +
        0.45 * Math.sin(time * (0.6 + hash(i + 31) * 1.6) + hash(i) * 40);
    ctx.globalAlpha = alpha * twinkle;
    ctx.beginPath();
    dot(
      ctx,
      hash(i * 2.1 + 4) * width,
      hash(i * 5.3 + 4) * height,
      0.8 + hash(i + 77) * 1.2
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Falling snow: a fixed set of flakes that drift and wrap around. */
export function snowfall(
  ctx: CanvasRenderingContext2D,
  {
    width,
    height,
    time,
    alpha,
    offset,
  }: {
    width: number;
    height: number;
    time: number;
    alpha: number;
    offset: number;
  }
) {
  if (alpha <= 0.01) {
    return;
  }
  ctx.fillStyle = "#EFEAE2";
  for (let i = 0; i < 70; i++) {
    const speed = 18 + hash(i + 5) * 30;
    const x =
      (((hash(i + 1) * width +
        Math.sin(time * 0.7 + i) * 14 -
        offset * (0.3 + hash(i + 9) * 0.4)) %
        width) +
        width) %
      width;
    const y = (hash(i + 2) * height + time * speed) % height;
    ctx.globalAlpha = alpha * (0.4 + hash(i + 3) * 0.6);
    ctx.beginPath();
    dot(ctx, x, y, 1 + hash(i + 4) * 1.2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---------- the data center at the end of the year ---------- */

/**
 * The Anthropic data center the year ends at, as a dot grid.
 * "#" wall, "=" trim, "u" a rooftop cooling unit, "f" its fan, "|" the mast,
 * "b" its beacon, "S" the sign board, "k" a window onto the server racks,
 * "l" a status light in it, "D" the open door.
 */
const DATA_CENTER_ROWS = [
  "..................................b.....",
  "..................................|.....",
  "....uuuuuuu......uuuuuuu..........|.....",
  "....uffuffu......uffuffu..........|.....",
  "========================================",
  "########################################",
  "###SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS###",
  "###SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS###",
  "###SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS###",
  "###SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS###",
  "########################################",
  "##===========###########################",
  "##=DDDDDDDDD=###kkkkk##kkkkk##kkkkk#####",
  "##=DDDDDDDDD=###klllk##klllk##klllk#####",
  "##=DDDDDDDDD=###klllk##klllk##klllk#####",
  "##=DDDDDDDDD=###klllk##klllk##klllk#####",
  "##=DDDDDDDDD=###klllk##klllk##klllk#####",
  "##=DDDDDDDDD=###klllk##klllk##klllk#####",
  "##=DDDDDDDDD=###kkkkk##kkkkk##kkkkk#####",
  "##=DDDDDDDDD=###########################",
  "##=DDDDDDDDD=###########################",
  "===DDDDDDDDD============================",
];

const SIGN = "ANTHROPIC";
const SNOW: Rgb = [239, 234, 226];

/** The data center's size in cells, and its door: columns `from` up to (not including) `to`, open from row `top` down. */
export const DATA_CENTER = {
  cols: DATA_CENTER_ROWS[0].length,
  door: { from: 3, to: 12, top: 12 },
  rows: DATA_CENTER_ROWS.length,
};

function cellsOf(kinds: string) {
  const out: [number, number, string][] = [];
  DATA_CENTER_ROWS.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (kinds.includes(row[x])) {
        out.push([x, y, row[x]]);
      }
    }
  });
  return out;
}

const DC_SOLID = cellsOf("#=ufSkl|bD");
const DC_DOTS = cellsOf("#=uf|");
const DC_LIGHTS = cellsOf("l");
/** The top cell of every column of roof, where snow settles. */
const DC_ROOF = Array.from({ length: DATA_CENTER.cols }, (_, x) =>
  DATA_CENTER_ROWS.findIndex((row) => "#=u".includes(row[x]))
).flatMap((y, x) => (y < 0 ? [] : [[x, y] as const]));

type CellCenter = (cx: number, cy: number) => readonly [number, number];

/** The racks' status lights blink on and off, busier once the power is up. */
function statusLights(
  ctx: CanvasRenderingContext2D,
  {
    at,
    dark,
    light,
    power,
    r,
    still,
    time,
  }: {
    at: CellCenter;
    dark: Rgb;
    light: string;
    power: number;
    r: number;
    still: boolean;
    time: number;
  }
) {
  const rate = still ? 0 : 1.5 + power * 4;
  const duty = 0.4 + power * 0.45;
  const lit: (typeof DC_LIGHTS)[number][] = [];
  ctx.fillStyle = rgb(dark);
  ctx.beginPath();
  DC_LIGHTS.forEach((cell, i) => {
    const tick = Math.floor(time * rate + hash(i + 400) * 10);
    if (hash(i * 7.3 + tick * 1.7) < duty) {
      lit.push(cell);
    } else {
      const [dx, dy] = at(cell[0], cell[1]);
      dot(ctx, dx, dy, r);
    }
  });
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  for (const [cx, cy] of lit) {
    const [dx, dy] = at(cx, cy);
    dot(ctx, dx, dy, r);
  }
  ctx.fill();
}

const BOARD_LEFT = DATA_CENTER_ROWS[6].indexOf("S");
const BOARD_TOP = DATA_CENTER_ROWS.findIndex((row) => row.includes("S"));
const BOARD_W = DATA_CENTER_ROWS[6].lastIndexOf("S") - BOARD_LEFT + 1;
const BOARD_H = DATA_CENTER_ROWS.filter((row) => row.includes("S")).length;

/** The sign on the board, in finer dots: the first `lit` letters are on. `x`, `y` = the building's top-left. */
function sign(
  ctx: CanvasRenderingContext2D,
  {
    lit,
    off,
    on,
    step,
    x,
    y,
  }: {
    lit: number;
    off: string;
    on: string;
    step: number;
    x: number;
    y: number;
  }
) {
  const fs = step * 0.5;
  const tx =
    x + BOARD_LEFT * step + (BOARD_W * step - textWidth(SIGN) * fs) / 2;
  const ty = y + BOARD_TOP * step + (BOARD_H * step - GLYPH_H * fs) / 2;
  for (const lights of [false, true]) {
    ctx.fillStyle = lights ? on : off;
    ctx.beginPath();
    for (const [fx, fy, index] of textPixels(SIGN)) {
      if (index < lit === lights) {
        dot(ctx, tx + (fx + 0.5) * fs, ty + (fy + 0.5) * fs, fs * 0.38);
      }
    }
    ctx.fill();
  }
}

/**
 * The data center, standing on `base` with its left edge at `x`.
 * `power` runs 0 → 1 once Byte is inside: the sign lights up letter by letter,
 * the racks get busy and the doorway glows.
 */
export function dataCenter(
  ctx: CanvasRenderingContext2D,
  {
    x,
    base,
    step,
    pal,
    power,
    time,
    still,
    colors,
  }: {
    x: number;
    base: number;
    step: number;
    pal: Palette;
    power: number;
    time: number;
    still: boolean;
    colors: { light: string; glow: string; beacon: string };
  }
) {
  const top = base - DATA_CENTER.rows * step;
  const r = step * 0.36;
  const at: CellCenter = (cx, cy) =>
    [x + (cx + 0.5) * step, top + (cy + 0.5) * step] as const;
  const wall = pal.ground;
  const trim = mixRgb(pal.ground, SNOW, 0.18);
  const dark = mixRgb(pal.near, pal.sky, 0.5);
  const board = mixRgb(pal.sky, [0, 0, 0], 0.35);
  const doorway = mixRgb(board, hexToRgb(colors.glow), power * 0.42);

  // backing, so the hills and trees behind don't show between the dots
  for (const [cx, cy, kind] of DC_SOLID) {
    if ("Skl".includes(kind)) {
      ctx.fillStyle = rgb(board);
    } else if (kind === "D") {
      ctx.fillStyle = rgb(doorway);
    } else {
      ctx.fillStyle = rgb(pal.sky);
    }
    ctx.fillRect(
      Math.floor(x + cx * step),
      Math.floor(top + cy * step),
      Math.ceil(step) + 1,
      Math.ceil(step) + 1
    );
  }

  const paint = (color: Rgb | string, kinds: string) => {
    ctx.fillStyle = typeof color === "string" ? color : rgb(color);
    ctx.beginPath();
    for (const [cx, cy, kind] of DC_DOTS) {
      if (kinds.includes(kind)) {
        const [dx, dy] = at(cx, cy);
        dot(ctx, dx, dy, r);
      }
    }
    ctx.fill();
  };
  paint(wall, "#u");
  paint(trim, "=|");
  paint(dark, "f");

  statusLights(ctx, {
    at,
    dark: mixRgb(board, wall, 0.3),
    light: colors.light,
    power,
    r,
    still,
    time,
  });

  // the beacon on the mast
  const [bx, by] = at(DATA_CENTER_ROWS[0].indexOf("b"), 0);
  ctx.fillStyle = still || time % 1.4 < 0.7 ? colors.beacon : rgb(dark);
  ctx.beginPath();
  dot(ctx, bx, by, r * 1.2);
  ctx.fill();

  if (pal.snow > 0.4) {
    ctx.fillStyle = rgb(SNOW, pal.snow * 0.8);
    ctx.beginPath();
    for (const [cx, cy] of DC_ROOF) {
      const [dx, dy] = at(cx, cy);
      dot(ctx, dx, dy, r);
    }
    ctx.fill();
  }

  sign(ctx, {
    lit: power * SIGN.length,
    off: rgb(mixRgb(board, wall, 0.45)),
    on: colors.light,
    step,
    x,
    y: top,
  });
}
