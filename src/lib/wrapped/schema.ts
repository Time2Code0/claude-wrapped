import { z } from "zod";

const count = z.number().nonnegative().catch(0);
const named = z.object({ count, name: z.string().min(1).max(80) });

export const wrappedSchema = z.object({
  busiestDay: z
    .object({ date: z.string(), hours: count, prompts: count })
    .nullable()
    .catch(null),
  catchphrase: z
    .object({ count, phrase: z.string().max(80) })
    .nullable()
    .catch(null),
  cost: z
    .object({
      activeMonths: count,
      apiUsd: count,
      planName: z.string().max(40).catch(""),
      planUsdMonth: count,
    })
    .nullable()
    .catch(null),
  daily: z.array(count).max(366).catch([]),
  firstPrompt: z
    .object({
      at: z.string().catch(""),
      project: z.string().max(80).catch(""),
      text: z.string().min(1).max(320),
    })
    .nullable()
    .catch(null),
  generatedAt: z.string().catch(""),
  hours: z.array(count).length(24).nullable().catch(null),
  limits: z
    .object({
      hits: count,
      months: z.array(count).length(12).nullable().catch(null),
      waitHours: count,
      weekly: count,
    })
    .nullable()
    .catch(null),
  longestSitting: z
    .object({ hours: count, prompts: count, start: z.string() })
    .nullable()
    .catch(null),
  manners: z
    .object({ interrupts: count, please: count, thanks: count })
    .nullable()
    .catch(null),
  models: z.array(named).max(10).catch([]),
  months: z.array(count).length(12).nullable().catch(null),
  parallel: z
    .object({ at: z.string().catch(""), peak: count })
    .nullable()
    .catch(null),
  persona: z
    .object({
      key: z.string().catch(""),
      line: z.string().max(200),
      title: z.string().max(60),
    })
    .nullable()
    .catch(null),
  prevYear: z
    .object({
      hoursTogether: count,
      prompts: count,
      tokens: count,
      year: z.number(),
    })
    .nullable()
    .catch(null),
  projects: z
    .array(
      z.object({
        hours: count,
        name: z.string().min(1).max(80),
        sessions: count,
      })
    )
    .max(12)
    .catch([]),
  range: z
    .object({ first: z.string(), last: z.string() })
    .nullable()
    .catch(null),
  skills: z.array(named).max(12).catch([]),
  source: z.string().catch("claude-code"),
  streak: z
    .object({ days: count, end: z.string().nullable().catch(null) })
    .nullable()
    .catch(null),
  tokens: z
    .object({
      cacheRead: count,
      cacheWrite: count,
      input: count,
      output: count,
    })
    .nullable()
    .catch(null),
  tools: z.array(named).max(12).catch([]),
  totals: z.object({
    activeDays: count,
    avgPromptChars: count,
    claudeHours: count,
    filesTouched: count,
    hoursTogether: count,
    linesAdded: count,
    linesRemoved: count,
    projects: count,
    prompts: count,
    replies: count,
    sessions: count,
    skillRuns: count,
    skillsUsed: count,
    subagents: count,
    toolCalls: count,
  }),
  v: z.literal(1),
  weekdays: z.array(count).length(7).nullable().catch(null),
  words: z
    .array(z.object({ count, word: z.string().max(40) }))
    .max(10)
    .catch([]),
  year: z.number().int().min(2023).max(2100),
});

export type Wrapped = z.infer<typeof wrappedSchema>;

export type ParseResult =
  | { ok: true; data: Wrapped }
  | { ok: false; error: string };

/** Accepts the raw agent output: tolerates code fences and trailing text around the JSON. */
export function parseWrapped(input: string | unknown): ParseResult {
  let value: unknown = input;
  if (typeof input === "string") {
    const start = input.indexOf("{");
    const end = input.lastIndexOf("}");
    if (start === -1 || end <= start) {
      return {
        error:
          "That doesn't look like JSON. Paste the whole block the agent gave you.",
        ok: false,
      };
    }
    try {
      value = JSON.parse(input.slice(start, end + 1));
    } catch {
      return {
        error: "The JSON is incomplete or broken. Copy the full block again.",
        ok: false,
      };
    }
  }
  const result = wrappedSchema.safeParse(value);
  if (!result.success) {
    const [issue] = result.error.issues;
    return {
      error: `Unexpected data at "${issue?.path.join(".") || "root"}": ${issue?.message ?? "invalid"}.`,
      ok: false,
    };
  }
  return { data: result.data, ok: true };
}
