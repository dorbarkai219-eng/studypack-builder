"use client";

import { useEffect, useState } from "react";
import { LEARNER_EVENT, readCurrent } from "@/lib/learner/journal";
import type { LearnerState } from "@/lib/learner/types";

/**
 * Live learner state for one pack. Re-reads on our own write events and on
 * cross-tab `storage` events, so the Learning Center updates the moment a
 * quiz answer lands in another tab. `now` is captured with the state so
 * render stays pure.
 */
export function useLearner(packId: string): { state: LearnerState; now: number } | null {
  const [snap, setSnap] = useState<{ state: LearnerState; now: number } | null>(null);
  useEffect(() => {
    const load = () => setSnap({ state: readCurrent(packId), now: Date.now() });
    load();
    const onOwn = (e: Event) => {
      const d = (e as CustomEvent<{ packId: string }>).detail;
      if (!d || d.packId === packId) load();
    };
    window.addEventListener(LEARNER_EVENT, onOwn);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(LEARNER_EVENT, onOwn);
      window.removeEventListener("storage", load);
    };
  }, [packId]);
  return snap;
}
