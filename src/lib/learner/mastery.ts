import type { CoursePack } from "@/lib/coursepack/schema";
import { sortedBlocks } from "@/lib/learner/topics";
import type {
  Confidence,
  ErrorType,
  LearningEvent,
  TopicMastery,
  TopicStatus,
} from "@/lib/learner/types";

/**
 * Mastery estimation — documented, deterministic, explainable.
 *
 * Each event is one piece of evidence about P(student answers this topic
 * correctly). We keep a Beta(a, b) posterior per topic, starting from a
 * flat Beta(1, 1) prior, and add each event with a WEIGHT:
 *
 *   weight = kindWeight × (selfRated ? 0.6 : 1) × (assisted ? 0.5 : 1)
 *            × 0.5^(ageDays / EVIDENCE_HALF_LIFE_DAYS)
 *
 * so a timed exam answer counts more than a flashcard self-rating, and
 * last week counts more than last month. Score s∈[0,1] adds w·s to a and
 * w·(1−s) to b. The reported mastery is the posterior mean, with a 90%
 * credible interval (normal approximation, clamped to [0,1]).
 *
 * Confidence is driven by the effective evidence Σw — the UI must say
 * "insufficient data" instead of judging a student on two answers (spec §3).
 *
 * Recall-now is a heuristic forgetting curve, NOT a measurement:
 *   stability S starts at 1 day after a first success; each later success
 *   after a gap g grows S by (1 + 1.5·min(1, g/S)) — spaced success grows
 *   memory more than cramming; a failure halves S (min 0.5 day).
 *   recall(now) = exp(−(now − lastSuccess) / S).
 */

export const KIND_WEIGHT: Record<LearningEvent["kind"], number> = {
  exam: 1.5,
  practice: 1.2,
  quiz: 1.0,
  flashcard: 0.6,
};
export const EVIDENCE_HALF_LIFE_DAYS = 30;
const DAY = 86_400_000;
const Z90 = 1.645;

export function eventWeight(e: LearningEvent, now: number): number {
  const ageDays = Math.max(0, (now - e.ts) / DAY);
  return (
    KIND_WEIGHT[e.kind] *
    (e.selfRated ? 0.6 : 1) *
    (e.assisted ? 0.5 : 1) *
    Math.pow(0.5, ageDays / EVIDENCE_HALF_LIFE_DAYS)
  );
}

export interface BetaEstimate {
  mean: number;
  low: number;
  high: number;
  evidence: number;
}

/** Weighted Beta posterior over a set of events (flat prior). */
export function betaEstimate(events: LearningEvent[], now: number): BetaEstimate | null {
  if (events.length === 0) return null;
  let a = 1;
  let b = 1;
  let n = 0;
  for (const e of events) {
    const w = eventWeight(e, now);
    const s = Math.min(1, Math.max(0, e.score));
    a += w * s;
    b += w * (1 - s);
    n += w;
  }
  const mean = a / (a + b);
  const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
  return {
    mean,
    low: Math.max(0, mean - Z90 * sd),
    high: Math.min(1, mean + Z90 * sd),
    evidence: n,
  };
}

export function confidenceFor(evidence: number): Confidence {
  if (evidence < 2) return "none";
  if (evidence < 5) return "low";
  if (evidence < 12) return "medium";
  return "high";
}

/** Heuristic recall-now estimate from the success/failure history. */
export function predictedRecall(events: LearningEvent[], now: number): number | null {
  const sorted = events.slice().sort((x, y) => x.ts - y.ts);
  let S = 0;
  let lastSuccess: number | null = null;
  for (const e of sorted) {
    const success = e.score >= 0.6;
    if (success) {
      if (lastSuccess === null || S === 0) S = 1;
      else {
        const gap = (e.ts - lastSuccess) / DAY;
        S = S * (1 + 1.5 * Math.min(1, gap / S));
      }
      lastSuccess = e.ts;
    } else if (S > 0) {
      S = Math.max(0.5, S / 2);
    }
  }
  if (lastSuccess === null) return null;
  return Math.exp(-Math.max(0, now - lastSuccess) / DAY / S);
}

function statusFor(
  est: BetaEstimate | null,
  recall: number | null,
): TopicStatus {
  if (!est) return "unexplored";
  if (confidenceFor(est.evidence) === "none") return "insufficient";
  let s: TopicStatus;
  if (est.mean >= 0.8 && est.low >= 0.6) s = "mastered";
  else if (est.mean < 0.55) s = "weak";
  else s = "developing";
  if ((s === "mastered" || s === "developing") && recall !== null && recall < 0.7) s = "fading";
  return s;
}

const ratio = (num: number, den: number) => (den > 0 ? num / den : null);

/** Per-topic mastery for every block of the pack, in course order. */
export function topicMastery(
  pack: CoursePack,
  events: LearningEvent[],
  now: number,
): TopicMastery[] {
  const byBlock = new Map<string, LearningEvent[]>();
  for (const e of events) {
    if (!e.blockId) continue;
    const arr = byBlock.get(e.blockId) ?? [];
    arr.push(e);
    byBlock.set(e.blockId, arr);
  }
  return sortedBlocks(pack).map((b) => {
    const evs = byBlock.get(b.id) ?? [];
    const est = betaEstimate(evs, now);
    const recall = evs.length ? predictedRecall(evs, now) : null;
    const novel = evs.filter((e) => e.novel && !e.selfRated);
    const timed = evs.filter((e) => e.timed);
    const durations = evs.map((e) => e.durationMs).filter((d): d is number => typeof d === "number");
    const errorCounts: Partial<Record<ErrorType, number>> = {};
    for (const e of evs) if (e.errorType) errorCounts[e.errorType] = (errorCounts[e.errorType] ?? 0) + 1;
    return {
      blockId: b.id,
      title: b.title,
      starLevel: b.starLevel,
      status: statusFor(est, recall),
      mastery: est?.mean ?? null,
      low: est?.low ?? null,
      high: est?.high ?? null,
      confidence: est ? confidenceFor(est.evidence) : "none",
      evidence: est?.evidence ?? 0,
      attempts: evs.length,
      correct: evs.filter((e) => e.score >= 0.6).length,
      novelAttempts: novel.length,
      novelAccuracy: ratio(novel.reduce((s, e) => s + e.score, 0), novel.length),
      timedAccuracy: ratio(timed.reduce((s, e) => s + e.score, 0), timed.length),
      avgDurationMs: durations.length ? durations.reduce((s, d) => s + d, 0) / durations.length : null,
      predictedRecall: recall,
      lastSeen: evs.length ? Math.max(...evs.map((e) => e.ts)) : null,
      errorCounts,
    };
  });
}
