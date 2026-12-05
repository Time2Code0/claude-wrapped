import type { Masks } from "@/lib/wrapped/caption";
import type { Wrapped } from "@/lib/wrapped/schema";

import { cn } from "cn";

import { DotText } from "@/components/pixel/dot-text";
import { Byte, PixelGrid } from "@/components/pixel/sprite";
import { SparkFlower } from "@/components/story/primitives";
import { config } from "@/config/site";
import { HEART, PALETTE, PERSON } from "@/lib/pixel/sprites";
import {
  compact,
  dayLabel,
  hourLabel,
  hours,
  int,
  monthShort,
  peakName,
  times,
  usd,
  WEEKDAYS,
} from "@/lib/wrapped/format";
import {
  peakHour,
  planValue,
  projectName,
  streakSpan,
  sumTokens,
} from "@/lib/wrapped/stats";

/* ---------- formats & swatches ---------- */

export type Format = "story" | "portrait" | "square" | "wide";

export const FORMATS: {
  id: Format;
  label: string;
  width: number;
  height: number;
}[] = [
  { height: 1920, id: "story", label: "Story", width: 1080 },
  { height: 1350, id: "portrait", label: "Portrait", width: 1080 },
  { height: 1080, id: "square", label: "Square", width: 1080 },
  { height: 1080, id: "wide", label: "Wide", width: 1920 },
];

export type SwatchId = "charcoal" | "black" | "paper" | "sand" | "clay";

export interface Swatch {
  /** hero highlights, the peak bar, heatmap cells */
  accent: string;
  bg: string;
  /** Byte's body colour, so he never melts into the background */
  byte: string;
  /** an empty heatmap cell */
  cell: string;
  fg: string;
  id: SwatchId;
  label: string;
  muted: string;
  /** the pixel person's body */
  person: string;
  rule: string;
  /** secondary bars and marks */
  soft: string;
}

const LIGHT_INK = {
  cell: "rgba(31,30,28,.08)",
  fg: "#1F1E1C",
  muted: "rgba(31,30,28,.62)",
  person: "#1F1E1C",
  rule: "rgba(31,30,28,.18)",
  soft: "rgba(31,30,28,.28)",
};
const DARK_INK = {
  cell: "rgba(245,241,234,.08)",
  fg: "#F5F1EA",
  muted: "rgba(245,241,234,.6)",
  person: "#F5F1EA",
  rule: "rgba(245,241,234,.16)",
  soft: "rgba(245,241,234,.42)",
};

export const SWATCHES: Swatch[] = [
  {
    ...DARK_INK,
    accent: "#D97757",
    bg: "#262624",
    byte: PALETTE.clay,
    id: "charcoal",
    label: "Charcoal",
  },
  {
    ...DARK_INK,
    accent: "#D97757",
    bg: "#141413",
    byte: PALETTE.clay,
    id: "black",
    label: "Black",
  },
  {
    ...LIGHT_INK,
    accent: "#C8643F",
    bg: "#F5F1EA",
    byte: PALETTE.clay,
    id: "paper",
    label: "Paper",
  },
  {
    ...LIGHT_INK,
    accent: "#B04F2F",
    bg: "#E3D2B4",
    byte: PALETTE.clay,
    id: "sand",
    label: "Sand",
  },
  {
    ...LIGHT_INK,
    accent: "#F5F1EA",
    bg: "#D97757",
    byte: PALETTE.paper,
    cell: "rgba(31,30,28,.12)",
    id: "clay",
    label: "Clay",
    muted: "rgba(31,30,28,.7)",
    person: "#F5F1EA",
    rule: "rgba(31,30,28,.24)",
  },
];

/* ---------- shared bits ---------- */

/** Hero sizes grow with the room a format has; the base is a square. */
const SCALE: Record<Format, number> = {
  portrait: 1.04,
  square: 0.88,
  story: 1.18,
  wide: 0.94,
};

interface PosterContext {
  data: Wrapped;
  format: Format;
  masks: Masks;
  /** a cqmin length, scaled for the format */
  s: (n: number) => string;
  swatch: Swatch;
  /** story or portrait: room to stack */
  tall: boolean;
}

interface PosterParts {
  /** details sit below the hero, or beside it in wide */
  details?: React.ReactNode;
  hero: React.ReactNode;
  /** keep the details below the hero in wide too */
  stack?: boolean;
}

export interface PosterDef {
  id: string;
  label: string;
  parts: (ctx: PosterContext) => PosterParts;
  /** show the personality line above the footer when there is room */
  signature?: boolean;
}

function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "font-sans font-semibold text-(--muted) text-[2.1cqmin] uppercase leading-tight tracking-[0.18em]",
        className
      )}
    >
      {children}
    </div>
  );
}

/** A blacked-out word, for names and amounts the viewer chose to hide. */
function Redacted({ chars }: { chars: number }) {
  return (
    <span
      className="inline-block h-[0.74em] translate-y-[0.08em] rounded-[0.12em] bg-current opacity-85"
      style={{ width: `${Math.min(12, Math.max(3, chars)) * 0.5}em` }}
    >
      <span className="sr-only">hidden</span>
    </span>
  );
}

function Money({ value, masks }: { value: number; masks: Masks }) {
  return masks.money ? <Redacted chars={usd(value).length} /> : usd(value);
}

function StatRows({ rows }: { rows: [string, React.ReactNode][] }) {
  if (!rows.length) {
    return null;
  }
  return (
    <dl className="grid font-mono text-[2.7cqmin]">
      {rows.map(([label, value]) => (
        <div
          className="flex items-baseline justify-between gap-[3cqmin] border-(--rule) border-b-[0.2cqmin] py-[1.5cqmin] first:border-t-[0.2cqmin]"
          key={label}
        >
          <dt className="whitespace-nowrap text-(--muted) text-[1.9cqmin] uppercase tracking-[0.14em]">
            {label}
          </dt>
          <dd className="truncate text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- variants ---------- */

function summaryParts({
  data,
  format,
  masks,
  s,
  swatch,
  tall,
}: PosterContext): PosterParts {
  const t = data.totals;
  const tiles: [string, string][] = [
    ["Hours together", hours(t.hoursTogether)],
    ["Prompts", compact(t.prompts)],
    ["Longest streak", data.streak?.days ? `${data.streak.days} days` : "—"],
    ["Tokens", compact(sumTokens(data))],
  ];
  const rows: [string, React.ReactNode][] = [];
  const [top] = data.projects;
  if (top) {
    rows.push([
      "Top project",
      masks.projects ? (
        <Redacted chars={top.name.length} key="top" />
      ) : (
        projectName(top.name)
      ),
    ]);
  }
  if (data.persona) {
    rows.push(["Personality", data.persona.title]);
  }
  if (data.models[0]) {
    rows.push(["Favourite model", data.models[0].name]);
  }
  const peak = peakHour(data);
  if (peak !== null) {
    rows.push(["Peak hour", hourLabel(peak)]);
  }
  const value = planValue(data);
  if (value) {
    rows.push([
      "Worth at API prices",
      <Money key="worth" masks={masks} value={value.worth} />,
    ]);
  }
  if (t.linesAdded > 0) {
    rows.push(["Lines written", int(t.linesAdded)]);
  }
  const rowCount = { portrait: 4, square: 2, story: 6, wide: 4 }[format];
  /** story and wide have room for a louder masthead */
  const big = format === "story" || format === "wide";

  return {
    details: (
      <>
        <dl className="grid grid-cols-2 gap-[0.25cqmin] overflow-hidden rounded-[1.4cqmin] border-(--rule) border-[0.25cqmin] bg-(--rule)">
          {tiles.map(([label, val]) => (
            <div className="bg-(--bg) px-[3cqmin] py-[2.4cqmin]" key={label}>
              <dt className="font-sans font-semibold text-(--muted) text-[1.8cqmin] uppercase tracking-[0.14em]">
                {label}
              </dt>
              <dd
                className="mt-[0.8cqmin] font-serif leading-none tracking-[-0.02em]"
                style={{ fontSize: tall ? s(6.4) : s(6.6) }}
              >
                {val}
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-[3.4cqmin]">
          <StatRows rows={rows.slice(0, rowCount)} />
        </div>
      </>
    ),
    hero: (
      <>
        <div className="flex items-start justify-between gap-[4cqmin]">
          <div>
            <Eyebrow>Your year with Claude Code</Eyebrow>
            <DotText
              className="mt-[2.4cqmin]"
              style={{ width: s(big ? 46 : 34) }}
              text={String(data.year)}
            />
          </div>
          <Byte
            body={swatch.byte}
            mood="happy"
            style={{ width: s(big ? 20 : 17) }}
          />
        </div>
        <div
          className="mt-[2cqmin] font-serif text-(--accent) italic leading-[0.95] tracking-[-0.04em]"
          style={{ fontSize: s(big ? 21 : 13) }}
        >
          wrapped.
        </div>
      </>
    ),
  };
}

function personaParts({ data, format, s, swatch }: PosterContext): PosterParts {
  const { persona } = data;
  if (!persona) {
    return { hero: null };
  }
  const wide = format === "wide";
  return {
    hero: (
      <div
        className={cn(
          "relative flex flex-1 items-center",
          wide ? "flex-row gap-[8cqmin]" : "flex-col justify-center text-center"
        )}
      >
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.13]"
          style={{ width: s(wide ? 120 : 108) }}
        >
          <SparkFlower className="w-full" color={swatch.fg} spin={false} />
        </div>
        <Byte
          body={swatch.byte}
          className="relative shrink-0"
          frame="air"
          mood="happy"
          style={{ width: s(wide ? 36 : 30) }}
        />
        <div className={cn("relative", wide ? "" : "mt-[6cqmin]")}>
          <Eyebrow>Your Claude personality</Eyebrow>
          <h2
            className="mt-[2.4cqmin] text-balance font-normal font-serif leading-[0.92] tracking-[-0.04em]"
            style={{ fontSize: s(persona.title.length > 16 ? 11 : 13) }}
          >
            {persona.title}
          </h2>
          <p
            className={cn(
              "mt-[3.6cqmin] text-balance font-serif text-(--muted) italic leading-[1.3]",
              wide ? "max-w-[80cqmin]" : "mx-auto max-w-[72cqmin]"
            )}
            style={{ fontSize: s(4.4) }}
          >
            {persona.line}
          </p>
        </div>
      </div>
    ),
  };
}

const HEARTS = [
  { left: 38, opacity: 1, size: 7, top: 6 },
  { left: 52, opacity: 0.6, size: 4.6, top: 0 },
  { left: 61, opacity: 0.35, size: 3.4, top: 14 },
];

function togetherParts({
  data,
  format,
  s,
  swatch,
}: PosterContext): PosterParts {
  const t = data.totals;
  const ratio =
    t.claudeHours > t.hoursTogether && t.hoursTogether > 0
      ? t.claudeHours / t.hoursTogether
      : 0;
  const wide = format === "wide";
  /** the pixel scene fills the extra height of a story */
  const zoom = format === "story" ? 1.3 : 1;
  return {
    details: (
      <>
        <div className="flex flex-wrap items-baseline gap-x-[4cqmin] gap-y-[1.5cqmin] font-mono text-[3cqmin]">
          <span className="flex items-center gap-[1.4cqmin]">
            <i
              className="block size-[1.8cqmin] rounded-full"
              style={{ background: swatch.person }}
            />
            <span className="text-(--muted) text-[2cqmin] uppercase tracking-[0.14em]">
              You
            </span>
            {hours(t.hoursTogether)}h
          </span>
          {t.claudeHours > 0 ? (
            <span className="flex items-center gap-[1.4cqmin]">
              <i
                className="block size-[1.8cqmin] rounded-full"
                style={{ background: swatch.byte }}
              />
              <span className="text-(--muted) text-[2cqmin] uppercase tracking-[0.14em]">
                Claude
              </span>
              {hours(t.claudeHours)}h
            </span>
          ) : null}
          {ratio ? (
            <span
              className="ml-auto font-serif text-(--accent) leading-none"
              style={{ fontSize: s(9) }}
            >
              {times(ratio)}×
            </span>
          ) : null}
        </div>
        <p
          className="mt-[2.6cqmin] text-(--muted) leading-[1.45]"
          style={{ fontSize: s(3.2) }}
        >
          That&rsquo;s {(t.hoursTogether / 24).toFixed(1)} full days side by
          side, across {int(t.sessions)} sessions.
        </p>
      </>
    ),
    hero: (
      <>
        <div className="flex items-end gap-[2.6cqmin]">
          <div
            className="font-serif leading-[0.82] tracking-[-0.05em]"
            style={{ fontSize: s(hours(t.hoursTogether).length > 4 ? 22 : 27) }}
          >
            {hours(t.hoursTogether)}
          </div>
          <div
            className="pb-[1cqmin] font-serif leading-[1.02]"
            style={{ fontSize: s(6.4) }}
          >
            hours
            <br />
            together
          </div>
        </div>
        <div
          className={cn(
            "relative mx-auto",
            wide ? "mt-[5cqmin]" : "mt-[4cqmin]"
          )}
          style={{ height: s(30 * zoom), width: s(64 * zoom) }}
        >
          {HEARTS.map((h) => (
            <PixelGrid
              className="absolute"
              colors={{ "#": swatch.accent }}
              key={h.left}
              rows={HEART.rows}
              style={{
                left: `${h.left}%`,
                opacity: h.opacity,
                top: `${h.top}%`,
                width: s(h.size * zoom),
              }}
            />
          ))}
          <PixelGrid
            className="absolute bottom-0 left-[12%]"
            colors={{ "#": swatch.person, e: swatch.bg, h: "#8A847B" }}
            rows={PERSON.rows}
            style={{ width: s(14 * zoom) }}
          />
          <Byte
            body={swatch.byte}
            className="absolute right-[10%] bottom-0"
            mood="happy"
            style={{ width: s(25 * zoom) }}
          />
          <div className="absolute inset-x-0 -bottom-[1.6cqmin] h-[0.7cqmin] bg-[radial-gradient(circle,var(--rule)_40%,transparent_45%)] bg-size-[1.9cqmin_0.7cqmin]" />
        </div>
      </>
    ),
  };
}

function clockParts({ data, format, s, swatch }: PosterContext): PosterParts {
  const list = data.hours ?? [];
  const max = Math.max(...list, 0.0001);
  const peak = list.indexOf(max);
  const [name, line] = peakName(peak);
  const week = data.weekdays ?? [];
  const wMax = Math.max(...week, 0.0001);
  const topDay = week.indexOf(wMax);
  const r0 = 44;
  const wide = format === "wide";
  return {
    details: (
      <>
        <div
          className="font-serif leading-none tracking-[-0.03em]"
          style={{ fontSize: s(9.5) }}
        >
          {name}
        </div>
        <p
          className="mt-[2cqmin] font-serif text-(--muted) italic leading-[1.35]"
          style={{ fontSize: s(4) }}
        >
          {line}
        </p>
        {(format === "story" || wide) && week.length === 7 && wMax > 0 ? (
          <div className="mt-[5cqmin]">
            <div className="flex h-[11cqmin] items-end gap-[1.4cqmin]">
              {week.map((v, i) => (
                <i
                  className="block flex-1 rounded-t-[0.6cqmin]"
                  key={WEEKDAYS[i]}
                  style={{
                    background: i === topDay ? swatch.accent : swatch.soft,
                    height: `${Math.max(4, (v / wMax) * 100)}%`,
                  }}
                />
              ))}
            </div>
            <div className="mt-[1cqmin] flex gap-[1.4cqmin] font-mono text-[1.9cqmin]">
              {WEEKDAYS.map((day, i) => (
                <span
                  className={cn(
                    "flex-1 text-center",
                    i === topDay ? "text-(--accent)" : "text-(--muted)"
                  )}
                  key={day}
                >
                  {day.charAt(0)}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </>
    ),
    hero: (
      <svg
        aria-label={`Hours of the day, peaking at ${hourLabel(peak)}`}
        className="mx-auto block overflow-visible"
        role="img"
        style={{ width: s(wide ? 62 : 60) }}
        viewBox="-112 -112 224 224"
      >
        <circle
          fill="none"
          r={r0 - 6}
          stroke={swatch.rule}
          strokeDasharray="1 4"
          strokeWidth="1.4"
        />
        {list.map((v, h) => {
          const len = Math.max(2.5, (v / max) * 52);
          return (
            <rect
              fill={h === peak ? swatch.accent : swatch.soft}
              height={len}
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the hour of day, a stable identity.
              key={h}
              rx="3.4"
              transform={`rotate(${h * 15 + 7.5})`}
              width="6.8"
              x="-3.4"
              y={-(r0 + len)}
            />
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
            fill={swatch.muted}
            fontFamily="var(--font-mono)"
            fontSize="7"
            key={label}
            textAnchor="middle"
            x={x}
            y={y}
          >
            {label}
          </text>
        ))}
        <text
          fill={swatch.muted}
          fontFamily="var(--font-sans)"
          fontSize="5.6"
          fontWeight="600"
          letterSpacing="1"
          textAnchor="middle"
          y="-13"
        >
          PEAK
        </text>
        <text
          fill={swatch.accent}
          fontFamily="var(--font-serif)"
          fontSize="24"
          textAnchor="middle"
          y="12"
        >
          {hourLabel(peak)}
        </text>
      </svg>
    ),
  };
}

function HeatGrid({
  data,
  from,
  to,
  swatch,
}: {
  data: Wrapped;
  from: number;
  to: number;
  swatch: Swatch;
}) {
  const { year, daily } = data;
  const max = Math.max(...daily, 0.0001);
  const offset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const cells: React.ReactNode[] = [];
  for (let w = from; w < to; w += 1) {
    for (let r = 0; r < 7; r += 1) {
      const i = w * 7 + r - offset;
      const key = `${w}-${r}`;
      if (i < 0 || i >= daily.length) {
        cells.push(<i className="block aspect-square" key={key} />);
        continue;
      }
      const v = daily[i];
      const level = v > 0 ? Math.max(1, Math.ceil(4 * Math.sqrt(v / max))) : 0;
      cells.push(
        <i
          className="block aspect-square rounded-[18%]"
          key={key}
          style={{
            background: level ? swatch.accent : swatch.cell,
            opacity: level ? [0, 0.32, 0.55, 0.78, 1][level] : 1,
          }}
        />
      );
    }
  }
  return (
    <div
      className="grid grid-flow-col grid-rows-7 gap-[0.45cqmin]"
      style={{ gridTemplateColumns: `repeat(${to - from}, 1fr)` }}
    >
      {cells}
    </div>
  );
}

function streakParts({ data, format, s, swatch }: PosterContext): PosterParts {
  const { year, daily } = data;
  const offset = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const weeks = Math.ceil((daily.length + offset) / 7);
  const half = Math.ceil(weeks / 2);
  const wide = format === "wide";
  const span = streakSpan(data);
  const months = data.months ?? [];
  const loudest = months.length ? months.indexOf(Math.max(...months)) : -1;
  const rows: [string, React.ReactNode][] = [];
  if (loudest >= 0 && months[loudest] > 0) {
    rows.push([
      "Loudest month",
      `${monthShort(loudest)} · ${hours(months[loudest])}h`,
    ]);
  }
  if (data.busiestDay) {
    rows.push([
      "Biggest day",
      `${dayLabel(data.busiestDay.date)} · ${hours(data.busiestDay.hours)}h`,
    ]);
  }
  rows.push(["Days you showed up", int(data.totals.activeDays)]);
  const rowCount = { portrait: 1, square: 0, story: 3, wide: 0 }[format];
  const days = data.streak?.days ?? 0;
  return {
    details: (
      <>
        <div className="flex items-end gap-[3.4cqmin]">
          <div
            className="font-serif leading-[0.8] tracking-[-0.05em]"
            style={{ fontSize: s(days ? 24 : 20) }}
          >
            {days || int(data.totals.activeDays)}
          </div>
          <div className="pb-[0.6cqmin]">
            <div
              className="font-serif leading-[1.02]"
              style={{ fontSize: s(6.2) }}
            >
              {days ? "days in a row" : "days with Claude"}
            </div>
            {span ? (
              <p
                className="mt-[1cqmin] text-(--muted)"
                style={{ fontSize: s(2.9) }}
              >
                {dayLabel(span.start)} → {dayLabel(span.end)}
                {span.alive ? ", still going" : ""}
              </p>
            ) : null}
          </div>
        </div>
        {rowCount ? (
          <div className="mt-[4cqmin]">
            <StatRows rows={rows.slice(0, rowCount)} />
          </div>
        ) : null}
      </>
    ),
    hero: (
      <>
        <Eyebrow>Every day of {year}</Eyebrow>
        <div className="mt-[2.6cqmin] grid gap-[2cqmin]">
          {wide ? (
            <HeatGrid data={data} from={0} swatch={swatch} to={weeks} />
          ) : (
            <>
              <HeatGrid data={data} from={0} swatch={swatch} to={half} />
              <HeatGrid data={data} from={half} swatch={swatch} to={weeks} />
            </>
          )}
        </div>
      </>
    ),
    stack: true,
  };
}

function verdict(ratio: number) {
  if (ratio >= 1.5) {
    return "the value. Money well spent.";
  }
  if (ratio >= 1) {
    return "the value. Fair and square.";
  }
  return "the sticker price. Room to grow.";
}

function valueParts({ data, masks, s, swatch }: PosterContext): PosterParts {
  const value = planValue(data);
  if (!value) {
    return { hero: null };
  }
  const len = usd(value.worth).length;
  return {
    details:
      value.paid > 0 ? (
        <>
          <div className="grid gap-[2cqmin] font-mono text-[2.6cqmin]">
            {(
              [
                ["Worth", value.worth, swatch.accent, 100],
                [
                  "Paid",
                  value.paid,
                  swatch.soft,
                  Math.max(2, (value.paid / value.worth) * 100),
                ],
              ] as const
            ).map(([label, amount, color, width]) => (
              <div
                className="grid grid-cols-[12cqmin_1fr] items-center gap-[2cqmin]"
                key={label}
              >
                <span className="text-(--muted) text-[1.9cqmin] uppercase tracking-[0.14em]">
                  {label}
                </span>
                <span className="flex items-center gap-[2cqmin]">
                  <i
                    className="block h-[3.4cqmin] rounded-[0.6cqmin]"
                    style={{
                      background: color,
                      width: `${Math.min(width, 78)}%`,
                    }}
                  />
                  <span className="whitespace-nowrap">
                    <Money masks={masks} value={amount} />
                  </span>
                </span>
              </div>
            ))}
          </div>
          <p className="mt-[3cqmin] font-mono text-(--muted) text-[1.9cqmin]">
            Estimated at API list prices
            {value.planName
              ? `, vs. ${masks.money ? "" : `${usd(value.planUsdMonth)}/mo `}${value.planName} × ${value.months} months`
              : ""}
            .
          </p>
        </>
      ) : null,
    hero: (
      <>
        <Eyebrow>Your tokens, at API prices</Eyebrow>
        <div
          className="mt-[2.4cqmin] font-serif leading-[0.9] tracking-[-0.04em]"
          style={{ fontSize: s(Math.min(22, 120 / Math.max(5, len))) }}
        >
          <Money masks={masks} value={value.worth} />
        </div>
        {value.ratio > 0 ? (
          <div className="mt-[4cqmin] flex items-end gap-[4cqmin]">
            <div
              className="font-serif text-(--accent) leading-none tracking-[-0.04em]"
              style={{ fontSize: s(18) }}
            >
              {times(value.ratio)}×
            </div>
            <div
              className="pb-[2cqmin] font-serif italic leading-tight"
              style={{ fontSize: s(5) }}
            >
              {verdict(value.ratio)}
            </div>
          </div>
        ) : null}
      </>
    ),
  };
}

function wordsParts({ data, s, swatch, tall }: PosterContext): PosterParts {
  const phrase = data.catchphrase;
  const words = data.words.slice(0, 6);
  return {
    details: words.length ? (
      <>
        <Eyebrow>Words only you use</Eyebrow>
        <ul className="mt-[2.6cqmin] flex flex-wrap gap-[1.6cqmin]">
          {words.map((w, i) => (
            <li
              className="whitespace-nowrap rounded-full px-[2.8cqmin] py-[1.2cqmin] font-mono"
              key={w.word}
              style={{
                background: swatch.fg,
                color: swatch.bg,
                fontSize: s(3.2),
                rotate: `${((i * 37) % 7) - 3}deg`,
              }}
            >
              {w.word}{" "}
              <span
                style={{
                  color:
                    swatch.byte === PALETTE.paper ? swatch.bg : PALETTE.clay,
                }}
              >
                ×{w.count}
              </span>
            </li>
          ))}
        </ul>
        {tall ? (
          <div className="mt-[5cqmin]">
            <StatRows
              rows={[
                ["Prompts this year", int(data.totals.prompts)],
                [
                  "Average prompt",
                  `${int(data.totals.avgPromptChars)} characters`,
                ],
              ]}
            />
          </div>
        ) : null}
      </>
    ) : null,
    hero: phrase ? (
      <>
        <Eyebrow>Your catchphrase</Eyebrow>
        <blockquote
          className="mt-[3cqmin] font-serif italic leading-[1.02] tracking-[-0.03em]"
          style={{
            fontSize: s(
              tall
                ? Math.min(18, Math.max(10, 260 / (phrase.phrase.length + 2)))
                : Math.min(13, Math.max(8, 190 / (phrase.phrase.length + 2)))
            ),
          }}
        >
          &ldquo;{phrase.phrase}&rdquo;
        </blockquote>
        <p
          className="mt-[2.4cqmin] text-(--muted)"
          style={{ fontSize: s(3.3) }}
        >
          Typed in {int(phrase.count)} different prompts. Claude got the
          message.
        </p>
      </>
    ) : (
      <>
        <Eyebrow>How you talk to Claude</Eyebrow>
        <div
          className="mt-[3cqmin] font-serif leading-[0.9] tracking-[-0.04em]"
          style={{ fontSize: s(20) }}
        >
          {int(data.totals.avgPromptChars)}
        </div>
        <p className="mt-[2cqmin] font-serif" style={{ fontSize: s(5.6) }}>
          characters per prompt, on average.
        </p>
      </>
    ),
  };
}

/** The poster styles this data can fill, in carousel order. */
export function buildPosters(data: Wrapped): PosterDef[] {
  const list: PosterDef[] = [
    { id: "summary", label: "Summary", parts: summaryParts },
  ];
  if (data.persona) {
    list.push({ id: "persona", label: "Persona", parts: personaParts });
  }
  if (data.totals.hoursTogether > 0) {
    list.push({
      id: "together",
      label: "Together",
      parts: togetherParts,
      signature: true,
    });
  }
  if (peakHour(data) !== null) {
    list.push({
      id: "clock",
      label: "Clock",
      parts: clockParts,
      signature: true,
    });
  }
  if (data.daily.some((v) => v > 0)) {
    list.push({
      id: "streak",
      label: "Streak",
      parts: streakParts,
      signature: true,
    });
  }
  if (planValue(data)) {
    list.push({
      id: "value",
      label: "Value",
      parts: valueParts,
      signature: true,
    });
  }
  if (data.catchphrase || data.words.length || data.totals.avgPromptChars > 0) {
    list.push({
      id: "words",
      label: "Words",
      parts: wordsParts,
      signature: true,
    });
  }
  return list;
}

/* ---------- the frame ---------- */

const HOST = (() => {
  try {
    return new URL(config.url).host;
  } catch {
    return config.url;
  }
})();

export interface PosterProps {
  className?: string;
  data: Wrapped;
  def: PosterDef;
  format: Format;
  /** PNG data URL of the paper grain, or null to skip it */
  grain: string | null;
  masks: Masks;
  ref?: React.Ref<HTMLDivElement>;
  style?: React.CSSProperties;
  swatch: Swatch;
}

/**
 * A still poster. Everything is sized in cqmin of the poster itself, so the
 * same markup renders as a thumbnail and at full export resolution.
 */
export function Poster({
  className,
  data,
  def,
  format,
  grain,
  masks,
  ref,
  style,
  swatch,
}: PosterProps) {
  const k = SCALE[format];
  const tall = format === "story" || format === "portrait";
  const wide = format === "wide";
  const ctx: PosterContext = {
    data,
    format,
    masks,
    s: (n) => `${(n * k).toFixed(2)}cqmin`,
    swatch,
    tall,
  };
  const { hero, details, stack } = def.parts(ctx);
  const sideBySide = wide && !stack;
  const range = data.range
    ? `${dayLabel(data.range.first)} – ${dayLabel(data.range.last)}`
    : String(data.year);
  const signature = def.signature && format === "story" && data.persona;

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden text-left [container-type:size]",
        className
      )}
      ref={ref}
      style={
        {
          "--accent": swatch.accent,
          "--bg": swatch.bg,
          "--muted": swatch.muted,
          "--rule": swatch.rule,
          background: swatch.bg,
          color: swatch.fg,
          padding: wide ? "6cqmin 7cqmin" : "6.4cqmin 6.4cqmin 5.6cqmin",
          ...style,
        } as React.CSSProperties
      }
    >
      {/* header */}
      <div className="flex items-center gap-[1.6cqmin] border-(--rule) border-b-[0.25cqmin] pb-[2.2cqmin] font-sans font-semibold text-[2cqmin] uppercase tracking-[0.2em]">
        <SparkFlower
          className="w-[3.2cqmin]"
          color={swatch.byte === PALETTE.paper ? swatch.fg : PALETTE.clay}
          spin={false}
        />
        Claude Code Wrapped
        <span className="ml-auto font-mono font-normal text-(--muted) tracking-[0.08em]">
          {data.year}
        </span>
      </div>

      {/* body */}
      <div
        className={cn(
          "flex min-h-0 flex-1 py-[4.6cqmin]",
          sideBySide ? "flex-row items-center gap-[8cqmin]" : "flex-col"
        )}
      >
        <div
          className={cn(
            "flex flex-col",
            sideBySide ? "min-w-0 flex-[1.1]" : "",
            details ? "" : "flex-1"
          )}
        >
          {hero}
        </div>
        {details ? (
          <>
            {sideBySide ? null : <div className="min-h-[3cqmin] flex-1" />}
            <div
              className={cn(
                "flex flex-col",
                sideBySide ? "min-w-0 flex-1" : ""
              )}
            >
              {details}
            </div>
          </>
        ) : null}
      </div>

      {signature ? (
        <div className="mb-[3.4cqmin]">
          <Eyebrow>Personality</Eyebrow>
          <div
            className="mt-[1cqmin] font-serif text-(--accent) leading-none tracking-[-0.03em]"
            style={{ fontSize: ctx.s(6.6) }}
          >
            {data.persona?.title}
          </div>
        </div>
      ) : null}

      {/* footer */}
      <div className="flex items-center gap-[1.6cqmin] whitespace-nowrap border-(--rule) border-t-[0.25cqmin] pt-[2.2cqmin] font-mono text-(--muted) text-[1.8cqmin] uppercase tracking-[0.12em]">
        {range}
        <Byte
          body={swatch.byte}
          className="ml-auto w-[3.4cqmin]"
          mood="happy"
        />
        {HOST}
      </div>

      {grain ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: `url(${grain})`,
            backgroundSize: "16cqmin 16cqmin",
          }}
        />
      ) : null}
    </div>
  );
}
