"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { CoursePack, QuizQuestion } from "@/lib/coursepack/schema";
import { questionBlockId } from "@/lib/learner/topics";
import { openJournal } from "@/lib/learner/journal";
import { QuestionCard, type AnswerResult } from "@/components/practice/QuestionCard";
import { PracticeSummary } from "@/components/practice/PracticeSummary";
import { Icon } from "@/components/ui/Icon";

/**
 * Pick the session's questions from the URL (read client-side so the page
 * stays statically generated):
 *   ?block=C          → only questions that assess block C (targeted practice)
 *   ?mode=diagnostic  → up to 8, interleaved across topics, unseen first
 */
function selectQuestions(pack: CoursePack, search: string): { qs: QuizQuestion[]; label: string | null } {
  const params = new URLSearchParams(search);
  const block = params.get("block");
  const mode = params.get("mode");
  const isHe = pack.course.outputLanguage === "he";
  if (block) {
    const qs = pack.quiz.filter((q) => questionBlockId(pack, q) === block);
    const title = pack.blocks.find((b) => b.id === block)?.title ?? block;
    if (qs.length) return { qs, label: `${isHe ? "תרגול ממוקד" : "Targeted"} · ${title}` };
  }
  if (mode === "diagnostic") {
    const seen = openJournal(pack).seenItems(); // the demo never counts as "seen"
    const groups = new Map<string, QuizQuestion[]>();
    for (const q of pack.quiz) {
      const k = questionBlockId(pack, q) ?? q.topic ?? "_";
      const arr = groups.get(k) ?? [];
      arr.push(q);
      groups.set(k, arr);
    }
    for (const arr of groups.values()) arr.sort((a, b) => Number(seen.has(a.id)) - Number(seen.has(b.id)));
    const out: QuizQuestion[] = [];
    const lists = [...groups.values()];
    for (let round = 0; out.length < 8 && lists.some((l) => l.length > round); round++)
      for (const l of lists) if (l[round] && out.length < 8) out.push(l[round]);
    return { qs: out, label: isHe ? "אבחון פתיחה · שאלות מעורבות" : "Diagnostic · mixed questions" };
  }
  return { qs: pack.quiz, label: null };
}

/**
 * QuizView — practice on exam paper. One question at a time on a ruled
 * sheet; every answer lands in the learner log (QuestionCard), and the
 * session ends in a per-topic picture with direct ways back into practice
 * (PracticeSummary). Question selection comes from the URL (see above).
 */
export function QuizView({ pack }: { pack: CoursePack }) {
  const dir = pack.course.direction;
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const [questions, setQuestions] = useState<QuizQuestion[]>(pack.quiz);
  const [sessionLabel, setSessionLabel] = useState<string | null>(null);
  const [i, setI] = useState(0);
  const [results, setResults] = useState<AnswerResult[]>([]);
  const [finished, setFinished] = useState(false);
  const [run, setRun] = useState(0);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const { qs, label } = selectQuestions(pack, window.location.search);
    setQuestions(qs);
    setSessionLabel(label);
  }, [pack]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const total = questions.length;
  const q = questions[Math.min(i, Math.max(0, total - 1))];
  const done = finished ? total : i;
  const right = results.filter((r) => r.correct).length;

  function next() {
    if (i + 1 >= total) setFinished(true);
    else setI((n) => n + 1);
  }
  function restart() {
    setI(0);
    setResults([]);
    setFinished(false);
    setRun((n) => n + 1);
  }

  return (
    <div dir={dir} lang={pack.course.language} className="desk flex min-h-dvh flex-col">
      <header className="sticky top-0 z-10 border-b-[1.5px] border-ink bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-nowrap items-center gap-3 overflow-x-auto whitespace-nowrap px-4 py-2">
          <Link href={`/learn/${pack.course.id}`} className="shrink-0 text-muted hover:text-ink" aria-label={L("חזרה למפת החומר", "Back to the material map")}>
            <Icon name="map" size={20} />
          </Link>
          <div className="me-auto min-w-0 shrink-0">
            <h1 className="m-0 text-base font-black leading-tight text-ink">{sessionLabel ?? L("תרגול", "Practice")}</h1>
            <p className="m-0 text-xs text-muted">{pack.course.title}</p>
          </div>
          {total > 0 && !finished && (
            <span className="shrink-0 font-mono text-xs font-bold text-ink">
              <bdi dir="ltr">
                {right}/{results.length} ✓
              </bdi>
            </span>
          )}
          <Link href={`/cheatsheet/${pack.course.id}`} className="nb-btn shrink-0 px-2.5 py-1 text-xs">
            <Icon name="formula" size={14} /> {L("דף נוסחאות", "Cheat sheet")}
          </Link>
        </div>
        {total > 0 && (
          <ol className="mx-auto flex max-w-3xl list-none gap-1 px-4 pb-2" aria-label={L("התקדמות", "Progress")}>
            {questions.map((x, k) => {
              const r = results.find((y) => y.qid === x.id);
              return (
                <li
                  key={x.id}
                  className={`h-1.5 flex-1 rounded-full ${r ? (r.correct ? "bg-lime ring-1 ring-ink" : "bg-mistake") : k === done ? "bg-ink" : "bg-lines"}`}
                  aria-label={r ? (r.correct ? L("נכון", "correct") : L("שגוי", "wrong")) : k === done ? L("השאלה הנוכחית", "current question") : L("עוד לא נענתה", "not answered")}
                />
              );
            })}
          </ol>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8">
        {total === 0 ? (
          <PracticeSummary pack={pack} results={[]} />
        ) : finished ? (
          <PracticeSummary pack={pack} results={results} onRestart={restart} />
        ) : (
          <QuestionCard
            key={`${run}-${q.id}`}
            pack={pack}
            q={q}
            index={i}
            total={total}
            onAnswered={(r) => setResults((rs) => [...rs, r])}
            onNext={next}
            nextLabel={i + 1 >= total ? L("לסיכום", "To the summary") : undefined}
          />
        )}
      </main>
    </div>
  );
}
