import type { Wrapped } from "./schema";

import { compact, hours, int, times, usd } from "./format";
import { planValue, projectName, sumTokens } from "./stats";

export interface Masks {
  /** hide $ amounts */
  money: boolean;
  /** hide project names */
  projects: boolean;
}

/** A short share text: a few headline stats, then where to make your own. */
export function buildCaption(data: Wrapped, masks: Masks, url: string) {
  const t = data.totals;

  const stats: string[] = [];
  if (t.hoursTogether > 0) {
    stats.push(`${hours(t.hoursTogether)} hours with Claude`);
  }
  if (t.prompts > 0) {
    stats.push(`${int(t.prompts)} prompts`);
  }
  if (data.streak?.days) {
    stats.push(`a ${data.streak.days}-day streak`);
  }

  const extras: string[] = [];
  const [top] = data.projects;
  if (top && !masks.projects) {
    extras.push(`Top project: ${projectName(top.name)}`);
  }
  const value = planValue(data);
  if (value) {
    if (!masks.money) {
      extras.push(`${usd(value.worth)} of tokens at API prices`);
    } else if (value.ratio >= 1) {
      extras.push(`${times(value.ratio)}× my plan's worth in tokens`);
    }
  } else if (sumTokens(data) > 0) {
    extras.push(`${compact(sumTokens(data))} tokens`);
  }

  return [
    `My Claude Code Wrapped ${data.year} ✻`,
    [
      data.persona ? `${data.persona.title}.` : "",
      stats.length ? `${joinList(stats)}.` : "",
    ]
      .filter(Boolean)
      .join(" "),
    extras.length ? `${extras.join(" · ")}.` : "",
    `Make yours: ${url}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function joinList(items: string[]) {
  if (items.length < 3) {
    return items.join(" and ");
  }
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
