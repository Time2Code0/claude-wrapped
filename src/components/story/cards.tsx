"use client";

import type { Wrapped } from "@/lib/wrapped/schema";

import { useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@number-flow/react";
import { cn } from "cn";

import { DotText } from "@/components/pixel/dot-text";
import { Byte, PixelGrid, WalkingByte } from "@/components/pixel/sprite";
import { ExportStudio } from "@/components/studio/export-studio";
import { CUP, HEART, PALETTE, PERSON, SPARK } from "@/lib/pixel/sprites";
import {
  clockLabel,
  compact,
  dayLabel,
  hourLabel,
  hours,
  int,
  minuteOfDay,
  monthShort,
  peakName,
  plural,
  timeLabel,
  times,
  usd,
  WEEKDAYS,
} from "@/lib/wrapped/format";
import {
  planValue,
  projectName,
  streakSpan,
  sumTokens,
} from "@/lib/wrapped/stats";

import { CountUp, d, Label, Letters, SparkFlower } from "./primitives";

export type Theme = "ink" | "coal" | "clay" | "paper";

/** What the player hands a card when it renders. */
export interface CardContext {
  /** start the story over */
  replay: () => void;
}

export interface CardDef {
  /** sound cues: [ms after the card appears, sfx] */
  cues?: [number, "reveal" | "stomp" | "spark" | "win"][];
  /** how long the card stays before auto-advancing; null waits for a tap */
  duration: number | null;
  id: string;
  /** the card handles its own taps and keys; the player must not navigate on them */
  interactive?: boolean;
  render: (ctx: CardContext) => React.ReactNode;
  theme: Theme;
}

/* ---------- 1. opener ---------- */

function Opener({ data }: { data: Wrapped }) {
  const range = data.range
    ? `${dayLabel(data.range.first)} – ${dayLabel(data.range.last)}`
    : String(data.year);
  return (
    <>
      {/* the entrance fade sits on a wrapper: on the svg it would replace the spin and loop forever */}
      <div className="f pointer-events-none absolute -top-[16cqw] -right-[26cqw] w-[72cqw]">
        <SparkFlower color="var(--color-clay)" />
      </div>
      <div className="flex-1" />
      <Label className="r" style={d(500)}>
        Claude Code · {range}
      </Label>
      <DotText
        className="mt-[3cqw] w-[66cqw] text-paper"
        delay={250}
        shape="square"
        stagger={140}
        text={String(data.year)}
      />
      <div className="whitespace-nowrap font-serif text-[22cqw] text-clay italic leading-[1.05] tracking-[-0.04em]">
        <Letters delay={900} step={70} text="wrapped." />
      </div>
      <p
        className="r mt-[5cqw] font-serif text-(--muted) text-[5.6cqw] italic leading-[1.35]"
        style={d(1700)}
      >
        One year,{" "}
        <b className="font-medium font-mono text-paper not-italic tracking-tight">
          {int(data.totals.prompts)}
        </b>{" "}
        prompts, and more tokens than anyone should admit to. Ready?
      </p>
      <div
        className="f mt-[6cqw] flex items-center gap-[3cqw] font-sans font-semibold text-(--muted) text-[2.9cqw] uppercase tracking-[0.2em]"
        style={d(2400)}
      >
        <span className="h-px w-[10cqw] bg-current" />
        Tap to begin · hold to pause
      </div>
    </>
  );
}

/* ---------- first prompt ---------- */

const TYPE_START = 1700;

/** ms per typed character: short prompts type at a human pace, long ones speed up to fit the card. */
function typeStep(text: string) {
  return Math.round(Math.min(55, Math.max(14, 2600 / [...text].length)));
}

/** When the last character of the first prompt lands. */
function typedAt(text: string) {
  return TYPE_START + [...text].length * typeStep(text);
}

/**
 * How many characters of a prompt are typed so far. The clock stops while the
 * story is paused, and reduced motion shows the whole prompt at once.
 */
function useTyped(length: number, step: number) {
  const ref = useRef<HTMLDivElement>(null);
  const still = usePrefersReducedMotion();
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (still) {
      return;
    }
    let elapsed = 0;
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      if (!ref.current?.closest("[data-paused]")) {
        elapsed += now - last;
      }
      last = now;
      const count = Math.min(
        length,
        Math.max(0, Math.floor((elapsed - TYPE_START) / step) + 1)
      );
      setTyped(count);
      if (count < length) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [length, step, still]);
  return [ref, still ? length : typed] as const;
}

/** The terminal is a dark pane on a light card, so it brings its own theme. */
const TERMINAL = {
  "--bg": "var(--color-coal)",
  "--muted": "rgba(245,241,234,.6)",
  "--rule": "rgba(245,241,234,.16)",
} as React.CSSProperties;

function FirstPrompt({
  data,
  first,
}: {
  data: Wrapped;
  first: NonNullable<Wrapped["firstPrompt"]>;
}) {
  const chars = [...first.text];
  const step = typeStep(first.text);
  const done = typedAt(first.text);
  const clock = minuteOfDay(first.at);
  let size = 3.5;
  if (chars.length <= 60) {
    size = 5.2;
  } else if (chars.length <= 140) {
    size = 4.2;
  }
  const after = data.totals.prompts - 1;
  const [ref, typed] = useTyped(chars.length, step);
  const typing = typed > 0 && typed < chars.length;
  return (
    <>
      <Label className="r text-clay-ink">Where it all began</Label>
      <h2 className="mt-[3cqw] font-serif text-[11cqw] leading-[0.98] tracking-[-0.035em]">
        <Letters delay={250} step={35} text="Your first prompt" />
        <br />
        <span className="text-clay-ink italic">
          <Letters delay={900} step={45} text={`of ${data.year}.`} />
        </span>
      </h2>
      <p
        className="r mt-[3cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(1200)}
      >
        {dayLabel(first.at)}
        {clock === null ? "" : `, ${clockLabel(clock)}`}.{" "}
        {after > 0 ? (
          <>
            <b className="font-medium font-mono text-ink">{int(after)}</b> more
            followed.
          </>
        ) : (
          "Short and sweet."
        )}
      </p>
      <div className="flex flex-1 flex-col justify-center py-[5cqw]">
        <figure
          className="r overflow-hidden rounded-[2.6cqw] bg-coal text-paper"
          style={{ ...TERMINAL, ...d(1400) }}
        >
          <figcaption className="flex items-center justify-between gap-[3cqw] border-(--rule) border-b px-[4cqw] py-[2.4cqw] font-mono text-(--muted) text-[2.6cqw]">
            <span className="flex shrink-0 items-center gap-[1.4cqw] text-paper">
              <span aria-hidden="true" className="text-clay">
                ✻
              </span>
              Claude Code
            </span>
            {first.project ? (
              <span className="truncate">~/{projectName(first.project)}</span>
            ) : null}
          </figcaption>
          <div className="px-[4cqw] pt-[4cqw] pb-[4.4cqw]">
            <div
              className="flex gap-[2cqw] rounded-[1.6cqw] border border-(--rule) px-[3cqw] py-[2.4cqw] font-mono leading-[1.5]"
              style={{ fontSize: `${size}cqw` }}
            >
              <span aria-hidden="true" className="shrink-0 text-clay">
                &gt;
              </span>
              {/* the full prompt, unseen, holds the box at its final size while the typed copy fills it */}
              <div className="grid min-w-0 [overflow-wrap:anywhere]" ref={ref}>
                <span className="sr-only">{first.text}</span>
                <span
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1"
                >
                  {first.text}
                </span>
                <span aria-hidden="true" className="col-start-1 row-start-1">
                  {chars.slice(0, typed).join("")}
                  <i
                    className={cn(
                      "ml-[0.08em] inline-block h-[1.05em] w-[0.55em] translate-y-[0.18em] bg-clay",
                      !typing && "caret loop"
                    )}
                  />
                </span>
              </div>
            </div>
            <div
              className="f mt-[3cqw] flex items-center gap-[2cqw] font-mono text-[3.2cqw] text-clay"
              style={d(done + 350)}
            >
              <span className="loop block w-[3.4cqw] motion-safe:animate-[spin-slow_2.4s_linear_infinite]">
                <SparkFlower spin={false} />
              </span>
              Thinking…
            </div>
          </div>
        </figure>
      </div>
      <p
        className="f mt-[3cqw] font-mono text-(--muted) text-[2.7cqw] uppercase tracking-[0.1em]"
        style={d(done + 700)}
      >
        Prompt 1 of {int(data.totals.prompts)}
      </p>
    </>
  );
}

/* ---------- 2. hours together ---------- */

function HoursTogether({ data }: { data: Wrapped }) {
  const t = data.totals;
  const ratio =
    t.claudeHours > t.hoursTogether && t.hoursTogether > 0
      ? t.claudeHours / t.hoursTogether
      : 0;
  const fullDays = t.hoursTogether / 24;
  return (
    <>
      <div className="flex items-end gap-[3cqw]">
        <div
          className="font-serif text-[clamp(10cqw,calc(150cqw/var(--len)),30cqw)] leading-[0.85] tracking-[-0.05em]"
          style={
            {
              "--len": hours(t.hoursTogether).length + 1,
            } as React.CSSProperties
          }
        >
          <CountUp
            delay={200}
            duration={1500}
            kind="hours"
            value={t.hoursTogether}
          />
        </div>
        <div className="pb-[1.5cqw] font-serif text-[7.2cqw] leading-[1.02]">
          <Letters delay={900} text="hours" />
          <br />
          <Letters delay={1100} text="together" />
        </div>
      </div>

      <div className="relative mx-auto mt-[8cqw] h-[44cqw] w-[70cqw]">
        {[0, 1, 2, 3, 4].map((i) => (
          <PixelGrid
            className="loop absolute motion-safe:animate-[float-up_3.2s_ease-out_infinite]"
            colors={{ "#": PALETTE.clay }}
            key={i}
            rows={HEART.rows}
            style={{
              animationDelay: `${1800 + i * 620}ms`,
              left: `${32 + ((i * 37) % 30)}%`,
              opacity: 0,
              top: `${4 + ((i * 13) % 14)}%`,
              width: `${i % 2 ? 7 : 10}cqw`,
            }}
          />
        ))}
        <PixelGrid
          className="r absolute bottom-0 left-[14%] w-[17cqw]"
          colors={{ "#": PALETTE.paper, e: PALETTE.ink, h: "#8A847B" }}
          rows={PERSON.rows}
          style={d(1200)}
        />
        <div
          className="r absolute right-[12%] bottom-0 w-[30cqw]"
          style={d(1500)}
        >
          <Byte className="w-full" mood="happy" />
        </div>
        <div className="absolute inset-x-0 -bottom-[2cqw] h-[0.8cqw] bg-[radial-gradient(circle,var(--rule)_40%,transparent_45%)] bg-size-[2.2cqw_0.8cqw]" />
      </div>

      <div className="mt-[7cqw] flex flex-wrap items-baseline gap-x-[5cqw] gap-y-[2cqw] font-mono text-[3.8cqw]">
        <span className="f flex items-center gap-[1.8cqw]" style={d(600)}>
          <i className="size-[2.4cqw] rounded-full bg-paper" />
          <span className="text-(--muted) text-[2.8cqw] uppercase tracking-[0.14em]">
            You
          </span>
          {hours(t.hoursTogether)}h
        </span>
        {t.claudeHours > 0 ? (
          <span className="f flex items-center gap-[1.8cqw]" style={d(2400)}>
            <i className="size-[2.4cqw] rounded-full bg-clay" />
            <span className="text-(--muted) text-[2.8cqw] uppercase tracking-[0.14em]">
              Claude
            </span>
            <CountUp delay={2400} kind="hours" value={t.claudeHours} />h
          </span>
        ) : null}
        {ratio ? (
          <span
            className="s ml-auto font-serif text-[11cqw] text-clay leading-none"
            style={d(3600)}
          >
            {times(ratio)}×
          </span>
        ) : null}
      </div>
      <p
        className="r mt-[4cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(4000)}
      >
        That&rsquo;s{" "}
        <b className="font-medium font-mono text-paper">
          {fullDays.toFixed(1)}
        </b>{" "}
        full days side by side
        {ratio
          ? ", while Claude clocked even more on the side, running jobs in parallel."
          : ". Claude never once asked for a coffee break."}
      </p>
      <div
        className="f mt-[3cqw] font-mono text-(--muted) text-[2.8cqw] uppercase tracking-[0.1em]"
        style={d(4400)}
      >
        {plural(t.sessions, "session")} · {plural(t.activeDays, "active day")}
      </div>
    </>
  );
}

/* ---------- 3. growth ---------- */

function Growth({ data }: { data: Wrapped }) {
  const prev = data.prevYear;
  const t = data.totals;
  if (
    prev &&
    prev.hoursTogether > 0 &&
    t.hoursTogether > prev.hoursTogether * 1.2
  ) {
    const ratio = t.hoursTogether / prev.hoursTogether;
    const hero =
      ratio >= 10 ? `${times(ratio)}×` : `+${int((ratio - 1) * 100)}%`;
    const rows: [string, number, number, (n: number) => string][] = [
      ["Hours", prev.hoursTogether, t.hoursTogether, hours],
      ["Prompts", prev.prompts, t.prompts, int],
      ["Tokens", prev.tokens, sumTokens(data), compact],
    ];
    return (
      <>
        <div
          className="s font-serif text-[30cqw] leading-[0.85] tracking-[-0.05em]"
          style={d(200)}
        >
          {hero}
        </div>
        <div className="mt-[2cqw] font-serif text-[8cqw] leading-[1.05]">
          <Letters
            delay={800}
            step={30}
            text={`more Claude than ${prev.year}.`}
          />
        </div>
        <div className="flex-1" />
        <div className="grid gap-[4.5cqw]">
          {rows
            .filter((row) => row[1] > 0 && row[2] > 0)
            .map(([label, before, after, fmt], i) => {
              const max = Math.max(before, after);
              return (
                <div className="r" key={label} style={d(1600 + i * 200)}>
                  <div className="font-sans font-semibold text-[2.8cqw] uppercase tracking-[0.16em] opacity-70">
                    {label}
                  </div>
                  <Bar
                    label={`${prev.year}`}
                    value={fmt(before)}
                    width={(before / max) * 62}
                  />
                  <Bar
                    label={`${data.year}`}
                    strong
                    value={fmt(after)}
                    width={(after / max) * 62}
                  />
                </div>
              );
            })}
        </div>
        <p
          className="r mt-[5cqw] text-[4.2cqw] leading-[1.45] opacity-80"
          style={d(2600)}
        >
          Same you. A lot more Claude.
        </p>
      </>
    );
  }

  const months = data.months ?? [];
  const first = months.findIndex((m) => m > 0);
  const last =
    months.length - 1 - [...months].reverse().findIndex((m) => m > 0);
  const peak = months.indexOf(Math.max(...months));
  const ratio = first >= 0 ? months[peak] / months[first] : 0;
  const span = months.slice(first, last + 1);
  const max = Math.max(...span);
  return (
    <>
      <div
        className="s font-serif text-[32cqw] leading-[0.85] tracking-[-0.05em]"
        style={d(200)}
      >
        {times(ratio)}×
      </div>
      <div className="mt-[2cqw] font-serif text-[7.6cqw] leading-[1.08]">
        <Letters
          delay={800}
          step={24}
          text={`more Claude in ${monthShort(peak)} than in ${monthShort(first)}.`}
        />
      </div>
      <div className="flex-1" />
      <div className="flex h-[42cqw] items-end gap-[1.6cqw]">
        {span.map((value, i) => {
          const m = first + i;
          return (
            <div
              className="flex h-full flex-1 flex-col justify-end gap-[1.5cqw]"
              key={m}
            >
              <i
                className={cn(
                  "gy block rounded-t-[0.8cqw]",
                  m === peak ? "bg-ink" : "bg-ink/25"
                )}
                style={{
                  ...d(1500 + i * 70),
                  height: `${Math.max(3, (value / max) * 100)}%`,
                }}
              />
              <span
                className={cn(
                  "text-center font-mono text-[2.4cqw]",
                  m === peak ? "font-semibold" : "opacity-60"
                )}
              >
                {monthShort(m).charAt(0)}
              </span>
            </div>
          );
        })}
      </div>
      <p
        className="r mt-[5cqw] text-[4.2cqw] leading-[1.45] opacity-80"
        style={d(2600)}
      >
        From <b className="font-medium font-mono">{hours(months[first])}h</b> a
        month to <b className="font-medium font-mono">{hours(months[peak])}h</b>
        . You didn&rsquo;t dip a toe in. You cannonballed.
      </p>
    </>
  );
}

function Bar({
  label,
  value,
  width,
  strong,
}: {
  label: string;
  value: string;
  width: number;
  strong?: boolean;
}) {
  return (
    <div className="mt-[1.4cqw] flex items-center gap-[2cqw] font-mono text-[3.4cqw]">
      <i
        className={cn(
          "gx block h-[4.2cqw] rounded-[0.6cqw]",
          strong ? "bg-ink" : "bg-ink/25"
        )}
        style={{ width: `${Math.max(2, width)}%` }}
      />
      <span className={strong ? "font-semibold" : "opacity-70"}>{value}</span>
      <small className="ml-auto text-[2.6cqw] opacity-60">{label}</small>
    </div>
  );
}

/* ---------- 4. tokens ---------- */

const BOOK_COLORS = [
  "#D97757",
  "#F5F1EA",
  "#E8A285",
  "#CFC7BA",
  "#A39B8F",
  "#F0C9B4",
];

function rnd(n: number) {
  const x = Math.sin(n * 91.7 + 13.1) * 43_758.5453;
  return x - Math.floor(x);
}

function Tokens({ data }: { data: Wrapped }) {
  const total = sumTokens(data);
  const output = data.tokens?.output ?? 0;
  const novels = output / 120_000;
  const cacheShare = total ? (data.tokens?.cacheRead ?? 0) / total : 0;
  let per = 1;
  for (const size of [1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 5000]) {
    per = size;
    if (novels / size <= 40) {
      break;
    }
  }
  const spines = Math.max(1, Math.min(40, Math.round(novels / per)));
  const rows =
    spines > 20 ? [Math.ceil(spines / 2), Math.floor(spines / 2)] : [spines];
  let book = 0;

  return (
    <>
      <div className="font-serif text-[30cqw] leading-[0.85] tracking-[-0.05em]">
        <CountUp delay={200} duration={1500} kind="compact" value={total} />
      </div>
      <div className="mt-[1cqw] whitespace-nowrap font-serif text-[8cqw] leading-[1.05]">
        <Letters delay={900} step={30} text="tokens, back and forth" />
      </div>
      <p
        className="r mt-[4cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(1700)}
      >
        {total >= 1e9 ? "Billion, with a B." : "Every single one counted."}
        {cacheShare > 0.5 ? (
          <>
            {" "}
            <b className="font-medium font-mono text-paper">
              {Math.round(cacheShare * 100)}%
            </b>{" "}
            of it was Claude re-reading its notes.
          </>
        ) : null}
      </p>
      <div className="flex-1" />
      {novels >= 1 ? (
        <>
          <Label className="r" style={d(2100)}>
            Claude wrote {compact(output)} of them. That&rsquo;s about
          </Label>
          <div
            className="r mt-[1.5cqw] flex items-baseline gap-[2.5cqw]"
            style={d(2200)}
          >
            <span className="font-serif text-[16cqw] leading-none">
              <CountUp delay={2200} kind="int" value={novels} />
            </span>
            <span className="font-serif text-[8cqw] italic">novels</span>
          </div>
          {rows.map((count, row) => (
            <div
              className="mt-[2cqw] flex h-[17cqw] items-end gap-[0.7cqw] border-(--rule) border-b-[0.8cqw]"
              // biome-ignore lint/suspicious/noArrayIndexKey: shelves are a fixed, never-reordered layout.
              key={row}
            >
              {Array.from({ length: count }, () => {
                const i = book++;
                return (
                  <span
                    className={cn(
                      "gy block rounded-t-[0.4cqw]",
                      i % 7 === 6 && "origin-bottom-left -rotate-6"
                    )}
                    key={i}
                    style={{
                      ...d(2700 + i * 35),
                      backgroundColor:
                        BOOK_COLORS[
                          Math.floor(rnd(i + 29) * BOOK_COLORS.length)
                        ],
                      height: `${(62 + rnd(i + 3) * 38).toFixed(1)}%`,
                      width: `${(2.4 + rnd(i + 11) * 1.6).toFixed(2)}cqw`,
                    }}
                  />
                );
              })}
            </div>
          ))}
          <p
            className="f mt-[2.5cqw] font-mono text-(--muted) text-[2.7cqw]"
            style={d(3600)}
          >
            One novel ≈ 120k tokens
            {per > 1 ? ` · each book is ${int(per)} novels` : ""}
          </p>
        </>
      ) : null}
    </>
  );
}

/* ---------- 5. value ---------- */

function verdict(ratio: number) {
  if (ratio >= 1.5) {
    return "the value. Money well spent.";
  }
  if (ratio >= 1) {
    return "the value. Fair and square.";
  }
  return "the sticker price. Room to grow.";
}

function Value({ data }: { data: Wrapped }) {
  const value = planValue(data);
  if (!value) {
    return null;
  }
  const { paid, ratio } = value;
  const tall = 54;
  const paidHeight = ratio > 0 ? Math.max(3, tall / Math.max(1, ratio)) : 0;
  const stack = (height: number, delay: number, color: string) => {
    const coins = Math.max(1, Math.round(height / 3.2));
    return Array.from({ length: coins }, (_, i) => (
      <i
        className="p block h-[2.4cqw] w-full rounded-[40%] border-[0.5cqw] border-black/25"
        // biome-ignore lint/suspicious/noArrayIndexKey: identical coins in a static stack.
        key={i}
        style={{
          ...d(delay + i * 45),
          background: color,
          marginTop: i ? "-0.6cqw" : 0,
        }}
      />
    )).reverse();
  };
  return (
    <>
      <Label>
        <Letters step={25} text="Your tokens, at API prices…" />
      </Label>
      <div
        className="mt-[3cqw] font-serif text-[clamp(10cqw,calc(140cqw/var(--len)),24cqw)] leading-[0.9] tracking-[-0.04em]"
        style={{ "--len": usd(value.worth).length } as React.CSSProperties}
      >
        <CountUp delay={700} duration={1700} kind="usd" value={value.worth} />
      </div>
      {paid > 0 ? (
        <>
          <p className="r mt-[3cqw] font-serif text-[6cqw]" style={d(2800)}>
            You paid{" "}
            <span className="font-mono text-[5.2cqw]">{usd(paid)}</span>.
          </p>
          <div className="mt-[2cqw] flex items-end gap-[6cqw]">
            <div
              className="s font-serif text-[20cqw] text-clay leading-none tracking-[-0.04em]"
              style={d(3800)}
            >
              {times(ratio)}×
            </div>
            <div
              className="r pb-[2.5cqw] font-serif text-[6.4cqw] italic leading-tight"
              style={d(4200)}
            >
              {verdict(ratio)}
            </div>
          </div>
          <div className="flex-1" />
          <div className="flex items-end justify-center gap-[12cqw]">
            <div className="flex w-[16cqw] flex-col items-center">
              <div className="flex w-full flex-col">
                {stack(paidHeight, 2900, "#A39B8F")}
              </div>
              <span className="mt-[2cqw] font-mono text-(--muted) text-[2.6cqw] uppercase tracking-[0.12em]">
                Paid
              </span>
            </div>
            <div className="flex w-[16cqw] flex-col items-center">
              <div className="flex w-full flex-col">
                {stack(tall, 1000, "#D97757")}
              </div>
              <span className="mt-[2cqw] font-mono text-(--muted) text-[2.6cqw] uppercase tracking-[0.12em]">
                Worth
              </span>
            </div>
          </div>
        </>
      ) : (
        <p className="r mt-[4cqw] text-(--muted) text-[4.2cqw]" style={d(2600)}>
          That&rsquo;s what a year of thinking out loud costs, by the token.
        </p>
      )}
      <p
        className="f mt-[4cqw] font-mono text-(--muted) text-[2.5cqw]"
        style={d(5000)}
      >
        Estimated at API list prices
        {value.planName
          ? `, vs. ${usd(value.planUsdMonth)}/mo ${value.planName} × ${value.months} months`
          : ""}
        .
      </p>
    </>
  );
}

/* ---------- 6. heatmap & streak ---------- */

function Heatmap({ data }: { data: Wrapped }) {
  const { year, daily } = data;
  const max = Math.max(...daily, 0.0001);
  const offset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const weeks = Math.ceil((daily.length + offset) / 7);
  const half = Math.ceil(weeks / 2);
  const months = data.months ?? [];
  const loudest = months.length ? months.indexOf(Math.max(...months)) : -1;
  const { streak } = data;
  const span = streakSpan(data);
  const streakText = span
    ? `${dayLabel(span.start)} → ${dayLabel(span.end)}${span.alive ? ", and still going. No pressure." : ". A proper run."}`
    : "";

  const band = (from: number) => {
    const cells: React.ReactNode[] = [];
    for (let w = from; w < Math.min(weeks, from + half); w++) {
      for (let r = 0; r < 7; r++) {
        const i = w * 7 + r - offset;
        const key = `${w}-${r}`;
        if (i < 0 || i >= daily.length) {
          cells.push(<i className="block aspect-square" key={key} />);
          continue;
        }
        const v = daily[i];
        const level =
          v > 0 ? Math.max(1, Math.ceil(4 * Math.sqrt(v / max))) : 0;
        cells.push(
          <i
            className="f block aspect-square rounded-[0.3cqw]"
            key={key}
            style={{
              ...d(200 + (w - from) * 28 + r * 6),
              background: level
                ? ["", "#EFD3C6", "#E7B19A", "#DF906F", "#D97757"][level]
                : "rgba(245,241,234,.07)",
            }}
          />
        );
      }
    }
    const columns = { gridTemplateColumns: `repeat(${half}, 1fr)` };
    return (
      <div>
        <div
          className="f mb-[0.8cqw] grid font-mono text-(--muted) text-[2.2cqw]"
          style={{ ...columns, ...d(200) }}
        >
          {Array.from({ length: 12 }, (_, m) => {
            const week = Math.floor(
              (Math.round(
                (Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 864e5
              ) +
                offset) /
                7
            );
            return week >= from && week < from + half ? (
              <span
                className="whitespace-nowrap"
                key={monthShort(m)}
                style={{ gridColumnStart: week - from + 1, gridRowStart: 1 }}
              >
                {monthShort(m)}
              </span>
            ) : null;
          })}
        </div>
        <div
          className="grid grid-flow-col grid-rows-7 gap-[0.55cqw]"
          style={columns}
        >
          {cells}
        </div>
      </div>
    );
  };

  return (
    <>
      <Label className="r">Every day of {year}</Label>
      <div className="mt-[3cqw] grid gap-[2.5cqw]">
        {band(0)}
        {band(half)}
      </div>
      <div
        className="f mt-[2cqw] flex items-center justify-end gap-[0.8cqw] font-mono text-(--muted) text-[2.4cqw]"
        style={d(1500)}
      >
        less
        {[
          "rgba(245,241,234,.07)",
          "#EFD3C6",
          "#E7B19A",
          "#DF906F",
          "#D97757",
        ].map((c) => (
          <i
            className="block size-[2.2cqw] rounded-[0.3cqw]"
            key={c}
            style={{ background: c }}
          />
        ))}
        more
      </div>
      <div className="flex-1" />
      {streak && streak.days > 0 ? (
        <div className="flex items-end gap-[4cqw]">
          <div
            className="s font-serif text-[28cqw] leading-[0.8] tracking-[-0.05em]"
            style={d(1800)}
          >
            {streak.days}
          </div>
          <div className="pb-[1cqw]">
            <div className="font-serif text-[7.4cqw] leading-[1.02]">
              <Letters delay={2300} text="days in a row" />
            </div>
            <p
              className="r mt-[1cqw] text-(--muted) text-[3.5cqw]"
              style={d(2700)}
            >
              {streakText}
            </p>
          </div>
        </div>
      ) : null}
      <dl className="mt-[5cqw] grid gap-[2cqw] border-(--rule) border-t pt-[3cqw] font-mono text-[3.3cqw]">
        {loudest >= 0 && months[loudest] > 0 ? (
          <Row
            delay={3000}
            label="Loudest month"
            value={`${monthShort(loudest)} · ${hours(months[loudest])}h`}
          />
        ) : null}
        {data.busiestDay ? (
          <Row
            delay={3150}
            label="Biggest day"
            value={`${dayLabel(data.busiestDay.date)} · ${hours(data.busiestDay.hours)}h${data.busiestDay.prompts ? ` · ${int(data.busiestDay.prompts)} prompts` : ""}`}
          />
        ) : null}
        <Row
          delay={3300}
          label="Days you showed up"
          value={int(data.totals.activeDays)}
        />
      </dl>
    </>
  );
}

function Row({
  label,
  value,
  delay,
}: {
  label: string;
  value: string;
  delay: number;
}) {
  return (
    <div
      className="r flex items-baseline justify-between gap-[3cqw]"
      style={d(delay)}
    >
      <dt className="text-(--muted) text-[2.7cqw] uppercase tracking-[0.12em]">
        {label}
      </dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}

/* ---------- 7. clock ---------- */

function Clock({ data }: { data: Wrapped }) {
  const hoursData = data.hours ?? [];
  const max = Math.max(...hoursData, 0.0001);
  const peak = hoursData.indexOf(max);
  const [name, line] = peakName(peak);
  const night =
    (hoursData.slice(22).reduce((a, b) => a + b, 0) +
      hoursData.slice(0, 4).reduce((a, b) => a + b, 0)) /
    (hoursData.reduce((a, b) => a + b, 0) || 1);
  const week = data.weekdays ?? [];
  const wMax = Math.max(...week, 0.0001);
  const topDay = week.indexOf(wMax);
  const r0 = 44;
  return (
    <>
      <svg
        aria-label={`Hours of the day, peaking at ${hourLabel(peak)}`}
        className="mx-auto w-[74cqw] overflow-visible"
        role="img"
        viewBox="-112 -112 224 224"
      >
        <circle
          fill="none"
          r={r0 - 6}
          stroke="var(--rule)"
          strokeDasharray="1 4"
          strokeWidth="1.4"
        />
        {hoursData.map((v, h) => {
          const len = Math.max(2.5, (v / max) * 52);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: the index is the hour of day, a stable identity.
            <g key={h} transform={`rotate(${h * 15 + 7.5})`}>
              <rect
                className="gy"
                fill={
                  h === peak ? "var(--color-clay)" : "rgba(245,241,234,.55)"
                }
                height={len}
                rx="3.4"
                style={{
                  ...d(200 + h * 45),
                  transformBox: "fill-box",
                  transformOrigin: "bottom",
                }}
                width="6.8"
                x="-3.4"
                y={-(r0 + len)}
              />
            </g>
          );
        })}
        {(
          [
            ["12am", 0, -106],
            ["6am", 106, 0],
            ["12pm", 0, 106],
            ["6pm", -106, 0],
          ] as const
        ).map(([label, x, y]) => (
          <text
            dominantBaseline="central"
            fill="currentColor"
            fontFamily="var(--font-mono)"
            fontSize="7"
            key={label}
            opacity=".55"
            textAnchor="middle"
            x={x}
            y={y}
          >
            {label}
          </text>
        ))}
        <g
          className="p"
          style={{
            ...d(1500),
            transformBox: "fill-box",
            transformOrigin: "center",
          }}
        >
          <text
            fill="currentColor"
            fontFamily="var(--font-sans)"
            fontSize="5.6"
            fontWeight="600"
            letterSpacing="1"
            opacity=".6"
            textAnchor="middle"
            y="-13"
          >
            PEAK
          </text>
          <text
            fill="currentColor"
            fontFamily="var(--font-serif)"
            fontSize="24"
            textAnchor="middle"
            y="12"
          >
            {hourLabel(peak)}
          </text>
        </g>
      </svg>
      <div className="mt-[4cqw] font-serif text-[11cqw] leading-none tracking-[-0.03em]">
        <Letters delay={1500} step={35} text={name} />
      </div>
      <p
        className="r mt-[2cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(2100)}
      >
        {line}
        {night >= 0.2 ? (
          <>
            {" "}
            <b className="font-medium font-mono text-paper">
              {Math.round(night * 100)}%
            </b>{" "}
            of your hours came after 10pm.
          </>
        ) : null}
      </p>
      <div className="flex-1" />
      {week.length === 7 && wMax > 0 ? (
        <>
          <div className="flex h-[16cqw] items-end gap-[2cqw]">
            {week.map((v, i) => (
              <div
                className="flex h-full flex-1 flex-col justify-end"
                key={WEEKDAYS[i]}
              >
                <i
                  className={cn(
                    "gy block rounded-t-[0.8cqw]",
                    i === topDay ? "bg-clay" : "bg-paper/30"
                  )}
                  style={{
                    ...d(2300 + i * 60),
                    height: `${Math.max(4, (v / wMax) * 100)}%`,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="mt-[1.2cqw] flex gap-[2cqw] font-mono text-[2.6cqw]">
            {WEEKDAYS.map((day, i) => (
              <span
                className={cn(
                  "flex-1 text-center",
                  i === topDay ? "text-clay" : "text-(--muted)"
                )}
                key={day}
              >
                {day.charAt(0)}
              </span>
            ))}
          </div>
          <p className="r mt-[2.5cqw] text-[3.8cqw]" style={d(2800)}>
            {WEEKDAYS[topDay]}s carried the week:{" "}
            <b className="font-medium font-mono">{hours(wMax)}h</b>.
          </p>
        </>
      ) : null}
    </>
  );
}

/* ---------- marathon ---------- */

const DAY_TICKS = ["12am", "6am", "12pm", "6pm", "12am"];

function Marathon({ data }: { data: Wrapped }) {
  const sitting = data.longestSitting;
  if (!sitting) {
    return null;
  }
  const clock = minuteOfDay(sitting.start);
  const start = clock ?? 0;
  const length = Math.min(1440, sitting.hours * 60);
  const end = start + length;
  // a sitting that runs past midnight carries on at the left of the day
  const spans = [
    [start, Math.min(end, 1440)],
    ...(end > 1440 ? [[0, end - 1440]] : []),
  ];
  const cups = Math.max(1, Math.min(12, Math.round(sitting.hours)));
  const pace = sitting.prompts > 1 ? length / sitting.prompts : 0;
  return (
    <>
      <Label className="r">Your longest sitting</Label>
      <div className="mt-[3cqw] flex items-end gap-[3cqw]">
        <div
          className="s font-serif text-[30cqw] leading-[0.85] tracking-[-0.05em]"
          style={d(300)}
        >
          {hours(sitting.hours)}
        </div>
        <div className="pb-[1.5cqw] font-serif text-[7.2cqw] leading-[1.02]">
          <Letters delay={800} text="hours" />
          <br />
          <Letters delay={1000} text="in one go" />
        </div>
      </div>
      <p
        className="r mt-[4cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(1500)}
      >
        {clock === null ? (
          <>On {dayLabel(sitting.start)} you simply didn&rsquo;t get up.</>
        ) : (
          <>
            On {dayLabel(sitting.start)} you sat down at{" "}
            <b className="font-medium font-mono text-paper">
              {clockLabel(start)}
            </b>{" "}
            and wrapped up around{" "}
            <b className="font-medium font-mono text-paper">
              {clockLabel(end)}
            </b>
            .
          </>
        )}{" "}
        Nobody checked on you. Claude certainly didn&rsquo;t mind.
      </p>
      <div className="flex-1" />
      <div className="flex flex-wrap items-end gap-[2.4cqw]">
        {Array.from({ length: cups }, (_, i) => (
          <PixelGrid
            className="p w-[8cqw]"
            colors={{ "#": PALETTE.paper, s: "var(--muted)" }}
            // biome-ignore lint/suspicious/noArrayIndexKey: identical cups in a static row.
            key={i}
            rows={CUP.rows}
            style={d(2000 + i * 120)}
          />
        ))}
      </div>
      <p
        className="f mt-[2cqw] font-mono text-(--muted) text-[2.7cqw]"
        style={d(2000 + cups * 120)}
      >
        One cup per hour, roughly
      </p>
      <div className={cn("mt-[5cqw]", clock === null && "hidden")}>
        <div className="relative h-[2.6cqw] overflow-hidden rounded-full bg-paper/10">
          {spans.map(([from, to], i) => (
            <i
              className="gx absolute inset-y-0 block rounded-full bg-clay"
              key={from}
              style={{
                ...d(2400 + i * 500),
                left: `${(from / 1440) * 100}%`,
                width: `${Math.max(1, ((to - from) / 1440) * 100)}%`,
              }}
            />
          ))}
        </div>
        <div className="mt-[1.4cqw] flex justify-between font-mono text-(--muted) text-[2.4cqw]">
          {DAY_TICKS.map((tick, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: midnight appears at both ends of the day.
            <span key={i}>{tick}</span>
          ))}
        </div>
      </div>
      {sitting.prompts ? (
        <p
          className="f mt-[3cqw] font-mono text-(--muted) text-[2.8cqw] uppercase tracking-[0.1em]"
          style={d(3200)}
        >
          {plural(sitting.prompts, "prompt")}
          {pace >= 1 ? ` · one every ${Math.round(pace)} minutes` : ""}
        </p>
      ) : null}
    </>
  );
}

/* ---------- session limits ---------- */

const WALL_COURSES = 10;
const BRICK_COLORS = [PALETTE.clay, PALETTE.clayDeep, "#C66A4B"];
/** Byte sets off for the wall, hits it 800ms later, and the whole act takes 1.5s. */
const WALL_RUN = 1900;
const WALL_HIT = WALL_RUN + 800;
const DAZE_STARS = [
  { phase: 0, x: "-6cqw" },
  { phase: -400, x: "6cqw" },
  { phase: -800, x: "0cqw" },
];

/** A running-bond brick wall: every other course starts and ends on a half brick. */
function BrickWall() {
  const courses = Array.from({ length: WALL_COURSES }, (_, c) => {
    const fromBottom = WALL_COURSES - 1 - c;
    const widths = fromBottom % 2 ? [1, 2, 2, 1] : [2, 2, 2];
    return { fromBottom, widths };
  });
  return (
    <div className="flex flex-col gap-[0.6cqw]">
      {courses.map(({ fromBottom, widths }) => (
        <div className="flex h-[3.4cqw] gap-[0.6cqw]" key={fromBottom}>
          {widths.map((grow, j) => {
            const i = fromBottom * 4 + j;
            // the top course's first half brick is the one that comes loose
            const loose = fromBottom === WALL_COURSES - 1 && j === 0;
            return (
              <i
                className={cn(
                  "block rounded-[0.3cqw]",
                  loose ? "brick-loose" : "p"
                )}
                // biome-ignore lint/suspicious/noArrayIndexKey: bricks are a fixed, never-reordered layout.
                key={j}
                style={
                  {
                    ...d(700 + i * 24),
                    "--fall": `${WALL_HIT + 60}ms`,
                    backgroundColor:
                      BRICK_COLORS[
                        Math.floor(rnd(i + 41) * BRICK_COLORS.length)
                      ],
                    flexGrow: grow,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function SessionLimits({ data }: { data: Wrapped }) {
  const { limits } = data;
  if (!limits) {
    return null;
  }
  const months = limits.months ?? [];
  const worst = months.indexOf(Math.max(...months));
  const footer = [
    limits.weekly > 0 ? plural(limits.weekly, "weekly limit") : null,
    worst >= 0 && months[worst] >= 2
      ? `most in ${monthShort(worst)} (${months[worst]})`
      : null,
  ].filter(Boolean);
  return (
    <>
      <Label className="r">Session limits</Label>
      <div className="mt-[3cqw] flex items-end gap-[3cqw]">
        <div
          className="s font-serif text-[30cqw] leading-[0.85] tracking-[-0.05em]"
          style={d(300)}
        >
          {int(limits.hits)}
        </div>
        <div className="pb-[1.5cqw] font-serif text-[7.2cqw] leading-[1.02]">
          <Letters
            delay={800}
            text={limits.hits === 1 ? "time you" : "times you"}
          />
          <br />
          <Letters delay={1100} text="hit the wall" />
        </div>
      </div>
      <p
        className="r mt-[4cqw] text-(--muted) text-[4.1cqw] leading-[1.45]"
        style={d(1500)}
      >
        Some days you wanted more Claude than your plan had to give.
        {limits.waitHours > 0 ? (
          <>
            {" "}
            You spent{" "}
            <b className="font-medium font-mono text-paper">
              {hours(limits.waitHours)}h
            </b>{" "}
            waiting for resets.
          </>
        ) : null}
      </p>
      <div className="flex-1" />
      <div aria-hidden="true" className="relative h-[46cqw]">
        <div className="absolute inset-x-0 bottom-0 h-[0.8cqw] bg-[radial-gradient(circle,var(--rule)_40%,transparent_45%)] bg-size-[2.2cqw_0.8cqw]" />
        <div
          className="wall-shake absolute right-0 bottom-[1cqw] w-[30cqw]"
          style={d(WALL_HIT)}
        >
          <BrickWall />
        </div>
        <PixelGrid
          className="wall-impact absolute bottom-[6cqw] left-[50cqw] w-[11cqw]"
          colors={{ "#": PALETTE.paper }}
          rows={SPARK.rows}
          style={d(WALL_HIT)}
        />
        <div
          className="wall-run absolute bottom-[1cqw] left-0 w-[21cqw]"
          style={d(WALL_RUN)}
        >
          <WalkingByte className="wall-before aspect-[4/3] w-full" />
          <div className="wall-after absolute inset-0">
            <Byte className="wall-wobble w-full" mood="hurt" />
          </div>
        </div>
        <div
          className="f absolute bottom-[22cqw] left-[30.5cqw]"
          style={d(WALL_RUN + 1500)}
        >
          {DAZE_STARS.map((star) => (
            <div
              className="daze-x absolute top-0 left-0"
              key={star.phase}
              style={
                {
                  "--phase": `${star.phase}ms`,
                  "--sx": star.x,
                } as React.CSSProperties
              }
            >
              <PixelGrid
                className="daze-y -mt-[1.6cqw] -ml-[1.6cqw] w-[3.2cqw]"
                colors={{ "#": PALETTE.accent }}
                rows={SPARK.rows}
              />
            </div>
          ))}
        </div>
      </div>
      {footer.length ? (
        <p
          className="f mt-[3cqw] font-mono text-(--muted) text-[2.8cqw] uppercase tracking-[0.1em]"
          style={d(WALL_RUN + 1800)}
        >
          {footer.join(" · ")}
        </p>
      ) : null}
    </>
  );
}

/* ---------- 8. projects ---------- */

function Projects({ data }: { data: Wrapped }) {
  const list = data.projects.map((p) => ({
    ...p,
    name: projectName(p.name),
  }));
  const [top] = list;
  const rest = list.slice(1, 6);
  const max = top.hours || 1;
  return (
    <>
      <Label className="r text-clay-ink" style={d(200)}>
        Your No. 1 project
      </Label>
      <div
        className="mt-[2cqw] break-words font-serif leading-[0.95] tracking-[-0.035em]"
        style={{
          fontSize: `${Math.min(20, 150 / Math.max(6, top.name.length))}cqw`,
        }}
      >
        <Letters delay={350} step={45} text={top.name} />
      </div>
      <div className="r mt-[3cqw] font-mono text-[4.2cqw]" style={d(1300)}>
        <CountUp delay={1300} kind="hours" value={top.hours} /> hours
        {top.sessions ? (
          <span className="text-(--muted)">
            {" "}
            · {plural(top.sessions, "session")}
          </span>
        ) : null}
      </div>
      <p className="r mt-[2cqw] text-(--muted) text-[4cqw]" style={d(1600)}>
        {Math.round(
          (top.hours / (list.reduce((a, p) => a + p.hours, 0) || 1)) * 100
        )}
        % of Claude&rsquo;s time went here. Clearly, the favourite child.
      </p>
      <div className="flex-1" />
      {rest.length ? (
        <ol className="grid gap-[2.6cqw]">
          {rest.map((p, i) => (
            <li
              className="r grid grid-cols-[5cqw_1fr_auto] items-center gap-x-[2.5cqw] gap-y-[1cqw]"
              key={p.name}
              style={d(1900 + i * 130)}
            >
              <span className="font-mono text-(--muted) text-[3cqw]">
                {i + 2}
              </span>
              <span className="truncate font-serif text-[5.4cqw] leading-tight">
                {p.name}
              </span>
              <span className="font-mono text-[3.4cqw]">
                {hours(p.hours)}
                <small className="text-(--muted)"> h</small>
              </span>
              <i
                className="gx col-start-2 col-end-4 block h-[1cqw] rounded-full bg-clay/70"
                style={{
                  ...d(2100 + i * 130),
                  width: `${Math.max(3, (p.hours / max) * 100)}%`,
                }}
              />
            </li>
          ))}
        </ol>
      ) : null}
      <p
        className="f mt-[4cqw] font-mono text-(--muted) text-[2.7cqw] uppercase tracking-[0.1em]"
        style={d(2900)}
      >
        {plural(data.totals.projects, "project")} touched this year
      </p>
    </>
  );
}

/* ---------- 9. parallel ---------- */

function Parallel({ data }: { data: Wrapped }) {
  const peak = data.parallel?.peak ?? 0;
  const shown = Math.min(peak, 16);
  return (
    <>
      <div className="flex items-end gap-[4cqw]">
        <div
          className="s font-serif text-[36cqw] leading-[0.8] tracking-[-0.05em]"
          style={d(200)}
        >
          {peak}
        </div>
        <div className="pb-[2cqw] font-serif text-[8cqw] leading-[1.02]">
          <Letters delay={700} text="Claudes" />
          <br />
          <Letters delay={950} text="at once" />
        </div>
      </div>
      <p
        className="r mt-[4cqw] text-[4.2cqw] leading-[1.45] opacity-80"
        style={d(1400)}
      >
        {data.parallel?.at ? (
          <>
            On {dayLabel(data.parallel.at)} around {timeLabel(data.parallel.at)}
            , you weren&rsquo;t pair programming. You were running a team.
          </>
        ) : (
          "You weren't pair programming. You were running a team."
        )}
      </p>
      <div className="flex-1" />
      <div className="grid grid-cols-4 gap-x-[4cqw] gap-y-[3cqw]">
        {Array.from({ length: shown }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: identical sprites in a static grid.
          <div className="p" key={i} style={d(1800 + i * 110)}>
            <Byte
              body={i % 4 === 3 ? PALETTE.accent : PALETTE.paper}
              className="w-full"
              look={(i % 3) - 1}
              mood={i === shown - 1 ? "happy" : "open"}
            />
          </div>
        ))}
      </div>
      {data.totals.subagents > 0 ? (
        <p
          className="f mt-[5cqw] font-mono text-[2.8cqw] uppercase tracking-[0.1em] opacity-70"
          style={d(1800 + shown * 110)}
        >
          Plus {plural(data.totals.subagents, "subagent")} sent off on side
          quests
        </p>
      ) : null}
    </>
  );
}

/* ---------- manners ---------- */

/** One line on how often you were polite, by share of prompts. */
function mannersVerdict(rate: number) {
  if (rate >= 0.1) {
    return "Raised right. Claude noticed.";
  }
  if (rate >= 0.02) {
    return "Polite when it counts.";
  }
  return "Straight to business. No hard feelings.";
}

function Manners({ data }: { data: Wrapped }) {
  const { manners } = data;
  if (!manners) {
    return null;
  }
  const rows = [
    { count: manners.please, word: "please" },
    { count: manners.thanks, word: "thank you" },
  ];
  const rate =
    (manners.please + manners.thanks) / Math.max(1, data.totals.prompts);
  return (
    <>
      <Label className="r">Your manners</Label>
      <div className="mt-[5cqw] grid gap-[3cqw]">
        {rows.map((row, i) => (
          <div
            className="r flex items-baseline justify-between gap-[3cqw] border-(--rule) border-b pb-[2.4cqw]"
            key={row.word}
            style={d(300 + i * 400)}
          >
            <span className="font-serif text-[11cqw] italic leading-none tracking-[-0.03em]">
              &ldquo;{row.word}&rdquo;
            </span>
            <span className="font-mono text-[8cqw] tabular-nums">
              <CountUp delay={500 + i * 400} kind="int" value={row.count} />
            </span>
          </div>
        ))}
      </div>
      <p
        className="r mt-[4cqw] text-(--muted) text-[4.2cqw] leading-[1.45]"
        style={d(1400)}
      >
        Counted once per prompt. {mannersVerdict(rate)}
      </p>
      <div className="flex-1" />
      <div className="flex items-end gap-[4cqw]">
        <div className="p w-[18cqw] shrink-0" style={d(2200)}>
          <Byte
            className="w-full"
            mood={manners.interrupts ? "hurt" : "happy"}
          />
        </div>
        <p
          className="r pb-[1cqw] font-serif text-[6.4cqw] leading-[1.1]"
          style={d(2400)}
        >
          {manners.interrupts ? (
            <>
              You stopped Claude mid-reply{" "}
              <b className="font-medium font-mono text-clay">
                {times(manners.interrupts)}
              </b>{" "}
              {manners.interrupts === 1 ? "time" : "times"}.
            </>
          ) : (
            <>You never once cut Claude off.</>
          )}
        </p>
      </div>
    </>
  );
}

/* ---------- 10. models & tools ---------- */

const MCP_PREFIX = /^mcp:/;

function Toolbox({ data }: { data: Wrapped }) {
  const { models } = data;
  const totalReplies = models.reduce((a, m) => a + m.count, 0) || 1;
  const [fav] = models;
  const tools = data.tools.slice(0, 6);
  const t = data.totals;
  return (
    <>
      {fav ? (
        <>
          <Label className="r">Your model of the year</Label>
          <div className="mt-[2cqw] font-serif text-[17cqw] leading-[0.95] tracking-[-0.04em]">
            <Letters delay={300} step={55} text={fav.name} />
          </div>
          <p className="r mt-[2cqw] text-(--muted) text-[4cqw]" style={d(1100)}>
            <b className="font-medium font-mono text-paper">
              {Math.round((fav.count / totalReplies) * 100)}%
            </b>{" "}
            of {int(totalReplies)} replies.
          </p>
          <div className="mt-[4cqw] grid gap-[1.6cqw]">
            {models.slice(0, 4).map((m, i) => (
              <div
                className="r flex items-center gap-[2.5cqw] font-mono text-[3.1cqw]"
                key={m.name}
                style={d(1300 + i * 110)}
              >
                <span className="w-[24cqw] truncate">{m.name}</span>
                <i
                  className={cn(
                    "gx block h-[2.6cqw] rounded-[0.5cqw]",
                    i ? "bg-paper/35" : "bg-clay"
                  )}
                  style={{
                    ...d(1400 + i * 110),
                    width: `${Math.max(1, (m.count / totalReplies) * 58)}%`,
                  }}
                />
              </div>
            ))}
          </div>
        </>
      ) : null}
      <div className="flex-1" />
      {t.linesAdded > 0 ? (
        <div
          className="r flex items-baseline gap-[4cqw] font-mono"
          style={d(2000)}
        >
          <span className="text-[#9FD3A8] text-[7.5cqw]">
            +<CountUp delay={2000} kind="compact" value={t.linesAdded} />
          </span>
          <span className="text-[#E8A285] text-[7.5cqw]">
            −<CountUp delay={2100} kind="compact" value={t.linesRemoved} />
          </span>
          <span className="text-(--muted) text-[2.8cqw] uppercase tracking-[0.1em]">
            lines
            {t.filesTouched > 0 ? (
              <span className="block">in {compact(t.filesTouched)} files</span>
            ) : null}
          </span>
        </div>
      ) : null}
      {tools.length ? (
        <>
          <Label className="r mt-[4cqw]" style={d(2300)}>
            {compact(t.toolCalls)} tool calls · favourites
          </Label>
          <ul className="mt-[2cqw] flex flex-wrap gap-[1.6cqw]">
            {tools.map((tool, i) => (
              <li
                className="p rounded-[1cqw] border border-(--rule) px-[2.4cqw] py-[1.2cqw] font-mono text-[3.1cqw]"
                key={tool.name}
                style={d(2500 + i * 90)}
              >
                {tool.name.replace(MCP_PREFIX, "⚡ ")}{" "}
                <span className="text-(--muted)">{compact(tool.count)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}

/* ---------- skills ---------- */

function Skills({ data }: { data: Wrapped }) {
  const [top, ...rest] = data.skills;
  if (!top) {
    return null;
  }
  const runs = Math.max(data.totals.skillRuns, top.count);
  const name = `/${top.name}`;
  return (
    <>
      <Label className="r">Your go-to skill</Label>
      <div
        className="mt-[3cqw] break-all font-mono text-[clamp(8cqw,calc(150cqw/var(--len)),15cqw)] leading-[1] tracking-[-0.04em]"
        style={{ "--len": name.length } as React.CSSProperties}
      >
        <Letters delay={300} step={55} text={name} />
      </div>
      <p className="r mt-[3cqw] text-(--muted) text-[4.2cqw]" style={d(1100)}>
        You ran it{" "}
        <b className="font-medium font-mono text-ink">{int(top.count)}</b>{" "}
        {top.count === 1 ? "time" : "times"}
        {runs > top.count
          ? `, ${Math.round((top.count / runs) * 100)}% of all your skill runs.`
          : "."}
      </p>
      <div className="flex-1" />
      {rest.length ? (
        <>
          <Label className="r" style={d(1500)}>
            Also on repeat
          </Label>
          <div className="mt-[2.4cqw] grid gap-[1.8cqw]">
            {rest.slice(0, 5).map((skill, i) => (
              <div
                className="r flex items-center gap-[2.5cqw] font-mono text-[3.3cqw]"
                key={skill.name}
                style={d(1700 + i * 110)}
              >
                <span className="w-[34cqw] truncate">/{skill.name}</span>
                <i
                  className="gx block h-[2.6cqw] rounded-[0.5cqw] bg-ink/35"
                  style={{
                    ...d(1800 + i * 110),
                    width: `${Math.max(1, (skill.count / top.count) * 40)}%`,
                  }}
                />
                <span className="text-(--muted)">{compact(skill.count)}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {data.totals.skillsUsed > 1 ? (
        <p
          className="f mt-[4cqw] font-mono text-(--muted) text-[2.8cqw] uppercase tracking-[0.1em]"
          style={d(2600)}
        >
          {plural(data.totals.skillsUsed, "skill")} · {plural(runs, "run")}
        </p>
      ) : null}
    </>
  );
}

/* ---------- 11. words ---------- */

function Words({ data }: { data: Wrapped }) {
  const phrase = data.catchphrase;
  return (
    <>
      {phrase ? (
        <>
          <Label className="r text-clay-ink">Your catchphrase</Label>
          <blockquote
            className="mt-[4cqw] font-serif text-[clamp(9cqw,calc(220cqw/var(--len)),15cqw)] italic leading-[1.02] tracking-[-0.03em]"
            style={{ "--len": phrase.phrase.length + 2 } as React.CSSProperties}
          >
            <Letters delay={300} step={45} text={`“${phrase.phrase}”`} />
          </blockquote>
          <p
            className="r mt-[3cqw] text-(--muted) text-[4.2cqw]"
            style={d(1200 + phrase.phrase.length * 40)}
          >
            You typed it in{" "}
            <b className="font-medium font-mono text-ink">
              {int(phrase.count)}
            </b>{" "}
            different prompts. Claude got the message.
          </p>
        </>
      ) : (
        <>
          <Label className="r text-clay-ink">How you talk to Claude</Label>
          <div className="mt-[4cqw] font-serif text-[22cqw] leading-[0.9] tracking-[-0.04em]">
            <CountUp
              delay={300}
              kind="int"
              value={data.totals.avgPromptChars}
            />
          </div>
          <p
            className="r mt-[2cqw] font-serif text-[7cqw] leading-tight"
            style={d(900)}
          >
            characters per prompt, on average.
          </p>
        </>
      )}
      <div className="flex-1" />
      {data.words.length ? (
        <>
          <Label className="r" style={d(1800)}>
            Words only you use
          </Label>
          <ul className="mt-[3cqw] flex flex-wrap gap-[2cqw]">
            {data.words.slice(0, 6).map((w, i) => (
              <li
                className="p rounded-full bg-ink px-[3.6cqw] py-[1.6cqw] font-mono text-[4cqw] text-paper"
                key={w.word}
                style={{
                  ...d(2000 + i * 120),
                  rotate: `${((i * 37) % 7) - 3}deg`,
                }}
              >
                {w.word} <span className="text-clay-light">×{w.count}</span>
              </li>
            ))}
          </ul>
          <p
            className="f mt-[3cqw] text-(--muted) text-[3.6cqw]"
            style={d(2900)}
          >
            Not in any dictionary. Totally in yours.
          </p>
        </>
      ) : null}
      {phrase ? (
        <p
          className="f mt-[4cqw] font-mono text-(--muted) text-[2.7cqw] uppercase tracking-[0.1em]"
          style={d(3200)}
        >
          {int(data.totals.prompts)} prompts · avg{" "}
          {int(data.totals.avgPromptChars)} characters
        </p>
      ) : null}
    </>
  );
}

/* ---------- 12. persona ---------- */

function Persona({ data }: { data: Wrapped }) {
  const { persona } = data;
  if (!persona) {
    return null;
  }
  return (
    <>
      <div className="pointer-events-none absolute top-[14cqw] left-1/2 w-[120cqw] -translate-x-1/2 opacity-[0.12]">
        <div className="f">
          <SparkFlower color="var(--color-ink)" />
        </div>
      </div>
      <Label className="r relative">Your Claude personality</Label>
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <div className="p w-[34cqw]" style={d(600)}>
          <Byte
            body={PALETTE.paper}
            className="w-full"
            frame="air"
            mood="happy"
          />
        </div>
        <h2 className="mt-[6cqw] text-balance font-serif text-[14cqw] leading-[0.92] tracking-[-0.04em]">
          <Letters delay={1200} step={50} text={persona.title} />
        </h2>
        <p
          className="r mt-[5cqw] max-w-[62cqw] text-balance font-serif text-[5.6cqw] italic leading-[1.3]"
          style={d(1400 + persona.title.length * 50)}
        >
          {persona.line}
        </p>
      </div>
    </>
  );
}

/* ---------- assembly ---------- */

/** Worth a growth card: well up on last year, or a busiest month well above the first. */
function grew(data: Wrapped) {
  const months = data.months ?? [];
  const firstMonth = months.findIndex((m) => m > 0);
  const peakMonth = months.indexOf(Math.max(...months));
  const growsByMonth =
    firstMonth >= 0 &&
    peakMonth > firstMonth &&
    months[peakMonth] / months[firstMonth] >= 1.3;
  const prev = data.prevYear;
  const growsByYear =
    prev !== null &&
    prev.hoursTogether > 0 &&
    data.totals.hoursTogether > prev.hoursTogether * 1.2;
  return growsByYear || growsByMonth;
}

/** Enough please, thanks or interruptions to be worth a card. */
function hasManners(data: Wrapped) {
  const m = data.manners;
  return m !== null && (m.please + m.thanks >= 3 || m.interrupts >= 3);
}

/** The first prompt, typed out again; it stays up until the typing has settled. */
function firstPromptCard(data: Wrapped): CardDef[] {
  const first = data.firstPrompt;
  if (!first) {
    return [];
  }
  const done = typedAt(first.text);
  return [
    {
      cues: [[done + 350, "reveal"]],
      duration: Math.max(8000, done + 3600),
      id: "first-prompt",
      render: () => <FirstPrompt data={data} first={first} />,
      theme: "paper",
    },
  ];
}

function limitsCard(data: Wrapped): CardDef[] {
  if (!data.limits?.hits) {
    return [];
  }
  return [
    {
      cues: [[WALL_HIT, "stomp"]],
      duration: 9000,
      id: "limits",
      render: () => <SessionLimits data={data} />,
      theme: "coal",
    },
  ];
}

export function buildCards(data: Wrapped): CardDef[] {
  const cards: CardDef[] = [];
  const t = data.totals;
  cards.push({
    duration: null,
    id: "open",
    render: () => <Opener data={data} />,
    theme: "ink",
  });
  cards.push(...firstPromptCard(data));
  if (t.hoursTogether > 0) {
    cards.push({
      cues: [[3600, "stomp"]],
      duration: 9000,
      id: "hours",
      render: () => <HoursTogether data={data} />,
      theme: "coal",
    });
  }
  if (grew(data)) {
    cards.push({
      cues: [[200, "stomp"]],
      duration: 7500,
      id: "growth",
      render: () => <Growth data={data} />,
      theme: "clay",
    });
  }
  if (sumTokens(data) > 0) {
    cards.push({
      duration: 8500,
      id: "tokens",
      render: () => <Tokens data={data} />,
      theme: "coal",
    });
  }
  if (data.cost && data.cost.apiUsd > 0) {
    cards.push({
      cues: [[3800, "stomp"]],
      duration: 9500,
      id: "value",
      render: () => <Value data={data} />,
      theme: "ink",
    });
  }
  if (data.daily.some((v) => v > 0)) {
    cards.push({
      cues: [[1800, "stomp"]],
      duration: 9000,
      id: "heatmap",
      render: () => <Heatmap data={data} />,
      theme: "ink",
    });
  }
  if (data.hours?.some((v) => v > 0)) {
    cards.push({
      duration: 8500,
      id: "clock",
      render: () => <Clock data={data} />,
      theme: "coal",
    });
  }
  if ((data.longestSitting?.hours ?? 0) >= 1) {
    cards.push({
      cues: [[300, "stomp"]],
      duration: 8500,
      id: "marathon",
      render: () => <Marathon data={data} />,
      theme: "ink",
    });
  }
  cards.push(...limitsCard(data));
  if (data.projects.length) {
    cards.push({
      duration: 8500,
      id: "projects",
      render: () => <Projects data={data} />,
      theme: "paper",
    });
  }
  if ((data.parallel?.peak ?? 0) >= 2) {
    cards.push({
      cues: [[200, "stomp"]],
      duration: 8000,
      id: "parallel",
      render: () => <Parallel data={data} />,
      theme: "clay",
    });
  }
  if (data.models.length || data.tools.length) {
    cards.push({
      duration: 8500,
      id: "toolbox",
      render: () => <Toolbox data={data} />,
      theme: "ink",
    });
  }
  if ((data.skills[0]?.count ?? 0) >= 3) {
    cards.push({
      cues: [[300, "stomp"]],
      duration: 8000,
      id: "skills",
      render: () => <Skills data={data} />,
      theme: "clay",
    });
  }
  if (data.catchphrase || data.words.length || t.avgPromptChars > 0) {
    cards.push({
      duration: 8500,
      id: "words",
      render: () => <Words data={data} />,
      theme: "paper",
    });
  }
  if (hasManners(data)) {
    cards.push({
      cues: [[2200, "stomp"]],
      duration: 8000,
      id: "manners",
      render: () => <Manners data={data} />,
      theme: "coal",
    });
  }
  if (data.persona) {
    cards.push({
      cues: [
        [600, "reveal"],
        [1500, "win"],
      ],
      duration: 8500,
      id: "persona",
      render: () => <Persona data={data} />,
      theme: "clay",
    });
  }
  // The export studio replaces the old summary card: its first poster is that
  // summary, so the story still ends on it, now with a way to take it along.
  cards.push({
    duration: null,
    id: "studio",
    interactive: true,
    render: (ctx) => <ExportStudio data={data} onReplay={ctx.replay} />,
    theme: "paper",
  });
  return cards;
}
