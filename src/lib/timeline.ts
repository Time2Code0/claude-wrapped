export const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface TimelineBeat {
  headline: string;
  more?: string;
}

/**
 * One beat per month of 2026 with Claude, shown as the walk passes each month.
 * Keep these short. Verify against anthropic.com/news before changing.
 */
export const TIMELINE_2026: readonly TimelineBeat[] = [
  {
    headline: "Claude Cowork arrives as a research preview",
    more: "Work tools become interactive connectors",
  },
  {
    headline: "Opus 4.6 ships, and agent teams land in Claude Code",
    more: "Sonnet 4.6 · Claude Code Security preview",
  },
  {
    headline: "Claude Code gets auto mode",
    more: "Code Review · Claude can drive your computer",
  },
  {
    headline: "Opus 4.7 ships alongside /ultrareview",
    more: "Routines · a redesigned desktop app",
  },
  {
    headline: "Opus 4.8 brings dynamic workflows",
    more: "Agent view puts every session on one screen",
  },
  {
    headline: "Fable 5 and Sonnet 5 are here",
    more: "Claude Code can publish artifacts",
  },
  { headline: "Opus 5 ships", more: "Cowork reaches web and mobile" },
  {
    headline: "Auto mode becomes the default in Claude Code",
    more: "Sessions on your own compute · Claude in Chrome GA",
  },
  {
    headline: "Fable 5.1, Opus 5.5 and Sonnet 5.5",
    more: "Three new models in four weeks",
  },
  {
    headline: "Haiku 5.5 ships",
    more: "Mods for Claude Code · Code Review goes GA",
  },
  {
    headline: "Fable 5.2 ships",
    more: "Claude Ship and /ship arrive in Claude Code",
  },
  {
    headline: "Claude lands on your wrist with Apple Watch",
    more: "And then you make your Wrapped.",
  },
];
