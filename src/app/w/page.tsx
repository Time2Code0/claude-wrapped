import type { Metadata } from "next";

import { ViewWrapped } from "@/components/story/view-wrapped";

export const metadata: Metadata = {
  description:
    "A Claude Wrapped story. The numbers live in the link and never reach a server.",
  robots: { follow: false, index: false },
  title: "Your Claude Wrapped",
};

export default function WrappedPage() {
  return <ViewWrapped />;
}
