"use client";

import type { Wrapped } from "@/lib/wrapped/schema";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { cn } from "cn";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "motion/react";

import { CopyButton } from "@/components/copy-button";
import { WalkingByte } from "@/components/pixel/sprite";
import { SoundToggle } from "@/components/sound-toggle";
import { audio } from "@/lib/audio/engine";
import { encodeWrapped } from "@/lib/wrapped/codec";

import { buildCards, type Theme } from "./cards";

const THEMES: Record<Theme, React.CSSProperties> = {
  clay: {
    "--bg": "#D97757",
    "--focus-ring": "var(--color-ink)",
    "--muted": "rgba(31,30,28,.88)",
    "--rule": "rgba(31,30,28,.22)",
    color: "#1F1E1C",
  } as React.CSSProperties,
  coal: {
    "--bg": "#141413",
    "--focus-ring": "var(--color-clay)",
    "--muted": "rgba(245,241,234,.6)",
    "--rule": "rgba(245,241,234,.16)",
    color: "#F5F1EA",
  } as React.CSSProperties,
  ink: {
    "--bg": "#262624",
    "--focus-ring": "var(--color-clay)",
    "--muted": "rgba(245,241,234,.6)",
    "--rule": "rgba(245,241,234,.16)",
    color: "#F5F1EA",
  } as React.CSSProperties,
  paper: {
    "--bg": "#F5F1EA",
    "--focus-ring": "var(--color-ink)",
    "--muted": "rgba(31,30,28,.66)",
    "--rule": "rgba(31,30,28,.16)",
    color: "#1F1E1C",
  } as React.CSSProperties,
};

const HOLD_MS = 220;
const EXIT_MS = 150;

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1] as const;

/**
 * The card being left slides out the way the story is going before the next one follows it in; what is on each card enters through its own CSS.
 * Transforms are full strings, not `x`, so the slide can run off the main thread while the next card mounts.
 */
const SLIDE: Variants = {
  enter: (dir: number) => ({ transform: `translateX(${dir * 6}%)` }),
  exit: (dir: number) => ({
    opacity: 0,
    transform: `translateX(${dir * -6}%)`,
    transition: { duration: EXIT_MS / 1000, ease: EASE_OUT_QUINT },
  }),
  shown: {
    transform: "translateX(0%)",
    transition: { duration: 0.4, ease: EASE_OUT_EXPO },
  },
};

interface StoryPlayerProps {
  data: Wrapped;
  /** "demo" shows a ribbon and hides the share link button */
  mode?: "demo" | "own";
}

/** Elements that handle their own keys. */
const OWN_KEYS_TAGS = /^(INPUT|TEXTAREA|BUTTON|A)$/;

/** Inside an interactive card (the export studio), keys and taps belong to its controls. */
function ownsKeys(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (OWN_KEYS_TAGS.test(target.tagName) ||
      target.closest("[data-own-keys]") !== null)
  );
}

function ownsTaps(target: EventTarget | null) {
  return target instanceof Element && target.closest("[data-no-tap]") !== null;
}

/** Past bars are full, the running bar is driven by its CSS animation, future bars are empty. */
function barTransform(bar: number, current: number, running: boolean) {
  if (bar < current) {
    return "none";
  }
  if (bar === current && running) {
    return;
  }
  return "scaleX(0)";
}

export function StoryPlayer({ data, mode = "own" }: StoryPlayerProps) {
  const cards = useMemo(() => buildCards(data), [data]);
  const [index, setIndex] = useState(0);
  const [visit, setVisit] = useState(0);
  const [dir, setDir] = useState(1);
  const still = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(false);
  const card = cards[index];
  const last = index === cards.length - 1;

  const go = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(cards.length - 1, target));
      setDir(clamped < index ? -1 : 1);
      setIndex(clamped);
      setVisit((v) => v + 1);
      setPaused(false);
      audio.sfx("tap");
    },
    [cards.length, index]
  );

  const begin = useCallback(() => {
    if (!started) {
      setStarted(true);
      audio.startMusic();
    }
  }, [started]);

  const next = useCallback(() => {
    begin();
    if (!last) {
      go(index + 1);
    }
  }, [begin, go, index, last]);

  const prev = useCallback(() => {
    begin();
    go(index - 1);
  }, [begin, go, index]);

  useEffect(() => () => audio.stopMusic(), []);

  // sound cues for the current card
  useEffect(() => {
    if (!(card.cues && started)) {
      return;
    }
    const lead = visit > 0 ? EXIT_MS : 0;
    const timers = card.cues.map(([ms, name]) =>
      setTimeout(() => audio.sfx(name), ms + lead)
    );
    return () => {
      for (const t of timers) {
        clearTimeout(t);
      }
    };
  }, [card, started, visit]);

  // keyboard
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (ownsKeys(event.target)) {
        return;
      }
      if (
        event.key === "ArrowRight" ||
        event.key === " " ||
        event.key === "Enter"
      ) {
        event.preventDefault();
        next();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prev();
      } else if (event.key === "p" || event.key === "P") {
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // pause while the tab is hidden
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        setPaused(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // tap: left third goes back, the rest goes forward; press and hold pauses
  const hold = useRef<{
    timer: ReturnType<typeof setTimeout>;
    held: boolean;
    x: number;
  } | null>(null);
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button > 0 || ownsTaps(event.target)) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const entry = {
      held: false,
      timer: setTimeout(() => {
        entry.held = true;
        setPaused(true);
      }, HOLD_MS),
      x: (event.clientX - rect.left) / rect.width,
    };
    hold.current = entry;
  };
  const onPointerUp = () => {
    const entry = hold.current;
    hold.current = null;
    if (!entry) {
      return;
    }
    clearTimeout(entry.timer);
    if (entry.held) {
      setPaused(false);
      return;
    }
    if (entry.x < 0.3 && index > 0) {
      prev();
    } else {
      next();
    }
  };

  const replay = useCallback(() => go(0), [go]);
  const progress = cards.length > 1 ? index / (cards.length - 1) : 1;
  const auto = card.duration !== null && started;

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-5 bg-paper-2 px-3 py-6 text-ink [--focus-ring:var(--color-ink)]">
      {mode === "demo" ? (
        <p className="font-mono text-[11px] text-ink/70 uppercase tracking-[0.14em]">
          Demo story · made-up numbers ·{" "}
          <Link className="text-ink underline underline-offset-2" href="/">
            make yours
          </Link>
        </p>
      ) : null}

      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: tap and hold are pointer shortcuts; the same actions are on the arrow, space and P keys (window listener). */}
      <section
        aria-label={`Claude Wrapped ${data.year}, card ${index + 1} of ${cards.length}`}
        aria-roledescription="story"
        className="card @container relative aspect-[9/16] w-[min(100%,calc((100svh-150px)*9/16),440px)] cursor-pointer select-none overflow-hidden rounded-[22px] shadow-[0_40px_60px_-36px_rgba(31,30,28,.55)] transition-[background-color,color] duration-500"
        data-paused={paused ? "" : undefined}
        onContextMenu={(event) => event.preventDefault()}
        onPointerCancel={onPointerUp}
        onPointerDown={onPointerDown}
        onPointerLeave={() => {
          if (hold.current?.held) {
            onPointerUp();
          }
        }}
        onPointerUp={onPointerUp}
        style={{ ...THEMES[card.theme], background: "var(--bg)" }}
      >
        {/* progress */}
        <div className="absolute inset-x-[5cqw] top-[4.4cqw] z-10 flex gap-[1cqw]">
          {cards.map((c, i) => (
            <div
              className="story-progress h-[0.6cqw] flex-1 overflow-hidden rounded-full bg-current/20"
              data-run={i === index && auto ? "" : undefined}
              key={c.id}
            >
              <i
                className="block h-full origin-left rounded-full bg-current"
                key={i === index ? `run-${visit}` : "idle"}
                onAnimationEnd={i === index ? next : undefined}
                style={
                  {
                    "--dur": `${c.duration ?? 0}ms`,
                    transform: barTransform(i, index, auto),
                  } as React.CSSProperties
                }
              />
            </div>
          ))}
        </div>

        {/* header */}
        <div className="absolute inset-x-[5cqw] top-[8cqw] z-10 flex items-center gap-[2cqw] font-sans font-semibold text-[2.9cqw] uppercase tracking-[0.2em]">
          <span aria-hidden="true" className="text-[4cqw] text-clay">
            ✻
          </span>
          <span className="opacity-80">Wrapped</span>
          <span className="ml-auto font-mono font-normal tabular-nums tracking-[0.1em] opacity-60">
            {String(index + 1).padStart(2, "0")} /{" "}
            {String(cards.length).padStart(2, "0")}
          </span>
          <button
            aria-label={paused ? "Resume story" : "Pause story"}
            className={cn(
              "hitbox-2 -mr-[1.5cqw] grid size-[8cqw] cursor-pointer place-items-center rounded-full transition-colors hover:text-clay",
              !auto && "invisible"
            )}
            onClick={(event) => {
              event.stopPropagation();
              setPaused((p) => !p);
            }}
            onPointerDown={(event) => event.stopPropagation()}
            type="button"
          >
            <svg
              aria-hidden="true"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
              viewBox="0 0 24 24"
            >
              {paused ? (
                <path d="M8 5.5v13l10-6.5z" />
              ) : (
                <path d="M9 6v12M15 6v12" />
              )}
            </svg>
          </button>
          <SoundToggle
            className="-mr-[1.5cqw] size-[8cqw]"
            onToggle={(on) => {
              if (on) {
                setStarted(true);
                audio.startMusic();
              }
            }}
          />
        </div>

        {/* content */}
        <AnimatePresence custom={still ? 0 : dir} initial={false} mode="wait">
          <motion.div
            animate="shown"
            className="absolute inset-x-0 top-[17cqw] bottom-[17cqw] flex flex-col px-[7cqw]"
            custom={still ? 0 : dir}
            exit="exit"
            initial="enter"
            key={`${card.id}-${visit}`}
            variants={SLIDE}
          >
            {card.render({ replay })}
          </motion.div>
        </AnimatePresence>

        {/* ground strip: Byte walks across as the story moves on */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[14cqw]"
        >
          <div className="absolute inset-x-0 bottom-[3cqw] h-[1cqw] bg-[radial-gradient(circle,var(--rule)_45%,transparent_50%)] bg-size-[2.4cqw_1cqw]" />
          <div
            className="absolute bottom-[4cqw] left-0 h-[6cqw] w-[8cqw] transition-transform duration-1000 ease-out-expo motion-reduce:transition-none"
            style={{ transform: `translateX(${4 + progress * 80}cqw)` }}
          >
            <WalkingByte className="size-full" />
          </div>
        </div>

        {/* paused badge */}
        <div
          className={cn(
            "pointer-events-none absolute bottom-[16cqw] left-1/2 z-10 flex -translate-x-1/2 items-center gap-[1.5cqw] rounded-full bg-ink/80 px-[3cqw] py-[1.2cqw] font-mono text-[2.6cqw] text-paper uppercase tracking-[0.14em] transition-opacity",
            paused ? "opacity-100" : "opacity-0"
          )}
        >
          <span className="text-clay">✻</span> Paused
        </div>

        <span aria-live="polite" className="sr-only">
          {`Card ${index + 1} of ${cards.length}`}
        </span>
      </section>

      <StoryActions data={data} mode={mode} />
    </div>
  );
}

/** Link sharing and the raw JSON. Replay and image export live in the studio card. */
function StoryActions({ data, mode }: { data: Wrapped; mode: "demo" | "own" }) {
  const shareUrl = useCallback(async () => {
    if (window.location.hash.length > 1) {
      return window.location.href;
    }
    return `${window.location.origin}/w#${await encodeWrapped(data)}`;
  }, [data]);

  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setCanShare(
      typeof navigator.share === "function" &&
        window.matchMedia("(pointer: coarse)").matches
    );
  }, []);

  const download = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `claude-wrapped-${data.year}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const pill =
    "inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-full px-5 font-semibold text-[12px] uppercase tracking-[0.14em] transition-[scale,background-color] active:scale-[.97]";

  const primaryClass = cn(pill, "bg-ink text-paper hover:bg-ink/85");
  let primary: React.ReactNode;
  if (mode !== "own") {
    primary = (
      <Link className={primaryClass} href="/">
        Make yours
      </Link>
    );
  } else if (canShare) {
    primary = (
      <button
        className={primaryClass}
        onClick={async () => {
          const url = await shareUrl();
          navigator
            .share({ text: `My Claude Wrapped ${data.year}`, url })
            .catch(() => undefined);
        }}
        type="button"
      >
        Share
      </button>
    );
  } else {
    primary = (
      <CopyButton
        className={primaryClass}
        copiedLabel="Link copied"
        label="Copy share link"
        text={shareUrl}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2.5">
      {primary}
      <button
        aria-label="Download the JSON"
        className={cn(pill, "border border-ink/20 px-3.5 hover:bg-ink/5")}
        onClick={download}
        title="Download the JSON"
        type="button"
      >
        <svg
          aria-hidden="true"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
        </svg>
      </button>
    </div>
  );
}
