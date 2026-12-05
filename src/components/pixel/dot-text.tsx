import { cn } from "cn";

import { GLYPH_H, textPixels, textWidth } from "@/lib/pixel/font";

type DotTextProps = Omit<React.ComponentProps<"svg">, "children"> & {
  text: string;
  /** "square" pixels like a marquee board, or "round" dots */
  shape?: "square" | "round";
  /** colour per character index, falls back to currentColor */
  colorAt?: (index: number) => string | undefined;
  /** stagger each character in with this delay step (ms); 0 disables */
  stagger?: number;
  delay?: number;
};

/** Text set in the 5 × 7 pixel font, as a crisp scalable SVG. */
export function DotText({
  text,
  shape = "square",
  colorAt,
  stagger = 0,
  delay = 0,
  className,
  ...props
}: DotTextProps) {
  const pixels = textPixels(text);
  const width = textWidth(text);
  // each font pixel is a 10 unit cell with a gap, so the letters read as separate squares
  const cell = 10;
  const size = shape === "square" ? 7.2 : 7.6;
  const inset = (cell - size) / 2;

  return (
    <svg
      aria-label={text}
      className={cn("block h-auto", className)}
      role="img"
      viewBox={`0 0 ${width * cell} ${GLYPH_H * cell}`}
      {...props}
    >
      {pixels.map(([x, y, index]) => {
        const style = stagger
          ? ({ "--d": `${delay + index * stagger}ms` } as React.CSSProperties)
          : undefined;
        const fill = colorAt?.(index) ?? "currentColor";
        return shape === "square" ? (
          <rect
            className={stagger ? "pix-in" : undefined}
            fill={fill}
            height={size}
            key={`${x}-${y}`}
            style={style}
            width={size}
            x={x * cell + inset}
            y={y * cell + inset}
          />
        ) : (
          <circle
            className={stagger ? "pix-in" : undefined}
            cx={x * cell + cell / 2}
            cy={y * cell + cell / 2}
            fill={fill}
            key={`${x}-${y}`}
            r={size / 2}
            style={style}
          />
        );
      })}
    </svg>
  );
}
