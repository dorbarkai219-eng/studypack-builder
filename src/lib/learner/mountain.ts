import type { CoursePack } from "@/lib/coursepack/schema";
import { betaEstimate, confidenceFor } from "@/lib/learner/mastery";
import { sortedBlocks } from "@/lib/learner/topics";
import type { Confidence, LearningEvent } from "@/lib/learner/types";

/**
 * Knowledge Mountain surface (spec §13).
 *   X = course topics (course order)
 *   Y = demand level — derived from the evidence TYPE, which is a fact
 *       about the event, not a guess about the question:
 *         recall  — flashcards (retrieve a definition / formula)
 *         apply   — quiz & practice questions (use it on a case)
 *         exam    — timed simulation, no hints
 *   Z = estimated mastery (same Beta model as topic mastery)
 * A cell with no evidence is `null` and must be drawn as "unknown",
 * never as a low value.
 */

export const LEVELS = ["recall", "apply", "exam"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<Level, { he: string; en: string }> = {
  recall: { he: "שליפה", en: "Recall" },
  apply: { he: "יישום", en: "Apply" },
  exam: { he: "תנאי מבחן", en: "Exam" },
};

export function levelOf(e: LearningEvent): Level {
  if (e.timed || e.kind === "exam") return "exam";
  if (e.kind === "flashcard") return "recall";
  return "apply";
}

export interface MountainCell {
  blockId: string;
  title: string;
  level: Level;
  mastery: number | null;
  evidence: number;
  confidence: Confidence;
  attempts: number;
}

export function buildMountain(pack: CoursePack, events: LearningEvent[], now: number): MountainCell[] {
  const cells: MountainCell[] = [];
  for (const b of sortedBlocks(pack)) {
    for (const level of LEVELS) {
      const evs = events.filter((e) => e.blockId === b.id && levelOf(e) === level);
      const est = betaEstimate(evs, now);
      cells.push({
        blockId: b.id,
        title: b.title,
        level,
        mastery: est?.mean ?? null,
        evidence: est?.evidence ?? 0,
        confidence: est ? confidenceFor(est.evidence) : "none",
        attempts: evs.length,
      });
    }
  }
  return cells;
}
