import type { CoursePack, QuizQuestion } from "@/lib/coursepack/schema";
import { questionBlockId } from "@/lib/learner/topics";
import { hasSeen, newEventId, recordEvents } from "@/lib/learner/store";

/**
 * Persist one quiz answer as a learning event and return its id. Shared by
 * the quiz, the study screen's "check yourself" questions and anything else
 * that asks a pack question — every answer lands in the same event log.
 */
export function recordQuizAnswer(
  pack: CoursePack,
  q: QuizQuestion,
  score: number,
  selfRated: boolean,
  shownAt: number,
): string {
  const id = newEventId();
  const now = Date.now();
  recordEvents(pack.course.id, [
    {
      id,
      packId: pack.course.id,
      ts: now,
      kind: "quiz",
      itemId: q.id,
      blockId: questionBlockId(pack, q),
      score,
      assisted: false,
      selfRated,
      novel: !hasSeen(pack.course.id, q.id),
      timed: false,
      durationMs: shownAt ? now - shownAt : undefined,
    },
  ]);
  return id;
}
