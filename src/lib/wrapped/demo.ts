import type { Wrapped } from "./schema";

/** A deterministic pseudo random number in [0, 1) for a seed. */
function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43_758.5453;
  return x - Math.floor(x);
}

function demoDaily() {
  const days: number[] = [];
  for (let i = 0; i < 365; i++) {
    const ramp = Math.min(1, 0.25 + i / 220);
    const weekend = (i + 3) % 7 >= 5;
    const off = rand(i) < (weekend ? 0.45 : 0.12) || i < 5 || i > 337;
    days.push(
      off ? 0 : Math.round((0.4 + rand(i + 900) * 4.6 * ramp) * 10) / 10
    );
  }
  return days;
}

const daily = demoDaily();
const months = Array.from({ length: 12 }, (_, m) => {
  const start = new Date(Date.UTC(2026, m, 1)).getTime();
  const end = new Date(Date.UTC(2026, m + 1, 1)).getTime();
  const from = Math.round((start - Date.UTC(2026, 0, 1)) / 864e5);
  const to = Math.round((end - Date.UTC(2026, 0, 1)) / 864e5);
  return Math.round(daily.slice(from, to).reduce((a, b) => a + b, 0) * 10) / 10;
});
const total = Math.round(daily.reduce((a, b) => a + b, 0) * 10) / 10;

/** Fictional numbers for the demo story. None of this is anyone's real usage. */
export const DEMO_WRAPPED: Wrapped = {
  busiestDay: { date: "2026-09-17", hours: 11.4, prompts: 162 },
  catchphrase: { count: 48, phrase: "ship it and see" },
  cost: {
    activeMonths: 11,
    apiUsd: 18_420.55,
    planName: "Max 20x",
    planUsdMonth: 200,
  },
  daily,
  firstPrompt: {
    at: "2026-01-06T09:14",
    project: "pixel-garden",
    text: "happy new year claude! lets build a tiny garden that grows one pixel flower for every commit i push",
  },
  generatedAt: "2026-12-03",
  hours: [
    3.1, 1.4, 0.6, 0.2, 0.1, 0.4, 2.8, 9.4, 28.6, 52.1, 61.4, 58.2, 31.5, 48.9,
    63.7, 66.2, 57.4, 41.8, 22.6, 19.7, 31.2, 36.4, 24.8, 9.6,
  ],
  limits: {
    hits: 23,
    months: [0, 0, 1, 0, 2, 1, 3, 2, 6, 5, 3, 0],
    waitHours: 41.5,
    weekly: 2,
  },
  longestSitting: { hours: 7.8, prompts: 94, start: "2026-09-17T09:12" },
  manners: { interrupts: 412, please: 1873, thanks: 964 },
  models: [
    { count: 41_220, name: "Opus 5.5" },
    { count: 18_904, name: "Fable 5.2" },
    { count: 6310, name: "Sonnet 5.5" },
    { count: 2148, name: "Haiku 5.5" },
  ],
  months,
  parallel: { at: "2026-10-08T15:40", peak: 9 },
  persona: {
    key: "conductor",
    line: "Why talk to one Claude when you can run a whole band?",
    title: "The Orchestrator",
  },
  prevYear: {
    hoursTogether: 212.4,
    prompts: 4120,
    tokens: 610_000_000,
    year: 2025,
  },
  projects: [
    { hours: 312.6, name: "pixel-garden", sessions: 418 },
    { hours: 188.1, name: "api-gateway", sessions: 260 },
    { hours: 97.4, name: "dotfiles", sessions: 141 },
    { hours: 61.9, name: "recipe-bot", sessions: 88 },
    { hours: 28.3, name: "blog", sessions: 47 },
    { hours: 12.2, name: "advent-2026", sessions: 25 },
  ],
  range: { first: "2026-01-06", last: "2026-12-03" },
  skills: [
    { count: 214, name: "code-review" },
    { count: 167, name: "tdd" },
    { count: 92, name: "frontend-design" },
    { count: 71, name: "pr" },
    { count: 38, name: "security-review" },
    { count: 12, name: "init" },
  ],
  source: "claude-code",
  streak: { days: 47, end: "2026-10-21" },
  tokens: {
    cacheRead: 3_904_000_000,
    cacheWrite: 211_500_000,
    input: 4_800_000,
    output: 38_600_000,
  },
  tools: [
    { count: 48_210, name: "Bash" },
    { count: 31_904, name: "Read" },
    { count: 27_411, name: "Edit" },
    { count: 9302, name: "Grep" },
    { count: 6118, name: "Write" },
    { count: 3870, name: "Agent" },
  ],
  totals: {
    activeDays: daily.filter((d) => d > 0).length,
    avgPromptChars: 212,
    claudeHours: Math.round(total * 2.3 * 10) / 10,
    filesTouched: 6482,
    hoursTogether: total,
    linesAdded: 412_880,
    linesRemoved: 158_302,
    projects: 23,
    prompts: 14_862,
    replies: 68_582,
    sessions: 1137,
    skillRuns: 641,
    skillsUsed: 19,
    subagents: 3870,
    toolCalls: 131_420,
  },
  v: 1,
  weekdays: [148.2, 161.7, 155.3, 170.9, 132.4, 61.8, 44.6],
  words: [
    { count: 61, word: "lgtm" },
    { count: 33, word: "yolo" },
    { count: 19, word: "smol" },
  ],
  year: 2026,
};
