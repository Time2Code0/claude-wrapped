import type { Metadata } from "next";

import { StoryPlayer } from "@/components/story/story-player";
import { DEMO_WRAPPED } from "@/lib/wrapped/demo";

export const metadata: Metadata = {
  alternates: { canonical: "/demo" },
  description: "A demo Claude Wrapped story with made-up numbers.",
  title: "Demo story",
};

export default function DemoPage() {
  return <StoryPlayer data={DEMO_WRAPPED} mode="demo" />;
}
