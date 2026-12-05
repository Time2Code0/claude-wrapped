"use client";

import { useEffect, useState } from "react";

import NumberFlow, {
  type Format,
  usePrefersReducedMotion,
} from "@number-flow/react";
import { cn } from "cn";

/** A CSS custom property delay, for the .r / .f / .s / .p / .gy / .gx entrance classes. */
export function d(ms: number) {
  return { "--d": `${ms}ms` } as React.CSSProperties;
}

type NumberKind = "compact" | "hours" | "int" | "usd";

const EASE_OUT_EXPO = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Intl options that print the final value the way the matching format.ts helper does. */
function flowFormat(kind: NumberKind, value: number): Format {
  if (kind === "compact") {
    const scaled =
      value /
      1000 ** Math.max(0, Math.floor(Math.log10(Math.max(1, value)) / 3));
    return {
      maximumFractionDigits: scaled >= 100 ? 0 : 1,
      notation: "compact",
    };
  }
  if (kind === "usd") {
    const cents = value < 100 ? 2 : 0;
    return {
      currency: "USD",
      maximumFractionDigits: cents,
      minimumFractionDigits: cents,
      style: "currency",
    };
  }
  return { maximumFractionDigits: kind === "hours" && value < 100 ? 1 : 0 };
}

/** Rolls up to `value` once the card is shown. */
export function CountUp({
  value,
  delay = 0,
  duration = 1400,
  kind = "int",
  className,
}: {
  value: number;
  delay?: number;
  duration?: number;
  kind?: NumberKind;
  className?: string;
}) {
  const still = usePrefersReducedMotion();
  // rolling up from a number of the same length keeps its width steady
  const [shown, setShown] = useState(
    () => 10 ** Math.floor(Math.log10(Math.max(1, value)))
  );

  useEffect(() => {
    const timer = setTimeout(() => setShown(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  const timing = { duration, easing: EASE_OUT_EXPO };
  return (
    <NumberFlow
      className={cn("tabular-nums", className)}
      format={flowFormat(kind, value)}
      locales="en-US"
      spinTiming={timing}
      transformTiming={timing}
      value={still ? value : shown}
    />
  );
}

/** Text whose letters rise in one after another. */
export function Letters({
  text,
  delay = 0,
  step = 40,
  className,
}: {
  text: string;
  delay?: number;
  step?: number;
  className?: string;
}) {
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {[...text].map((char, i) => (
        <span
          aria-hidden="true"
          className="r inline-block whitespace-pre"
          // biome-ignore lint/suspicious/noArrayIndexKey: the letters of a fixed string; their position is their identity.
          key={`${i}-${char}`}
          style={d(delay + i * step)}
        >
          {char}
        </span>
      ))}
    </span>
  );
}

export function Label({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "font-sans font-semibold text-(--muted) text-[2.9cqw] uppercase tracking-[0.18em]",
        className
      )}
      style={style}
    >
      {children}
    </div>
  );
}

/** A twelve-petal spark that slowly spins, unless `spin` is off (stills and exports) or motion is reduced. */
export function SparkFlower({
  className,
  color = "currentColor",
  spin = true,
}: {
  className?: string;
  color?: string;
  spin?: boolean;
}) {
  const petals = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg
      aria-hidden="true"
      className={cn(
        "block",
        spin && "loop motion-safe:animate-[spin-slow_40s_linear_infinite]",
        className
      )}
      viewBox="-50 -50 100 100"
    >
      {petals.map((angle, i) => (
        <path
          d={`M -3.2 -8 C -4.5 -24, -3 -40, 0 ${i % 2 ? -44 : -49} C 3 -40, 4.5 -24, 3.2 -8 Z`}
          fill={color}
          key={angle}
          transform={`rotate(${angle})`}
        />
      ))}
      <circle fill="var(--bg)" r="4.6" />
    </svg>
  );
}
