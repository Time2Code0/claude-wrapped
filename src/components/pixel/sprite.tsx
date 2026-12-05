import { cn } from "cn";

import {
  BYTE,
  BYTE_EYES,
  type EyeMood,
  eachPixel,
  PALETTE,
  pixelColor,
  type SpriteFrame,
} from "@/lib/pixel/sprites";

type GridProps = Omit<React.ComponentProps<"svg">, "children"> & {
  rows: readonly string[];
  colors: Record<string, string>;
};

/** Any sprite grid as an SVG, one rect per pixel. */
export function PixelGrid({ rows, colors, className, ...props }: GridProps) {
  const width = Math.max(...rows.map((r) => r.length));
  const rects: React.ReactNode[] = [];
  eachPixel(rows, (x, y, kind) => {
    rects.push(
      <rect
        fill={colors[kind] ?? colors["#"]}
        height={1.02}
        key={`${x}-${y}`}
        width={1.02}
        x={x}
        y={y}
      />
    );
  });
  return (
    <svg
      aria-hidden="true"
      className={cn("block", className)}
      shapeRendering="crispEdges"
      viewBox={`0 0 ${width} ${rows.length}`}
      {...props}
    >
      {rects}
    </svg>
  );
}

function eyes(frame: SpriteFrame, mood: EyeMood, look: number) {
  const y = frame.eyeY;
  return BYTE_EYES.flatMap((ex) => {
    const x = ex + look;
    if (mood === "blink") {
      return [[x, y + 1]];
    }
    if (mood === "happy") {
      return [
        [x - 1, y + 1],
        [x, y],
        [x + 1, y + 1],
      ];
    }
    if (mood === "hurt") {
      return [
        [x - 1, y],
        [x + 1, y],
        [x, y + 1],
        [x - 1, y + 2],
        [x + 1, y + 2],
      ];
    }
    return [
      [x, y],
      [x, y + 1],
    ];
  });
}

type ByteProps = Omit<React.ComponentProps<"svg">, "children"> & {
  frame?: keyof typeof BYTE;
  mood?: EyeMood;
  look?: number;
  body?: string;
};

/** Byte, the pixel companion, as an SVG. */
export function Byte({
  frame = "idle",
  mood = "open",
  look = 0,
  body = PALETTE.clay,
  className,
  ...props
}: ByteProps) {
  const f = BYTE[frame];
  const rects: React.ReactNode[] = [];
  eachPixel(f.rows, (x, y, kind) => {
    const fill = pixelColor(kind, body);
    rects.push(
      <rect
        fill={fill}
        height={1.02}
        key={`${x}-${y}`}
        width={1.02}
        x={x}
        y={y}
      />
    );
  });
  return (
    <svg
      aria-hidden="true"
      className={cn("block", className)}
      shapeRendering="crispEdges"
      viewBox="0 0 16 12"
      {...props}
    >
      {rects}
      {eyes(f, mood, look).map(([x, y]) => (
        <rect
          fill={PALETTE.ink}
          height={1.02}
          key={`e-${x}-${y}`}
          width={1.02}
          x={x}
          y={y}
        />
      ))}
    </svg>
  );
}

/** A walking Byte: two frames swapped by a CSS steps() animation. */
export function WalkingByte({
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children">) {
  return (
    <div className={cn("byte-walk relative", className)} {...props}>
      <Byte
        className="byte-walk-a absolute inset-0 size-full"
        frame="walkA"
        look={1}
      />
      <Byte
        className="byte-walk-b absolute inset-0 size-full"
        frame="walkB"
        look={1}
      />
    </div>
  );
}
