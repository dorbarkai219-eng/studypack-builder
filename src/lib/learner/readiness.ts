import type { LearningEvent, TopicMastery } from "@/lib/learner/types";

/**
 * Exam Readiness Index — transparent by construction (spec §12).
 *
 * Every component is a measured quantity in [0,1] or null ("not enough
 * data to compute"). The overall index is a weighted mean over the
 * components that ARE computable; missing ones are listed, never imputed.
 * No pass probability and no predicted grade are produced — there is no
 * empirical basis for one from a single student's practice data.
 *
 * Topic weight = 1 + starLevel (heavy exam topics count more).
 */

export interface ReadinessComponent {
  key: "coverage" | "mastery" | "transfer" | "retention" | "examConditions" | "consistency";
  /** null = not computable yet. */
  value: number | null;
  weight: number;
  /** What it measures, in plain words (he / en). */
  he: string;
  en: string;
  /** Why it is null, when it is. */
  missingHe?: string;
  missingEn?: string;
}

export interface Readiness {
  /** "insufficient" ⇒ do not show a number. */
  state: "insufficient" | "preliminary" | "stable";
  /** Overall index 0..1, null when insufficient. */
  index: number | null;
  components: ReadinessComponent[];
  /** Real (non-synthetic) answers counted. */
  answers: number;
  /** How many more answers until a first index is shown. */
  answersNeeded: number;
}

export const MIN_ANSWERS = 12;
const DAY = 86_400_000;

const w = (t: TopicMastery) => 1 + t.starLevel;
const judged = (t: TopicMastery) => t.status !== "unexplored" && t.status !== "insufficient";

export function computeReadiness(
  topics: TopicMastery[],
  events: LearningEvent[],
  now: number,
): Readiness {
  const totalW = topics.reduce((s, t) => s + w(t), 0) || 1;
  const covered = topics.filter(judged);
  const coveredW = covered.reduce((s, t) => s + w(t), 0);

  const coverage = topics.length ? coveredW / totalW : null;

  const mastery = coveredW
    ? covered.reduce((s, t) => s + w(t) * (t.mastery ?? 0), 0) / coveredW
    : null;

  const novel = events.filter((e) => e.novel && !e.selfRated);
  const transfer = novel.length >= 6 ? novel.reduce((s, e) => s + e.score, 0) / novel.length : null;

  const recalls = covered.filter((t) => t.predictedRecall !== null);
  const recW = recalls.reduce((s, t) => s + w(t), 0);
  const retention = recW
    ? recalls.reduce((s, t) => s + w(t) * (t.predictedRecall ?? 0), 0) / recW
    : null;

  const timed = events.filter((e) => e.timed);
  const examConditions = timed.length >= 5 ? timed.reduce((s, e) => s + e.score, 0) / timed.length : null;

  // Consistency: 1 − spread of daily accuracy over the last 14 days (needs ≥3 active days).
  const recent = events.filter((e) => now - e.ts <= 14 * DAY && !e.selfRated);
  const byDay = new Map<number, number[]>();
  for (const e of recent) {
    const d = Math.floor(e.ts / DAY);
    const arr = byDay.get(d) ?? [];
    arr.push(e.score);
    byDay.set(d, arr);
  }
  const dayAcc = [...byDay.values()].filter((a) => a.length >= 3).map((a) => a.reduce((s, x) => s + x, 0) / a.length);
  let consistency: number | null = null;
  if (dayAcc.length >= 3) {
    const m = dayAcc.reduce((s, x) => s + x, 0) / dayAcc.length;
    const sd = Math.sqrt(dayAcc.reduce((s, x) => s + (x - m) ** 2, 0) / dayAcc.length);
    consistency = Math.max(0, 1 - 2 * sd);
  }

  const components: ReadinessComponent[] = [
    {
      key: "coverage", value: coverage, weight: 0.25,
      he: "כיסוי: חלק מהחומר (משוקלל בחשיבות) שנבדק בפועל",
      en: "Coverage: share of the material (importance-weighted) actually tested",
    },
    {
      key: "mastery", value: mastery, weight: 0.3,
      he: "שליטה: אחוז הצלחה משוער בנושאים שנבדקו",
      en: "Mastery: estimated success rate on tested topics",
      missingHe: "עוד לא נבדק אף נושא מספיק", missingEn: "No topic tested enough yet",
    },
    {
      key: "transfer", value: transfer, weight: 0.15,
      he: "העברה: הצלחה בשאלות שלא ראית קודם",
      en: "Transfer: success on questions you had never seen",
      missingHe: "צריך לפחות 6 שאלות חדשות", missingEn: "Needs at least 6 first-time questions",
    },
    {
      key: "retention", value: retention, weight: 0.1,
      he: "שימור: הערכת זכירה היום (מודל שכחה, הערכה)",
      en: "Retention: estimated recall today (forgetting model, estimate)",
      missingHe: "אין עדיין הצלחות לחשב מהן", missingEn: "No successes to compute from yet",
    },
    {
      key: "examConditions", value: examConditions, weight: 0.15,
      he: "תנאי מבחן: הצלחה תחת שעון, בלי רמזים",
      en: "Exam conditions: success under a clock, without hints",
      missingHe: "עוד לא עשית סימולציית מבחן", missingEn: "No exam simulation yet",
    },
    {
      key: "consistency", value: consistency, weight: 0.05,
      he: "עקביות: יציבות הביצועים בין ימים",
      en: "Consistency: stability of performance across days",
      missingHe: "צריך 3 ימי תרגול לפחות", missingEn: "Needs at least 3 practice days",
    },
  ];

  const answers = events.filter((e) => !e.selfRated || e.kind !== "flashcard").length;
  const answersNeeded = Math.max(0, MIN_ANSWERS - answers);
  if (answersNeeded > 0 || mastery === null) {
    return { state: "insufficient", index: null, components, answers, answersNeeded: Math.max(answersNeeded, 1) };
  }
  const avail = components.filter((c) => c.value !== null);
  const wsum = avail.reduce((s, c) => s + c.weight, 0);
  const index = avail.reduce((s, c) => s + c.weight * (c.value as number), 0) / wsum;
  const state = avail.length === components.length && (coverage ?? 0) >= 0.7 ? "stable" : "preliminary";
  return { state, index, components, answers, answersNeeded: 0 };
}
