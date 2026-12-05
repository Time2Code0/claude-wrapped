"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Byte } from "@/components/pixel/sprite";
import { decodeWrapped } from "@/lib/wrapped/codec";
import { parseWrapped, type Wrapped } from "@/lib/wrapped/schema";

import { StoryPlayer } from "./story-player";

type Status =
  | { kind: "loading" }
  | { kind: "ready"; data: Wrapped; fragment: string }
  | { kind: "broken"; error: string };

/** Shows a wrapped from the URL fragment. Without one there is nothing to show, so it heads home. */
export function ViewWrapped() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  useEffect(() => {
    const load = async () => {
      const hash = window.location.hash.slice(1);
      if (!hash) {
        router.replace("/");
        return;
      }
      try {
        const parsed = parseWrapped(await decodeWrapped(hash));
        setStatus(
          parsed.ok
            ? { data: parsed.data, fragment: hash, kind: "ready" }
            : { error: parsed.error, kind: "broken" }
        );
      } catch {
        setStatus({
          error:
            "It looks cut off. Copy the whole link again, or use the JSON instead.",
          kind: "broken",
        });
      }
    };
    load();
    window.addEventListener("hashchange", load);
    return () => window.removeEventListener("hashchange", load);
  }, [router]);

  if (status.kind === "loading") {
    return (
      <div className="grid min-h-svh place-items-center bg-paper-2">
        <Byte className="w-16 animate-[bob_0.8s_ease-in-out_infinite]" />
      </div>
    );
  }
  if (status.kind === "ready") {
    // a new link in the address bar starts its own story from the first card
    return <StoryPlayer data={status.data} key={status.fragment} />;
  }
  return <BrokenLink error={status.error} />;
}

function BrokenLink({ error }: { error: string }) {
  return (
    <main className="flex min-h-svh items-start justify-center bg-night px-4 pt-[max(40px,8svh)] pb-10">
      <div className="w-full max-w-[560px] -rotate-[0.3deg] rounded-[4px] border border-ink/20 bg-paper p-[clamp(20px,4vw,40px)] text-ink shadow-[0_30px_50px_-30px_rgba(0,0,0,.6)] [--focus-ring:var(--color-ink)]">
        <span className="inline-flex items-center gap-2 font-mono font-semibold text-[10.5px] text-clay-ink uppercase tracking-[0.16em]">
          <Byte className="h-4 w-[21px]" />
          Almost there
        </span>
        <h1 className="mt-2 font-serif text-[clamp(2rem,6vmin,3.4rem)] leading-none tracking-[-0.03em]">
          This link <em className="text-clay-ink">didn&rsquo;t open.</em>
        </h1>
        <p className="mt-3 text-[15px] text-ink/70 leading-normal" role="alert">
          {error}
        </p>
        <p className="mt-2 text-[15px] text-ink/70 leading-normal">
          On the homepage, open &ldquo;Make your own&rdquo; and paste the link
          or the JSON your agent replied with.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <Link className="btn-paper btn-ink" href="/">
            Back to the homepage
          </Link>
          <Link className="btn-paper" href="/demo">
            See the demo
          </Link>
        </div>
      </div>
    </main>
  );
}
