"use client";

import { useEffect, useRef } from "react";

import { cn } from "cn";

/** A CSS custom property delay, for the .r / .f / .s / .p / .gy / .gx entrance classes. */
export function d(ms: number) {
  return { "--d": `${ms}ms` } as React.CSSProperties;
}

/** Counts up to `value` once the card is shown. */
export function CountUp({
  value,
  delay = 0,
  duration = 1400,
  format = (n: number) => Math.round(n).toLocaleString("en-US"),
  className,
}: {
  value: number;
  delay?: number;
  duration?: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const show = formatRef.current;
    const el = ref.current;
    if (!el) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = show(value);
      return;
    }
    let raf = 0;
    let start = 0;
    el.textContent = show(0);
    const tick = (now: number) => {
      if (!start) {
        start = now + delay;
      }
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - (1 - t) ** 4;
      el.textContent = show(value * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, duration]);

  return (
    <span className={cn("tabular-nums", className)} ref={ref}>
      {format(value)}
    </span>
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

/** A twelve-petal spark that slowly spins, unless `spin` is off (stills and exports). */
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
        spin && "animate-[spin-slow_40s_linear_infinite]",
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
