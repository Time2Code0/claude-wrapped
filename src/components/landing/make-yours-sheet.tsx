"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { cn } from "cn";

import { CopyButton } from "@/components/copy-button";
import { Byte } from "@/components/pixel/sprite";
import { audio } from "@/lib/audio/engine";

interface Finish {
  bumps: number;
  /** "won": the year is done; "over": the endless walk ran out of lives. */
  outcome: "won" | "over";
  score: number;
  sparks: number;
  stomps: number;
}

interface MakeYoursSheetProps {
  finish: Finish | null;
  onClose: () => void;
  /** Pick the walk back up where it ended or paused. Offered after the year or while paused. */
  onContinue: () => void;
  onWalk: () => void;
  open: boolean;
  /** The endless walk is paused behind the sheet. */
  paused: boolean;
  prompt: string;
  year: number;
}

export function MakeYoursSheet({
  open,
  finish,
  paused,
  prompt,
  year,
  onClose,
  onContinue,
  onWalk,
}: MakeYoursSheetProps) {
  const copyRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!open) {
      setExpanded(false);
      return;
    }
    // remember what opened the sheet, so closing it hands focus back there
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const id = setTimeout(
      () =>
        copyRef.current
          ?.querySelector("button")
          ?.focus({ preventScroll: true }),
      60
    );
    return () => {
      clearTimeout(id);
      const sheet = sheetRef.current;
      const focusLost =
        document.activeElement === document.body ||
        sheet?.contains(document.activeElement) === true;
      if (focusLost && opener?.isConnected && !opener.closest("[inert]")) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const won = finish?.outcome === "won";
  const over = finish?.outcome === "over";
  let kicker = "Straight to the good part";
  if (won) {
    kicker = `December 31, ${year}`;
  } else if (over) {
    kicker = "Game over";
  } else if (paused) {
    kicker = "Paused";
  }
  const preview = prompt.split("\n").slice(0, 9).join("\n");
  const shown = expanded ? prompt : preview;

  return (
    <section
      aria-hidden={!open}
      aria-label="Make your own Claude Wrapped"
      aria-modal="true"
      className={cn(
        "absolute inset-0 z-30 flex select-text items-start justify-center overflow-y-auto overscroll-contain bg-night/55 px-[clamp(14px,3.4vw,44px)] pt-[max(56px,7svh)] pb-7 backdrop-blur-[2px] transition-[opacity,visibility]",
        open
          ? "visible opacity-100 duration-300 ease-out"
          : "invisible opacity-0 duration-150 ease-out"
      )}
      inert={!open}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      ref={sheetRef}
      role="dialog"
    >
      <div
        className={cn(
          "relative w-full max-w-[660px] -rotate-[0.4deg] rounded-[4px] border border-ink/20 bg-paper p-[clamp(20px,3.6vw,40px)] text-ink shadow-[0_30px_50px_-30px_rgba(0,0,0,.6)] transition-[translate] ease-out-expo [--focus-ring:var(--color-ink)]",
          open
            ? "duration-[420ms]"
            : "translate-y-3 duration-150 motion-reduce:translate-y-0"
        )}
      >
        <button
          aria-label="Close"
          className="absolute top-3 right-3 grid size-9 cursor-pointer place-items-center rounded-full text-ink/50 transition-colors hover:bg-ink/5 hover:text-ink"
          onClick={onClose}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <span className="inline-flex items-center gap-2 font-mono font-semibold text-[10.5px] text-clay-ink uppercase tracking-[0.16em]">
          <Byte className="h-4 w-[21px]" />
          {kicker}
        </span>
        <h2 className="mt-2 text-balance font-serif text-[clamp(2.1rem,6.4vmin,3.8rem)] leading-none tracking-[-0.03em]">
          {won ? (
            <>
              That was everyone&rsquo;s {year}.{" "}
              <em className="text-clay-ink">Now make yours.</em>
            </>
          ) : (
            <>
              Make your own <em className="text-clay-ink">Claude Wrapped.</em>
            </>
          )}
        </h2>
        {finish ? (
          <p className="mt-3 text-[clamp(1rem,2.4vmin,1.1rem)] text-ink/75 leading-[1.45]">
            You collected{" "}
            <b className="font-medium font-mono text-ink tracking-tight">
              {finish.sparks}
            </b>{" "}
            sparks and squashed{" "}
            <b className="font-medium font-mono text-ink tracking-tight">
              {finish.stomps}
            </b>{" "}
            bugs for{" "}
            <b className="font-medium font-mono text-ink tracking-tight">
              {finish.score}
            </b>{" "}
            points.
            {finish.bumps === 0 ? " Not a single stumble." : ""}
          </p>
        ) : (
          <p className="mt-3 text-[clamp(1rem,2.4vmin,1.1rem)] text-ink/75 leading-[1.45]">
            Your hours together, streaks, top projects and Claude personality,
            built from the Claude Code logs already on your machine.
          </p>
        )}

        <ol className="mt-7 grid gap-6">
          <li>
            <Step n={1} title="Copy this prompt" />
            <div
              className="mt-3 overflow-hidden rounded-xl bg-char text-paper [--focus-ring:var(--color-clay)]"
              ref={copyRef}
            >
              <div className="flex items-start gap-2">
                <pre
                  className={cn(
                    "min-w-0 flex-1 overflow-x-hidden whitespace-pre-wrap break-words py-3.5 pr-1 pl-4 font-mono text-[12px] text-paper/85 leading-[1.55]",
                    expanded
                      ? "max-h-[46vh] overflow-y-auto"
                      : "max-h-[9.6em] [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
                  )}
                >
                  {shown}
                </pre>
                <CopyButton
                  className="m-1.5 min-h-10 min-w-[84px] shrink-0 rounded-lg bg-paper/10 px-3 font-semibold text-[13px] text-paper hover:bg-paper/17 data-[state=done]:bg-clay data-[state=done]:text-ink"
                  label="Copy"
                  text={prompt}
                />
              </div>
              <button
                aria-expanded={expanded}
                className="w-full cursor-pointer border-paper/10 border-t px-4 py-2 text-left font-mono text-[11px] text-paper/60 uppercase tracking-[0.08em] transition-colors hover:text-paper"
                onClick={() => setExpanded((e) => !e)}
                type="button"
              >
                {expanded
                  ? "Hide the full prompt"
                  : "Read the full prompt first"}
              </button>
            </div>
          </li>
          <li>
            <Step n={2} title="Paste it into Claude Code" />
            <p className="mt-1.5 text-[15px] text-ink/70 leading-normal">
              It asks you two quick questions, runs a small Python script on
              your logs and replies with your link. Nothing to install, nothing
              uploaded.
            </p>
          </li>
          <li>
            <Step n={3} title="Open your story" />
            <p className="mt-1.5 text-[15px] text-ink/70 leading-normal">
              Click the link it replies with, or paste the link or the JSON
              here. Your stats ride after the{" "}
              <code className="rounded bg-ink/7 px-1 font-mono text-[0.9em]">
                #
              </code>
              , which never reaches a server.
            </p>
            <OpenStoryForm open={open} />
          </li>
        </ol>

        <div className="mt-8 flex flex-wrap gap-2.5">
          {won || paused ? (
            <button
              className="btn-paper btn-ink"
              onClick={onContinue}
              type="button"
            >
              Keep playing <span aria-hidden="true">→</span>
            </button>
          ) : null}
          <button className="btn-paper" onClick={onWalk} type="button">
            {finish || paused ? "Walk it again" : "Take the walk"}
          </button>
          <Link className="btn-paper" href="/demo">
            See the demo story
          </Link>
          <CopyButton
            className="btn-paper"
            copiedLabel="Link copied"
            label="Share the site"
            text={() => window.location.origin}
          />
        </div>
      </div>
    </section>
  );
}

/** Takes the agent's link or JSON and opens the story on /w. */
function OpenStoryForm({ open }: { open: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setError(null);
    }
  }, [open]);

  // Next keeps this page alive (hidden) while the story is open; coming back
  // must not find the form still waiting on a navigation that already happened.
  useLayoutEffect(() => () => setBusy(false), []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    if (!value.trim()) {
      setError("Paste the link or the JSON your agent replied with.");
      return;
    }
    setBusy(true);
    // the schema and its validator load only when someone pastes a story
    const { resolveWrappedInput } = await import("@/lib/wrapped/input");
    const result = await resolveWrappedInput(value);
    if (result.ok) {
      audio.sfx("reveal");
      router.push(`/w#${result.fragment}`);
      return;
    }
    setError(result.error);
    setBusy(false);
  };

  return (
    <form className="mt-3" onSubmit={submit}>
      <label className="sr-only" htmlFor="wrapped-input">
        Your Claude Wrapped link or JSON
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          aria-describedby={error ? "wrapped-error" : undefined}
          aria-invalid={error ? true : undefined}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="min-h-11 min-w-0 flex-[1_1_16rem] rounded-xl bg-char px-4 font-mono text-base text-paper outline-none placeholder:text-paper/55 focus-visible:ring-2 focus-visible:ring-clay sm:text-[12.5px]"
          id="wrapped-input"
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="Paste your link or JSON"
          spellCheck={false}
          type="text"
          value={value}
        />
        <button
          aria-busy={busy}
          className="btn-paper btn-ink flex-[0_0_auto] aria-busy:cursor-progress"
          type="submit"
        >
          View my story <span aria-hidden="true">→</span>
        </button>
      </div>
      {error ? (
        <p
          className="mt-2 text-[14px] text-clay-ink"
          id="wrapped-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}

function Step({ n, title }: { n: number; title: string }) {
  return (
    <h3 className="flex items-baseline gap-3 font-serif text-[clamp(1.3rem,3.2vmin,1.65rem)] leading-tight tracking-[-0.015em]">
      <span className="font-mono font-semibold text-[12px] text-clay-ink tracking-[0.1em]">
        0{n}
      </span>
      {title}
    </h3>
  );
}
