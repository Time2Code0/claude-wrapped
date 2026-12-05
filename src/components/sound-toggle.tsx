"use client";

import { cn } from "cn";

import { audio } from "@/lib/audio/engine";
import { useSoundEnabled } from "@/lib/audio/use-sound";

export function SoundToggle({
  className,
  onToggle,
}: {
  className?: string;
  onToggle?: (on: boolean) => void;
}) {
  const on = useSoundEnabled();
  return (
    <button
      aria-label={on ? "Turn sound off" : "Turn sound on"}
      aria-pressed={on}
      className={cn(
        "hitbox-2 grid size-8 cursor-pointer place-items-center rounded-full transition-colors hover:text-clay",
        className
      )}
      onClick={(event) => {
        event.stopPropagation();
        audio.toggle();
        onToggle?.(!on);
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
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
        {on ? (
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
        ) : (
          <path d="M16 9.5l5 5M21 9.5l-5 5" />
        )}
      </svg>
    </button>
  );
}
