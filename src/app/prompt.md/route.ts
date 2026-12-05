import { getAgentPrompt } from "@/lib/prompt/agent-prompt";

/** The agent prompt as plain markdown, for agents that prefer to fetch it. */
export async function GET() {
  const prompt = await getAgentPrompt();
  return new Response(prompt, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
