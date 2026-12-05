const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const TRAILING_ZERO = /\.0$/;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;
const ISO_TIME = /T(\d{2}):(\d{2})/;

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function int(n: number) {
  return Math.round(n).toLocaleString("en-US");
}

export function compact(n: number) {
  const abs = Math.abs(n);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const value = n / size;
      return `${value >= 100 ? Math.round(value) : value.toFixed(1).replace(TRAILING_ZERO, "")}${suffix}`;
    }
  }
  return int(n);
}

export function hours(n: number) {
  return n >= 100 ? int(n) : n.toFixed(1).replace(TRAILING_ZERO, "");
}

export function usd(n: number) {
  return n < 100 ? `$${n.toFixed(2)}` : `$${int(n)}`;
}

export function times(n: number) {
  if (n >= 100) {
    return int(n);
  }
  return n < 10
    ? n.toFixed(1).replace(TRAILING_ZERO, "")
    : String(Math.round(n));
}

export function plural(n: number, word: string, many = `${word}s`) {
  return `${int(n)} ${n === 1 ? word : many}`;
}

export function hourLabel(h: number) {
  return `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
}

/** "2026-09-17" → { y, m, d } without time zone surprises. */
export function parseDay(iso: string | null | undefined) {
  const match = ISO_DAY.exec(iso ?? "");
  if (!match) {
    return null;
  }
  return { d: Number(match[3]), m: Number(match[2]) - 1, y: Number(match[1]) };
}

export function dayLabel(iso: string | null | undefined) {
  const p = parseDay(iso);
  return p ? `${MONTH_SHORT[p.m]} ${p.d}` : "";
}

export function monthShort(m: number) {
  return MONTH_SHORT[m] ?? "";
}

export function timeLabel(iso: string | null | undefined) {
  const minutes = minuteOfDay(iso);
  return minutes === null ? "" : clockLabel(minutes);
}

/** "2026-09-17T09:12" → 552, the minutes since midnight. */
export function minuteOfDay(iso: string | null | undefined) {
  const match = ISO_TIME.exec(iso ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** 552 → "9:12am". Wraps past midnight. */
export function clockLabel(minutes: number) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** Day index (0 = Jan 1) → ISO date. */
export function dayOfYear(year: number, index: number) {
  const date = new Date(Date.UTC(year, 0, 1 + index));
  return date.toISOString().slice(0, 10);
}

export function peakName(h: number): [string, string] {
  if (h < 5) {
    return [
      "Night Shift",
      "While the world slept, you and Claude kept shipping.",
    ];
  }
  if (h < 9) {
    return [
      "Dawn Patrol",
      "First light, first prompt. The early bird gets the diff.",
    ];
  }
  if (h < 12) {
    return ["Morning Momentum", "Fresh coffee, fresh context window."];
  }
  if (h < 14) {
    return ["Lunch Break Hacker", "Who needs lunch when there's a bug to fix?"];
  }
  if (h < 18) {
    return ["Afternoon Engine", "Long after lunch, still in the zone."];
  }
  if (h < 21) {
    return ["Golden Hour", "The day winds down. You wind up."];
  }
  return ["Late Show", "Prime time is when the terminal glows."];
}
