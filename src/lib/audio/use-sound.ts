"use client";

import { useSyncExternalStore } from "react";

import { audio } from "./engine";

const serverSnapshot = () => false;

/** Whether sound is on, kept in sync with the shared audio engine. */
export function useSoundEnabled() {
  return useSyncExternalStore(
    audio.subscribe,
    audio.getSnapshot,
    serverSnapshot
  );
}
