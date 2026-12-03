import type { CoursePack, QuizQuestion } from "@/lib/coursepack/schema";
import { cardBlockId, questionBlockId } from "@/lib/learner/topics";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { DEFAULT_SETTINGS, type ErrorType, type LearnerSettings, type LearnerState, type LearningEvent } from "@/lib/learner/types";

/**
 * The learner journal — the one module that writes a student's learning
 * history for a course (GLOSSARY: "Learner journal").
 *
 * Callers say what happened ("a quiz question was answered", "an exam was
 * submitted", "show me the demo", "erase everything"); the journal owns
 * everything else: event ids, which topic an item belongs to, whether an
 * item is novel, exam-session grouping, mistake causes, the demo student,
 * and erasing every per-course key on this device.
 *
 * Decisions (see docs/LEARNING-OS.md §Learner journal):
 * - Novel = no earlier *real* event on the same item, of any kind.
 * - The demo student lives in its own slot. It never touches the student's
 *   own events or settings; recording a real event ends the demo.
 * - Erase removes everything stored for the course: own journal, demo,
 *   flashcard schedule, plan checkmarks and deck position — settings too.
 * - Scoring rules are unchanged from where they used to live in components.
 *
 * Storage is an adapter: the browser's localStorage in the app, an
 * in-memory map in tests. All reads are SSR-safe (empty when absent).
 */

// ── storage seam ───────────────────────────────────────────────────────────
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function memoryStorage(): KeyValueStorage & { dump(): Record<string, string> } {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

function browserStorage(): KeyValueStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null; // private mode / blocked storage
  }
}

/** Every key the app stores per course. Components that keep their own
 *  per-course state (cards, plan, deck) take their key from here so that
 *  `erase()` really erases everything. */
export const COURSE_KEYS = {
  journal: (packId: string) => `studypack:learner:v1:${packId}`,
  demo: (packId: string) => `studypack:learner-demo:v1:${packId}`,
  cards: (packId: string) => `studypack:cards:${packId}`,
  plan: (packId: string) => `studypack:plan:${packId}`,
  planSummary: (packId: string) => `studypack:plan:${packId}:summary`,
  deckPosition: (packId: string) => `studypack:deck:${packId}:pos`,
} as const;

/** Fired on window after every write, with `{ packId }`. */
export const LEARNER_EVENT = "studypack:learner";
const MAX_EVENTS = 5000;
const DEMO_EXAM_DAYS = 21;

export function emptyState(): LearnerState {
  return { version: 1, events: [], settings: { ...DEFAULT_SETTINGS } };
}

function parse(raw: string | null): LearnerState | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as LearnerState;
    if (s.version !== 1 || !Array.isArray(s.events)) return null;
    return { ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
  } catch {
    return null;
  }
}

/**
 * What a course's screens should show right now: the demo student while a
 * demo is on, otherwise the student's own journal. Read-only; usable
 * without a pack (the hook that subscribes to changes only knows the id).
 */
export function readCurrent(packId: string, storage: KeyValueStorage | null = browserStorage()): LearnerState {
  if (!storage) return emptyState();
  return parse(storage.getItem(COURSE_KEYS.demo(packId))) ?? readOwn(packId, storage);
}

function readOwn(packId: string, storage: KeyValueStorage): LearnerState {
  const s = parse(storage.getItem(COURSE_KEYS.journal(packId))) ?? emptyState();
  // Older versions wrote the demo into the student's own journal; those
  // events are never the student's. (A demo that once overwrote the exam
  // date can't be undone — the original date was not kept.)
  return s.events.some((e) => e.synthetic) ? { ...s, events: s.events.filter((e) => !e.synthetic) } : s;
}

/** Exam scoring by question type — shared with the exam report's display. */
export function examScore(q: QuizQuestion, a: { choice?: number; selfScore?: number }): number {
  return q.kind === "choice" ? (a.choice === q.correct ? 1 : 0) : (a.selfScore ?? 0);
}

/** Flashcard self-ratings → evidence score (self-rated ⇒ down-weighted by the model). */
export const CARD_RATING_SCORE = { again: 0, hard: 0.5, good: 1, easy: 1 } as const;
export type CardRating = keyof typeof CARD_RATING_SCORE;

export interface Journal {
  /** The student's own state — never the demo. */
  own(): LearnerState;
  /** The demo student's state, or null when no demo is on. */
  demo(): LearnerState | null;
  /** Item ids the student has really answered before (demo excluded). */
  seenItems(): Set<string>;

  quizAnswered(q: QuizQuestion, a: { score: number; selfRated: boolean; shownAt?: number }): string;
  cardRated(cardId: string, rating: CardRating): string;
  practiceGraded(
    itemId: string,
    blockId: string,
    grade: { scores: { approach: number; execution: number; interpretation: number }; confidence: number },
  ): string;
  examSubmitted(
    sessionId: string,
    answers: { q: QuizQuestion; choice?: number; selfScore?: number; timeMs?: number }[],
  ): string[];
  /** Attach (or clear, with null) the student's own reason for a mistake. */
  tagCause(eventId: string, cause: ErrorType | null): void;

  updateSettings(patch: Partial<LearnerSettings>): void;
  startDemo(): void;
  endDemo(): void;
  /** Remove everything stored for this course on this device. */
  erase(): void;
}

export function openJournal(
  pack: CoursePack,
  deps: { storage?: KeyValueStorage | null; now?: () => number; newId?: () => string; notify?: (packId: string) => void } = {},
): Journal {
  const id = pack.course.id;
  const storage = deps.storage === undefined ? browserStorage() : deps.storage;
  const now = deps.now ?? Date.now;
  let seq = 0;
  const newId =
    deps.newId ?? (() => `${now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${(seq++).toString(36)}`);
  const notify =
    deps.notify ??
    ((packId: string) => {
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(LEARNER_EVENT, { detail: { packId } }));
    });

  const own = (): LearnerState => (storage ? readOwn(id, storage) : emptyState());
  const demo = (): LearnerState | null => (storage ? parse(storage.getItem(COURSE_KEYS.demo(id))) : null);

  function write(key: string, s: LearnerState | null) {
    if (!storage) return;
    try {
      if (s === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(s.events.length > MAX_EVENTS ? { ...s, events: s.events.slice(-MAX_EVENTS) } : s));
    } catch {
      /* quota / private mode — non-fatal */
    }
  }

  function append(events: LearningEvent[]) {
    if (!events.length || !storage) return;
    const s = own();
    write(COURSE_KEYS.journal(id), { ...s, events: [...s.events, ...events] });
    // A real answer ends the demo — the student is studying now.
    write(COURSE_KEYS.demo(id), null);
    notify(id);
  }

  const seenItems = () => new Set(own().events.map((e) => e.itemId));

  function event(p: Omit<LearningEvent, "id" | "packId" | "ts" | "novel"> & { ts?: number }, seen: Set<string>): LearningEvent {
    return { id: newId(), packId: id, ts: p.ts ?? now(), novel: !seen.has(p.itemId), ...p } as LearningEvent;
  }

  return {
    own,
    demo,
    seenItems,

    quizAnswered(q, a) {
      const t = now();
      const e = event(
        {
          kind: "quiz",
          itemId: q.id,
          blockId: questionBlockId(pack, q),
          score: a.score,
          assisted: false,
          selfRated: a.selfRated,
          timed: false,
          ts: t,
          durationMs: a.shownAt ? t - a.shownAt : undefined,
        },
        seenItems(),
      );
      append([e]);
      return e.id;
    },

    cardRated(cardId, rating) {
      const e = event(
        {
          kind: "flashcard",
          itemId: cardId,
          blockId: cardBlockId(cardId),
          score: CARD_RATING_SCORE[rating],
          assisted: false,
          selfRated: true,
          timed: false,
        },
        seenItems(),
      );
      append([e]);
      return e.id;
    },

    practiceGraded(itemId, blockId, grade) {
      const sc = grade.scores;
      const e = event(
        {
          kind: "practice",
          itemId,
          blockId,
          score: (sc.approach + sc.execution + sc.interpretation) / 30,
          // a low-confidence rubric grade counts at half weight
          assisted: grade.confidence < 0.5,
          selfRated: false,
          timed: false,
        },
        seenItems(),
      );
      append([e]);
      return e.id;
    },

    examSubmitted(sessionId, answers) {
      const seen = seenItems();
      const t = now();
      const evs = answers.map((a, i) =>
        event(
          {
            kind: "exam",
            itemId: a.q.id,
            blockId: questionBlockId(pack, a.q),
            score: examScore(a.q, a),
            assisted: false,
            selfRated: a.q.kind === "open",
            timed: true,
            durationMs: a.timeMs,
            sessionId,
            ts: t + i,
          },
          seen,
        ),
      );
      append(evs);
      return evs.map((e) => e.id);
    },

    tagCause(eventId, cause) {
      const s = own();
      if (!s.events.some((e) => e.id === eventId)) return;
      write(COURSE_KEYS.journal(id), {
        ...s,
        events: s.events.map((e) => (e.id === eventId ? { ...e, errorType: cause ?? undefined } : e)),
      });
      notify(id);
    },

    updateSettings(patch) {
      const s = own();
      write(COURSE_KEYS.journal(id), { ...s, settings: { ...s.settings, ...patch } });
      const d = demo();
      if (d) write(COURSE_KEYS.demo(id), { ...d, settings: { ...d.settings, ...patch } });
      notify(id);
    },

    startDemo() {
      const t = now();
      const examDate = new Date(t + DEMO_EXAM_DAYS * 86_400_000).toISOString().slice(0, 10);
      write(COURSE_KEYS.demo(id), { version: 1, events: syntheticEvents(pack, t), settings: { ...own().settings, examDate } });
      notify(id);
    },

    endDemo() {
      write(COURSE_KEYS.demo(id), null);
      notify(id);
    },

    erase() {
      if (!storage) return;
      for (const k of Object.values(COURSE_KEYS)) {
        try {
          storage.removeItem(k(id));
        } catch {
          /* ignore */
        }
      }
      notify(id);
    },
  };
}
