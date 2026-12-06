import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { cacheLife } from "next/cache";

import { config } from "@/config/site";

/**
 * The prompt a user copies into Claude Code. The extractor script is embedded
 * in it, so there is nothing to install: the agent saves the script to a temp
 * file, runs it, and hands back a share link plus the raw JSON.
 */
export async function getAgentPrompt() {
  "use cache";
  cacheLife("max");

  const script = await readFile(
    path.join(process.cwd(), "src/lib/prompt/wrapped.py"),
    "utf8"
  );
  const site = config.url;
  const { year } = config;

  return `# Make my Claude Wrapped ${year}

Please make my Claude Wrapped: a Spotify-Wrapped-style review of my year with Claude Code. A Python script below reads my local Claude Code logs in \`~/.claude/projects\` and turns them into a small JSON summary. It only reads local files and makes no network calls. Nothing is uploaded: the stats travel inside a link after the \`#\`, which browsers never send to a server.

## Steps

1. Ask me three quick questions in a single message, then wait for my answer:
   - What do I pay for Claude per month? Pro ($20), Max 5x ($100), Max 20x ($200), or API pay-as-you-go (use 0, which hides the value card).
   - Should my project names appear in the story, or be hidden as "Project 1", "Project 2", …?
   - Should my first prompt of the year appear, word for word, on its own card? (Secrets, emails and my home folder are masked either way.)
2. Save the script from the "Script" section to a temporary file, for example \`/tmp/claude-wrapped.py\`, exactly as written. It needs Python 3.8 or newer and nothing else.
3. Run it:
   \`\`\`bash
   python3 /tmp/claude-wrapped.py --year ${year} --plan-usd <MONTHLY_USD> --plan-name "<PLAN NAME>" --site ${site}
   \`\`\`
   Add \`--hide-projects\` if I want project names hidden, and \`--hide-first-prompt\` if I want my first prompt left out.
4. The script prints one line of JSON, then a line that starts with \`SHARE_LINK\`. Reply with:
   - A three-line teaser: hours together, longest streak in days, and my persona title.
   - The link as a markdown link, copied exactly and in full: \`[Open my Claude Wrapped](<the link>)\`.
   - The JSON inside a \`\`\`json code block, unchanged, so I can paste it under "Make your own" on ${site} if the link doesn't open.
5. Delete the temporary script afterwards.

Rules: don't edit, reformat or invent any numbers. If the script reports that no prompts were found for ${year}, tell me and offer to run it for ${year - 1}. If \`python3\` is missing, tell me how to install it for my OS.

## Script

\`\`\`python
${script.trimEnd()}
\`\`\`
`;
}
