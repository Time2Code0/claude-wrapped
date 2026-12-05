import { decodeWrapped, encodeWrapped } from "./codec";
import { parseWrapped } from "./schema";

type ResolveResult =
  | { ok: true; fragment: string }
  | { ok: false; error: string };

/**
 * Turns whatever the agent handed back, a share link, its fragment or the raw
 * JSON block, into a checked fragment for `/w#…`.
 */
export async function resolveWrappedInput(
  input: string
): Promise<ResolveResult> {
  const text = input.trim();

  if (text.includes("{")) {
    const parsed = parseWrapped(text);
    if (!parsed.ok) {
      return parsed;
    }
    return { fragment: await encodeWrapped(parsed.data), ok: true };
  }

  const hash = text.indexOf("#");
  const fragment = hash === -1 ? text : text.slice(hash + 1);
  try {
    const parsed = parseWrapped(await decodeWrapped(fragment));
    return parsed.ok ? { fragment, ok: true } : parsed;
  } catch {
    return {
      error:
        "That link looks cut off. Copy the whole link again, or paste the JSON instead.",
      ok: false,
    };
  }
}
