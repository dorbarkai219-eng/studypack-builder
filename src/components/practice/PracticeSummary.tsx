"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView } from "@/lib/learner/view";
import { useLearner } from "@/components/learn/useLearner";
import { INSTRUMENT, STATUS, pct } from "@/components/learn/status";
import { Icon } from "@/components/ui/Icon";
import type { AnswerResult } from "@/components/practice/QuestionCard";

/**
 * The end of a practice session as one picture: a graded sheet per topic
 * (✓ and ✗ marks in the order they happened), what the learner model now
 * thinks of each topic, and one-tap ways back into exactly the practice
 * that's needed. Built only from this session's answers + the event log.
 */
export function PracticeSummary({
  pack,
  results,
  onRestart,
}: {
  pack: CoursePack;
  results: AnswerResult[];
  onRestart?: () => void;
}) {
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const id = pack.course.id;
  const snap = useLearner(id);
  const view = useMemo(() => (snap ? computeLearnerView(pack, snap.state, snap.now) : null), [pack, snap]);

  const rows = useMemo(() => {
    const m = new Map<string, AnswerResult[]>();
    for (const r of results) {
      const k = r.blockId ?? "_";
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()]
      .map(([blockId, rs]) => {
        const b = pack.blocks.find((x) => x.id === blockId);
        const t = view?.topics.find((x) => x.blockId === blockId);
        const ok = rs.filter((r) => r.correct).length;
        return { blockId, title: b?.title ?? L("כללי", "General"), rs, ok, rate: ok / rs.length, t };
      })
      .sort((a, b) => a.rate - b.rate);
  }, [results, pack, view]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = results.length;
  const right = results.filter((r) => r.correct).length;

  if (total === 0) {
    return (
      <section className="sheet sheet-in mx-auto w-full max-w-xl p-8 text-center">
        <Icon name="pencil" size={34} className="mx-auto text-graphite" />
        <h2 className="m-0 mt-3 text-2xl font-black text-ink">{L("עוד אין מה לסכם", "Nothing to summarise yet")}</h2>
        <p className="m-0 mt-2 text-sm text-muted">
          {L("ענו על שאלה אחת לפחות — והסיכום יראה איפה הצלחתם ומה לתרגל עכשיו.", "Answer at least one question and the summary will show what to practise next.")}
        </p>
        <Link href={`/quiz/${id}?mode=diagnostic`} className="nb-btn nb-btn-primary mt-5 px-5 py-2 text-sm">
          {L("להתחיל באבחון קצר", "Start a short diagnostic")} <Icon name="arrow" size={16} />
        </Link>
      </section>
    );
  }

  const strong = rows.filter((r) => r.rate >= 0.75 && r.blockId !== "_");
  const weak = rows.filter((r) => r.rate < 0.5 && r.blockId !== "_");
  const next = view?.actions[0];
  const R = 46;
  const C = 2 * Math.PI * R;

  return (
    <section className="mx-auto w-full max-w-3xl sheet-in" aria-labelledby="sum-h">
      <div className="sheet overflow-hidden">
        <div className="grid gap-6 p-6 sm:grid-cols-[140px_1fr] sm:p-8">
          <div className="mx-auto grid place-items-center">
            <svg width="132" height="132" viewBox="0 0 120 120" role="img" aria-label={L(`${right} מתוך ${total} נכונות`, `${right} of ${total} correct`)}>
              <circle cx="60" cy="60" r={R} fill="none" stroke="var(--color-lines)" strokeWidth="12" />
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke="var(--color-lime)"
                strokeWidth="12"
                transform="rotate(-90 60 60)"
                className="ring-draw"
                style={{ strokeDasharray: `${(right / total) * C} ${C}`, ["--len" as string]: `${(right / total) * C}` }}
              />
              <text x="60" y="58" textAnchor="middle" fontSize="28" fontWeight="900" fill="var(--color-ink)" fontFamily="var(--font-display)">
                {right}/{total}
              </text>
              <text x="60" y="78" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--color-muted)">
                {L("נכונות", "correct")}
              </text>
            </svg>
          </div>
          <div>
            <h2 id="sum-h" className="m-0 text-2xl font-black text-ink sm:text-3xl">
              {L("סיכום התרגול", "Practice summary")}
            </h2>
            <ul className="m-0 mt-3 grid list-none gap-1.5 p-0 text-sm text-ink">
              <li>
                <span className="font-bold">{L("הלך טוב: ", "Went well: ")}</span>
                {strong.length ? strong.map((r) => <span key={r.blockId} className="hl-lime me-1">{r.title}</span>) : <span className="text-muted">{L("עוד אין נושא שסגרת בסשן הזה", "no topic closed in this session yet")}</span>}
              </li>
              <li>
                <span className="font-bold">{L("כדאי לחזור: ", "Worth revisiting: ")}</span>
                {weak.length ? weak.map((r) => <span key={r.blockId} className="pen-underline me-1.5">{r.title}</span>) : <span className="text-muted">{L("אין נושא שנפלת בו ברוב השאלות", "no topic where you missed most questions")}</span>}
              </li>
            </ul>
            {next && (
              <Link href={next.href} className="sticky-note mt-4 block max-w-md p-3.5 no-underline">
                <span className="block text-[11px] font-black text-[#5a574b]">{L("מה עכשיו", "What now")}</span>
                <span className="block font-display text-lg font-black leading-tight">{L(next.title.he, next.title.en)}</span>
                <span className="mt-1 block text-xs">{L(next.why.he, next.why.en)}</span>
                <span className="mt-2 inline-flex items-center gap-1 text-sm font-black text-[#2443d6]">
                  {L("לפתוח", "Open")} · ~{next.minutes} {L("דק׳", "min")} <Icon name="arrow" size={15} />
                </span>
              </Link>
            )}
          </div>
        </div>

        <ol className="m-0 list-none divide-y divide-lines border-t-[1.5px] border-ink p-0" aria-label={L("לפי נושא", "By topic")}>
          {rows.map((r) => {
            const st = r.t?.status ?? "unexplored";
            return (
              <li key={r.blockId} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[1fr_auto_auto] sm:px-8">
                <div className="min-w-0">
                  <p className="m-0 flex items-center gap-2 text-sm font-black text-ink">
                    <span aria-hidden className="h-3 w-3 flex-none rounded-sm border border-ink" style={{ background: INSTRUMENT[st].fill }} />
                    <span className="truncate">{r.title}</span>
                  </p>
                  <p className="m-0 mt-0.5 text-xs text-muted">
                    {L("עכשיו: ", "Now: ")}
                    {STATUS[st].he}
                    {r.t && r.t.mastery !== null && st !== "insufficient" && st !== "unexplored" && (
                      <>
                        {" · "}
                        <bdi dir="ltr">{pct(r.t.mastery)}</bdi>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1" aria-label={L(`${r.ok} מתוך ${r.rs.length}`, `${r.ok} of ${r.rs.length}`)}>
                  {r.rs.map((x, i) => (
                    <span
                      key={i}
                      aria-hidden
                      className={`grid h-6 w-6 place-items-center rounded-full border-[1.5px] ${x.correct ? "border-ink bg-lime text-ink" : "border-mistake text-mistake"}`}
                    >
                      <Icon name={x.correct ? "check" : "cross"} size={12} strokeWidth={2.8} />
                    </span>
                  ))}
                </div>
                {r.blockId !== "_" && (
                  <div className="flex gap-1.5">
                    <Link href={`/quiz/${id}?block=${r.blockId}`} className="nb-btn px-3 py-1 text-xs">
                      <Icon name="pencil" size={14} /> {L("לתרגל", "Practise")}
                    </Link>
                    {r.rate < 1 && (
                      <Link href={`/study/${id}/${r.blockId}`} className="nb-btn px-3 py-1 text-xs">
                        <Icon name="book" size={14} /> {L("להסבר", "Explain")}
                      </Link>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {onRestart && (
          <button type="button" onClick={onRestart} className="nb-btn px-4 py-2 text-sm">
            <Icon name="redo" size={15} /> {L("שוב את אותן שאלות", "Same questions again")}
          </button>
        )}
        <Link href={`/learn/${id}`} className="nb-btn nb-btn-lime px-4 py-2 text-sm">
          <Icon name="map" size={15} /> {L("למפת החומר", "To the material map")}
        </Link>
      </div>
    </section>
  );
}
