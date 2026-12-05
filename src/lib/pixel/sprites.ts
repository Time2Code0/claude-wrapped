/**
 * Pixel sprites as string grids. "#" body, "s" shade, "a" accent, "." empty.
 * Eyes are drawn separately so the same body can blink, look around or wince.
 */

export const PALETTE = {
  accent: "#F2C4A8",
  bug: "#5B5650",
  bugEye: "#E9E3D8",
  clay: "#D97757",
  clayDeep: "#B85C3D",
  ink: "#1F1E1C",
  paper: "#F5F1EA",
} as const;

export interface SpriteFrame {
  eyeY: number;
  lift?: number;
  rows: readonly string[];
}

/** Byte, the site's companion: a little clay box with a sprout antenna. 16 × 12. */
export const BYTE_W = 16;
export const BYTE_H = 12;
export const BYTE_EYES = [5, 10] as const;

const top = ["......a.........", "......#.........", "..############.."];
const middle = [
  "..############..",
  "..############..",
  "################",
  "################",
  "..############..",
  "..ssssssssssss..",
];

export const BYTE: Record<
  "idle" | "walkA" | "walkB" | "air" | "duck",
  SpriteFrame
> = {
  air: {
    eyeY: 3,
    rows: [
      "......a.........",
      "#.....#........#",
      "#.############.#",
      "################",
      "..############..",
      "..############..",
      "..############..",
      "..############..",
      "..############..",
      "..ssssssssssss..",
      "...##......##...",
      "................",
    ],
  },
  duck: {
    eyeY: 6,
    rows: [
      "................",
      "................",
      "................",
      "......a.........",
      "..############..",
      "..############..",
      "################",
      "################",
      "..############..",
      "..ssssssssssss..",
      "...#.#....#.#...",
      "...#.#....#.#...",
    ],
  },
  idle: {
    eyeY: 3,
    rows: [...top, ...middle, "...#.#....#.#...", "...#.#....#.#..."],
  },
  walkA: {
    eyeY: 3,
    rows: [...top, ...middle, "...#.#....#.#...", "...#......#....."],
  },
  walkB: {
    eyeY: 3,
    lift: 1,
    rows: [...top, ...middle, "...#.#....#.#...", ".....#......#..."],
  },
};

/** A small beetle: the bugs you hop over (or squash). 9 × 6. */
export const BUG = {
  h: 6,
  rows: [
    "..#...#..",
    "...#.#...",
    ".#######.",
    "#########",
    ".#######.",
    "#.#.#.#.#",
  ],
  w: 9,
};

/** A flying bug for the endless walk, wings up and down. "w" is a wing. 9 × 6. */
export const FLY = {
  frames: [
    [
      "ww.....ww",
      ".ww...ww.",
      "..w###w..",
      ".#######.",
      "..#####..",
      "...#.#...",
    ],
    [
      ".........",
      ".........",
      "..w###w..",
      "w#######w",
      "ww#####ww",
      "...#.#...",
    ],
  ],
  h: 6,
  w: 9,
} as const;

/** A collectible spark. 7 × 7. */
export const SPARK = {
  h: 7,
  rows: [
    "...#...",
    ".#.#.#.",
    "..###..",
    "#######",
    "..###..",
    ".#.#.#.",
    "...#...",
  ],
  w: 7,
};

/** A pixel heart. 7 × 6. */
export const HEART = {
  h: 6,
  rows: [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
  w: 7,
};

/** A mug with a curl of steam. "s" is the steam. 7 × 7. */
export const CUP = {
  h: 7,
  rows: [
    "..s.s..",
    ".s.s...",
    "######.",
    "#####.#",
    "#####.#",
    "######.",
    ".####..",
  ],
  w: 7,
};

/** You, a little pixel person. 9 × 15. "h" is hair, "e" an eye. */
export const PERSON = {
  h: 15,
  rows: [
    "..hhhhh..",
    ".hhhhhhh.",
    ".h#####h.",
    "..#e#e#..",
    "..#####..",
    "...###...",
    ".#######.",
    "#########",
    "#.#####.#",
    "#.#####.#",
    "..#####..",
    "..##.##..",
    "..##.##..",
    "..##.##..",
    "..##.##..",
  ],
  w: 9,
};

type Paint = (x: number, y: number, kind: string) => void;

/** Colour for one of Byte's pixels: "s" shade, "a" accent, anything else the body. */
export function pixelColor(kind: string, body: string) {
  if (kind === "s") {
    return PALETTE.clayDeep;
  }
  if (kind === "a") {
    return PALETTE.accent;
  }
  return body;
}

/** Walk a sprite grid and call paint for every non-empty pixel. */
export function eachPixel(rows: readonly string[], paint: Paint) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const kind = row[x];
      if (kind !== ".") {
        paint(x, y, kind);
      }
    }
  }
}

export type EyeMood = "open" | "blink" | "hurt" | "happy";

/** Draw Byte on a canvas. x, y = top-left in canvas pixels, px = size of one sprite pixel. */
export function drawByte(
  ctx: CanvasRenderingContext2D,
  frame: SpriteFrame,
  x: number,
  y: number,
  px: number,
  {
    mood = "open",
    look = 0,
    body = PALETTE.clay,
  }: { mood?: EyeMood; look?: number; body?: string } = {}
) {
  const ox = Math.round(x);
  const oy = Math.round(y);
  eachPixel(frame.rows, (cx, cy, kind) => {
    ctx.fillStyle = pixelColor(kind, body);
    ctx.fillRect(ox + cx * px, oy + cy * px, px, px);
  });
  ctx.fillStyle = PALETTE.ink;
  const ey = frame.eyeY;
  for (const ex of BYTE_EYES) {
    const ax = ox + (ex + look) * px;
    if (mood === "open") {
      ctx.fillRect(ax, oy + ey * px, px, px * 2);
    } else if (mood === "blink") {
      ctx.fillRect(ax, oy + (ey + 1) * px, px, px);
    } else if (mood === "happy") {
      ctx.fillRect(ax - px, oy + (ey + 1) * px, px, px);
      ctx.fillRect(ax, oy + ey * px, px, px);
      ctx.fillRect(ax + px, oy + (ey + 1) * px, px, px);
    } else {
      ctx.fillRect(ax - px, oy + ey * px, px, px);
      ctx.fillRect(ax + px, oy + ey * px, px, px);
      ctx.fillRect(ax, oy + (ey + 1) * px, px, px);
      ctx.fillRect(ax - px, oy + (ey + 2) * px, px, px);
      ctx.fillRect(ax + px, oy + (ey + 2) * px, px, px);
    }
  }
}

/** Draw a simple one-colour sprite grid. */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  x: number,
  y: number,
  px: number,
  color: string
) {
  ctx.fillStyle = color;
  eachPixel(rows, (cx, cy) => {
    ctx.fillRect(Math.round(x + cx * px), Math.round(y + cy * px), px, px);
  });
}
