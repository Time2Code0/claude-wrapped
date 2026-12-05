import { Landing } from "@/components/landing/landing";
import { config } from "@/config/site";
import { getAgentPrompt } from "@/lib/prompt/agent-prompt";

export default async function Home() {
  const prompt = await getAgentPrompt();
  return <Landing prompt={prompt} year={config.year} />;
}
