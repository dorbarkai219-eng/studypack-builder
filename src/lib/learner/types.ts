/**
 * Learner model — data shapes.
 *
 * The append-only LearningEvent log is the SINGLE SOURCE OF TRUTH for all
 * progress (spec §17 "one source of truth"). Mastery, readiness, the
 * tunnel, the map and the mountain are pure derivations of it — nothing
 * else is persisted, so two views can never disagree about the student.
 */

export type EvidenceKind = "quiz" | "flashcard" | "practice" | "exam";

/** Root-cause taxonomy for a wrong answer (spec §10). */
export const ERROR_TYPES = [
  "concept",
  "formula",
  "calculation",
  "substitution",
  "sign",
  "misread",
  "prerequisite",
  "time",
  "guess",
] as const;
export type ErrorType = (typeof ERROR_TYPES)[number];

export interface LearningEvent {
  /** Unique id (used to attach a later error-cause tag). */
  id: string;
  packId: string;
  /** Epoch ms. */
  ts: number;
  kind: EvidenceKind;
  /** Question / card / practice-item id. */
  itemId: string;
  /** Block the item assesses; null when it can't be mapped to a topic. */
  blockId: string | null;
  /** Score in [0, 1] (1 = fully correct). */
  score: number;
  /** The student saw a hint / the answer before committing. */
  assisted: boolean;
  /** Self-assessment (flashcard rating, open-question self-mark) — weaker evidence. */
  selfRated: boolean;
  /** First time this student met this item — tests transfer, not recall of the item. */
  novel: boolean;
  /** Under a running clock (exam simulation). */
  timed: boolean;
  durationMs?: number;
  errorType?: ErrorType;
  /** Exam-simulation session this answer belongs to. */
  sessionId?: string;
  /** Synthetic demo data — never mixed silently with real data. */
  synthetic?: boolean;
}

export interface LearnerSettings {
  /** Student's own exam date (overrides the pack's when set). YYYY-MM-DD. */
  examDate?: string;
  /** Minutes the student can study per day. */
  dailyMinutes: number;
}

export interface LearnerState {
  version: 1;
  events: LearningEvent[];
  settings: LearnerSettings;
}

export const DEFAULT_SETTINGS: LearnerSettings = { dailyMinutes: 90 };

/** How much the model trusts an estimate. */
export type Confidence = "none" | "low" | "medium" | "high";

export type TopicStatus =
  | "unexplored" // no evidence at all
  | "insufficient" // some evidence, too little to judge
  | "weak"
  | "developing"
  | "mastered"
  | "fading"; // was solid, predicted recall has dropped — needs review

export interface TopicMastery {
  blockId: string;
  title: string;
  starLevel: number;
  status: TopicStatus;
  /** Posterior mean P(correct) — null when unexplored. */
  mastery: number | null;
  /** 90% credible interval on mastery. */
  low: number | null;
  high: number | null;
  confidence: Confidence;
  /** Effective (weighted, recency-decayed) evidence count. */
  evidence: number;
  attempts: number;
  correct: number;
  /** Accuracy on first-time-seen items (transfer). */
  novelAttempts: number;
  novelAccuracy: number | null;
  /** Accuracy under a clock. */
  timedAccuracy: number | null;
  avgDurationMs: number | null;
  /** Heuristic forgetting-curve estimate of recall right now. */
  predictedRecall: number | null;
  lastSeen: number | null;
  errorCounts: Partial<Record<ErrorType, number>>;
}
