import { DEFAULT_SETTINGS, type ErrorType, type LearnerState, type LearningEvent } from "@/lib/learner/types";

/**
 * Client-side learner store (browser localStorage), one key per pack.
 *
 * This is adapter #1 behind a tiny interface; a server adapter (Redis /
 * Postgres, per-user, behind Clerk) syncs the same append-only log —
 * see docs/LEARNING-OS.md §Persistence. All functions are SSR-safe
 * (no-ops / empty state without `window`).
 */

export const LEARNER_EVENT = "studypack:learner";
const key = (packId: string) => `studypack:learner:v1:${packId}`;
const MAX_EVENTS = 5000;

export function emptyState(): LearnerState {
  return { version: 1, events: [], settings: { ...DEFAULT_SETTINGS } };
}

export function loadLearner(packId: string): LearnerState {
  if (typeof window === "undefined") return emptyState();
  try {
    const raw = window.localStorage.getItem(key(packId));
    if (!raw) return emptyState();
    const s = JSON.parse(raw) as LearnerState;
    if (s.version !== 1 || !Array.isArray(s.events)) return emptyState();
    return { ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
  } catch {
    return emptyState();
  }
}

function save(packId: string, s: LearnerState) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = s.events.length > MAX_EVENTS ? { ...s, events: s.events.slice(-MAX_EVENTS) } : s;
    window.localStorage.setItem(key(packId), JSON.stringify(trimmed));
    window.dispatchEvent(new CustomEvent(LEARNER_EVENT, { detail: { packId } }));
  } catch {
    /* quota / private mode — non-fatal */
  }
}

export function newEventId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Has this student answered `itemId` before (for the `novel` flag)? */
export function hasSeen(packId: string, itemId: string): boolean {
  return loadLearner(packId).events.some((e) => e.itemId === itemId && !e.synthetic);
}

export function recordEvents(packId: string, events: LearningEvent[]) {
  if (!events.length) return;
  const s = loadLearner(packId);
  // Real practice replaces a synthetic demo — never mix the two silently.
  const base = s.events.some((e) => e.synthetic) ? [] : s.events;
  save(packId, { ...s, events: [...base, ...events] });
}

export function tagError(packId: string, eventId: string, errorType: ErrorType | undefined) {
  const s = loadLearner(packId);
  save(packId, {
    ...s,
    events: s.events.map((e) => (e.id === eventId ? { ...e, errorType } : e)),
  });
}

export function saveSettings(packId: string, patch: Partial<LearnerState["settings"]>) {
  const s = loadLearner(packId);
  save(packId, { ...s, settings: { ...s.settings, ...patch } });
}

export function replaceEvents(packId: string, events: LearningEvent[]) {
  const s = loadLearner(packId);
  save(packId, { ...s, events });
}

/** Spec §19: the student can delete their data. */
export function resetLearner(packId: string) {
  const s = loadLearner(packId);
  save(packId, { ...emptyState(), settings: s.settings });
}
