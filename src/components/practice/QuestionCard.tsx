"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePack, QuizQuestion } from "@/lib/coursepack/schema";
import type { ErrorType } from "@/lib/learner/types";
import { ERROR_EN, ERROR_HE } from "@/lib/learner/plan";
import { questionBlockId } from "@/lib/learner/topics";
import { openJournal } from "@/lib/learner/journal";
import { OriginBadge } from "@/components/learn/OriginBadge";
import { Icon } from "@/components/ui/Icon";

export interface AnswerResult {
  qid: string;
  blockId: string | null;
  /** null = an open question the student rated themselves. */
  correct: boolean;
  selfRated: boolean;
}

const QUICK_CAUSES: ErrorType[] = ["concept", "misread", "prerequisite", "formula", "guess", "time"];
const LETTERS_HE = ["א", "ב", "ג", "ד", "ה", "ו"];
const LETTERS_EN = ["A", "B", "C", "D", "E", "F"];

/**
 * One question on a sheet of exam paper. Records the answer in the
 * learner log, then marks it the way a grader would — green highlighter on
 * the right answer, red pen through a wrong pick — and points to where the
 * thinking usually breaks in this topic (from the topic's own material).
 * `quiet` drops all motion for exam conditions.
 */
export function QuestionCard({
  pack,
  q,
  index,
  total,
  onAnswered,
  onNext,
  quiet = false,
  showStudyLink = true,
  nextLabel,
}: {
  pack: CoursePack;
  q: QuizQuestion;
  index?: number;
  total?: number;
  onAnswered?: (r: AnswerResult) => void;
  onNext: () => void;
  quiet?: boolean;
  showStudyLink?: boolean;
  nextLabel?: string;
}) {
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const letters = isHe ? LETTERS_HE : LETTERS_EN;
  const [selected, setSelected] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [rated, setRated] = useState<boolean | null>(null);
  const [eventId, setEventId] = useState<string | null>(null);
  const [cause, setCause] = useState<ErrorType | null>(null);
  const shownAt = useRef(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  const blockId = questionBlockId(pack, q);
  const block = blockId ? pack.blocks.find((b) => b.id === blockId) : undefined;

  useEffect(() => {
    shownAt.current = Date.now();
  }, [q.id]);

  const decided = q.kind === "choice" ? selected !== null : rated !== null;
  const correct = q.kind === "choice" ? selected === q.correct : rated === true;

  // After deciding, move focus to "next" so keyboard users can continue.
  useEffect(() => {
    if (decided) nextRef.current?.focus({ preventScroll: true });
  }, [decided]);

  function pick(i: number) {
    if (selected !== null) return;
    setSelected(i);
    const ok = i === q.correct;
    setEventId(openJournal(pack).quizAnswered(q, { score: ok ? 1 : 0, selfRated: false, shownAt: shownAt.current }));
    onAnswered?.({ qid: q.id, blockId, correct: ok, selfRated: false });
  }
  function rate(knew: boolean) {
    if (rated !== null) return;
    setRated(knew);
    setEventId(openJournal(pack).quizAnswered(q, { score: knew ? 1 : 0, selfRated: true, shownAt: shownAt.current }));
    onAnswered?.({ qid: q.id, blockId, correct: knew, selfRated: true });
  }
  function pickCause(c: ErrorType) {
    if (!eventId) return;
    const next = cause === c ? null : c;
    setCause(next);
    openJournal(pack).tagCause(eventId, next);
  }

  // Where thinking usually breaks in this topic — from the material itself.
  const trap = block?.rubric?.topTrap ?? block?.mistakes[0];

  return (
    <article
      className={`sheet ruled overflow-hidden ${quiet ? "" : "sheet-in"}`}
      aria-labelledby={`q-${q.id}`}
      dir={pack.course.direction}
      lang={pack.course.language}
    >
      <div className="ps-6 pe-5 pb-5 pt-4 sm:ps-14">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {typeof index === "number" && typeof total === "number" && (
            <span className="font-mono font-bold text-muted">
              <bdi dir="ltr">
                {index + 1}/{total}
              </bdi>
            </span>
          )}
          {block && <span className="nb-pill text-[11px]">{block.title}</span>}
          <OriginBadge origin={q.origin} isHe={isHe} />
        </div>

        <p id={`q-${q.id}`} className="m-0 mt-3 font-display text-lg font-bold leading-snug text-ink sm:text-xl">
          {q.prompt}
        </p>

        {q.kind === "choice" && (
          <ol className="m-0 mt-4 grid list-none gap-2 p-0" aria-label={L("תשובות", "Answers")}>
            {q.options.map((opt, i) => {
              const isRight = i === q.correct;
              const isMine = i === selected;
              const tone = !decided
                ? "border-ink bg-paper hover:-translate-y-px hover:bg-canvas"
                : isRight
                  ? "border-ink bg-paper"
                  : isMine
                    ? "border-mistake bg-mistake-bg"
                    : "border-lines bg-paper opacity-70";
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    disabled={decided}
                    aria-describedby={decided ? `fb-${q.id}` : undefined}
                    className={`flex w-full items-start gap-3 rounded-lg border-[1.5px] px-3 py-2.5 text-start text-sm font-semibold text-ink transition ${tone}`}
                  >
                    <span
                      aria-hidden
                      className={`grid h-6 w-6 flex-none place-items-center rounded-full border-[1.5px] text-xs font-black ${
                        decided && isRight ? "border-ink bg-lime" : decided && isMine ? "border-mistake text-mistake" : "border-ink"
                      }`}
                    >
                      {decided && isRight ? <Icon name="check" size={14} strokeWidth={2.6} /> : decided && isMine ? <Icon name="cross" size={13} strokeWidth={2.6} /> : letters[i]}
                    </span>
                    <span className="min-w-0 flex-1 pt-0.5">
                      <span className={decided && isRight ? `hl-lime ${quiet ? "" : "hl-sweep"}` : decided && isMine ? "pen-strike" : ""}>{opt}</span>
                    </span>
                    {decided && (isRight || isMine) && (
                      <span className="sr-only">{isRight ? L(" — התשובה הנכונה", " — correct answer") : L(" — התשובה שבחרת", " — your answer")}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        {q.kind === "open" && (
          <div className="mt-4">
            {!revealed ? (
              <button type="button" onClick={() => setRevealed(true)} className="nb-btn nb-btn-primary w-full py-2.5 text-sm">
                {L("כתבתי לעצמי תשובה — הראה את הפתרון", "I wrote my answer — show the solution")}
              </button>
            ) : (
              <div className={`${quiet ? "" : "sheet-in"} rounded-lg border-[1.5px] border-ink bg-canvas p-3 text-sm leading-relaxed text-ink`}>
                <p className="m-0 text-[11px] font-black text-muted">{L("הפתרון", "Solution")}</p>
                <p className="m-0 mt-1">{q.answer}</p>
                {rated === null && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => rate(true)} className="nb-btn nb-btn-lime px-4 py-1.5 text-sm">
                      <Icon name="check" size={15} /> {L("הגעתי לזה", "I got it")}
                    </button>
                    <button type="button" onClick={() => rate(false)} className="nb-btn px-4 py-1.5 text-sm">
                      {L("לא הגעתי", "I didn't")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {decided && (
          <div id={`fb-${q.id}`} role="status" className={`mt-4 ${quiet ? "" : "sheet-in"}`}>
            <p className="m-0 flex items-center gap-2 text-sm font-black">
              {correct ? (
                <span className="hl-lime text-ink">{L("נכון.", "Correct.")}</span>
              ) : (
                <span className="text-mistake">{q.kind === "choice" ? L("לא הפעם.", "Not this time.") : L("סומן לחזרה.", "Marked for review.")}</span>
              )}
            </p>
            {q.kind === "choice" && <p className="m-0 mt-1 text-sm leading-relaxed text-ink">{q.answer}</p>}

            {!correct && trap && (
              <div className="mt-3 rounded-lg border-[1.5px] border-mistake bg-mistake-bg px-3 py-2">
                <p className="m-0 text-[11px] font-black text-mistake">{L("איפה זה בדרך כלל נשבר בנושא הזה", "Where this topic usually breaks")}</p>
                <p className="m-0 mt-0.5 text-sm text-ink">{trap}</p>
              </div>
            )}

            {!correct && eventId && (
              <div className="mt-3" role="group" aria-label={L("סיבת הטעות", "Cause of the mistake")}>
                <p className="m-0 text-xs font-bold text-muted">{L("מה קרה לך? (לא חובה — מכוון את התרגול הבא)", "What happened? (optional — tunes your next practice)")}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {QUICK_CAUSES.map((c) => (
                    <button key={c} type="button" onClick={() => pickCause(c)} aria-pressed={cause === c} className={`nb-pill text-[11px] ${cause === c ? "nb-pill-blue" : ""}`}>
                      {isHe ? ERROR_HE[c] : ERROR_EN[c]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button ref={nextRef} type="button" onClick={onNext} className="nb-btn nb-btn-primary px-5 py-2 text-sm">
                {nextLabel ?? L("הבא", "Next")} <Icon name="arrow" size={16} />
              </button>
              {!correct && showStudyLink && block && (
                <Link href={`/study/${pack.course.id}/${block.id}#visual`} className="nb-btn px-4 py-2 text-sm">
                  <Icon name="book" size={16} /> {L("לחזור להסבר של הנושא", "Back to the explanation")}
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
