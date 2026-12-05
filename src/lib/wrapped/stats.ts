import type { Wrapped } from "./schema";

import { dayOfYear, parseDay } from "./format";

/** Every token that went back and forth, cache included. */
export function sumTokens(data: Wrapped) {
  const tk = data.tokens;
  return tk ? tk.input + tk.output + tk.cacheRead + tk.cacheWrite : 0;
}

/** The busiest hour of the day, or null without hourly data. */
export function peakHour(data: Wrapped) {
  const list = data.hours;
  if (!list?.some((v) => v > 0)) {
    return null;
  }
  return list.indexOf(Math.max(...list));
}

/** "~" is the home folder, not a project anyone named. */
export function projectName(name: string) {
  return name === "~" ? "Home folder" : name;
}

/** Start and end of the longest streak, and whether it was still running when the data was read. */
export function streakSpan(data: Wrapped) {
  const { streak, year } = data;
  if (!(streak?.end && streak.days > 0)) {
    return null;
  }
  const end = parseDay(streak.end);
  if (!end) {
    return null;
  }
  const endIndex = Math.round(
    (Date.UTC(end.y, end.m, end.d) - Date.UTC(year, 0, 1)) / 864e5
  );
  const alive =
    Boolean(data.generatedAt) &&
    Math.round(
      (Date.parse(data.generatedAt) - Date.UTC(end.y, end.m, end.d)) / 864e5
    ) <= 1;
  return {
    alive,
    end: streak.end,
    start: dayOfYear(year, endIndex - streak.days + 1),
  };
}

/** What the tokens would have cost at API prices, against what the plan cost. */
export function planValue(data: Wrapped) {
  const { cost } = data;
  if (!cost || cost.apiUsd <= 0) {
    return null;
  }
  const paid = cost.planUsdMonth * Math.max(1, cost.activeMonths);
  return {
    months: cost.activeMonths,
    paid,
    planName: cost.planName,
    planUsdMonth: cost.planUsdMonth,
    ratio: paid > 0 ? cost.apiUsd / paid : 0,
    worth: cost.apiUsd,
  };
}
