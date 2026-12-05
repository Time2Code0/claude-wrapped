"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "cn";

import { audio } from "@/lib/audio/engine";

const GLYPHS = ["·", "✢", "✳", "✶", "✻", "✽"];

async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  document.body.append(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) {
    throw new Error("copy failed");
  }
}

type CopyButtonProps = Omit<
  React.ComponentProps<"button">,
  "onClick" | "children"
> & {
  text: string | (() => string | Promise<string>);
  label?: string;
  copiedLabel?: string;
};

/** Copies text, with a little spinning-spark beat before the "Copied" state. */
export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  className,
  ...props
}: CopyButtonProps) {
  const [phase, setPhase] = useState<"idle" | "busy" | "done" | "error">(
    "idle"
  );
  const [glyph, setGlyph] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (phase !== "busy") {
      return;
    }
    const id = setInterval(() => setGlyph((g) => (g + 1) % GLYPHS.length), 90);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(
    () => () => {
      for (const t of timers.current) {
        clearTimeout(t);
      }
    },
    []
  );

  const onClick = async () => {
    for (const t of timers.current) {
      clearTimeout(t);
    }
    try {
      const value = typeof text === "function" ? await text() : text;
      await copyText(value);
      audio.sfx("copy");
      setPhase("busy");
      timers.current = [
        setTimeout(() => setPhase("done"), 560),
        setTimeout(() => setPhase("idle"), 2600),
      ];
    } catch {
      setPhase("error");
      timers.current = [setTimeout(() => setPhase("idle"), 2400)];
    }
  };

  // only the visible label belongs in the button's name; the others wait hidden from assistive tech
  return (
    <>
      <button
        className={cn(
          "relative cursor-pointer transition-[background-color,color,scale] active:scale-[.97]",
          className
        )}
        data-state={phase}
        onClick={onClick}
        type="button"
        {...props}
      >
        <span className="inline-grid place-items-center">
          <span
            aria-hidden={phase !== "idle"}
            className={cn(
              "col-start-1 row-start-1 transition-[opacity,translate] duration-300",
              phase === "idle"
                ? "opacity-100"
                : "-translate-y-1.5 opacity-0 motion-reduce:translate-y-0"
            )}
          >
            {label}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "col-start-1 row-start-1 text-clay text-lg leading-none transition-opacity",
              phase === "busy" ? "opacity-100" : "opacity-0"
            )}
          >
            {GLYPHS[glyph]}
          </span>
          <span
            aria-hidden={phase !== "done"}
            className={cn(
              "col-start-1 row-start-1 transition-[opacity,translate] duration-300",
              phase === "done"
                ? "opacity-100"
                : "translate-y-1.5 opacity-0 motion-reduce:translate-y-0"
            )}
          >
            {copiedLabel}
          </span>
          <span
            aria-hidden={phase !== "error"}
            className={cn(
              "col-start-1 row-start-1 transition-opacity",
              phase === "error" ? "opacity-100" : "opacity-0"
            )}
          >
            Copy failed
          </span>
        </span>
      </button>
      <span aria-live="polite" className="sr-only" role="status">
        {phase === "done" ? "Copied to clipboard" : ""}
        {phase === "error" ? "Copy failed. Try again." : ""}
      </span>
    </>
  );
}
