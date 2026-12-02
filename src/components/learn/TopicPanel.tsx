"use client";

import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { ERROR_EN, ERROR_HE, type NextAction } from "@/lib/learner/plan";
import { questionBlockId } from "@/lib/learner/topics";
import type { TopicMastery } from "@/lib/learner/types";
import { Ltr } from "@/components/cheatsheet/Ltr";
import { CONFIDENCE, STATUS, pct } from "@/components/learn/status";

/**
 * Topic drill-down (spec §6 "click a topic"): explanation, sources,
 * formulas, estimated mastery WITH its uncertainty, what was measured vs.
 * estimated, past errors, and the recommended next step.
 */
export function TopicPanel({
  pack,
  topic,
  actions,
  isHe,
  onClose,
}: {
  pack: CoursePack;
  topic: TopicMastery;
  actions: NextAction[];
  isHe: boolean;
  onClose: () => void;
}) {
  const block = pack.blocks.find((b) => b.id === topic.blockId);
  if (!block) return null;
  const st = STATUS[topic.status];
  const action = actions.find((a) => a.blockId === topic.blockId);
  const qCount = pack.quiz.filter((q) => questionBlockId(pack, q) === block.id).length;
  const sources = [
    ...new Set(
      [...block.concepts, ...block.formulas, ...block.examples]
        .map((x) => x.sourceRef)
        .filter((x): x is string => !!x),
    ),
  ];
  const errors = Object.entries(topic.errorCounts).sort((a, b) => b[1] - a[1]);
  const prereqTitle = (id: string) => pack.blocks.find((b) => b.id === id)?.title ?? id;
  const judged = topic.status !== "unexplored" && topic.status !== "insufficient";

  return (
    <aside className="nb-card animate-fade-in-up p-5" aria-live="polite" aria-label={block.title}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="m-0 text-[11px] font-black uppercase tracking-wider text-muted">
            {isHe ? "נושא" : "Topic"} {block.id} {block.starLevel ? "★".repeat(block.starLevel) : ""}
          </p>
          <h3 className="m-0 mt-1 text-lg font-black leading-tight text-ink">{block.title}</h3>
        </div>
        <button type="button" onClick={onClose} className="nb-btn px-2 py-0.5 text-xs" aria-label={isHe ? "סגור" : "Close"}>
          ✕
        </button>
      </div>

      <p className="m-0 mt-2 text-sm leading-relaxed text-ink">{block.framing}</p>

      {/* measured vs estimated */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="nb-card-sm p-3">
          <p className="m-0 text-[11px] font-black text-muted">{isHe ? "הערכת שליטה" : "Estimated mastery"}</p>
          <p className="m-0 mt-1 flex items-baseline gap-2">
            <span className="nb-numeral text-3xl" style={{ color: st.stroke }}>
              {judged ? pct(topic.mastery) : "—"}
            </span>
            <span className="text-xs font-bold" style={{ color: st.stroke }}>{isHe ? st.he : st.en}</span>
          </p>
          <p className="m-0 mt-1 text-[11px] text-muted">
            {judged
              ? isHe
                ? `טווח סביר \u2066${pct(topic.low)}–${pct(topic.high)}\u2069 · ${CONFIDENCE[topic.confidence].he}`
                : `plausible ${pct(topic.low)}–${pct(topic.high)} · ${CONFIDENCE[topic.confidence].en}`
              : isHe
                ? "לא מספיק נתונים כדי להעריך. לא מציגים מספר בלי בסיס."
                : "Not enough data to estimate — no number without a basis."}
          </p>
        </div>
        <div className="nb-card-sm p-3 text-xs">
          <p className="m-0 text-[11px] font-black text-muted">{isHe ? "מה נמדד בפועל" : "Measured"}</p>
          <ul className="m-0 mt-1 list-none space-y-0.5 p-0 text-ink">
            <li>{isHe ? "ניסיונות" : "Attempts"}: <b>{topic.attempts}</b> · {isHe ? "נכונים" : "correct"}: <b>{topic.correct}</b></li>
            <li>{isHe ? "שאלות חדשות" : "First-time questions"}: <b>{topic.novelAttempts}</b>{topic.novelAccuracy !== null ? ` · ${pct(topic.novelAccuracy)}` : ""}</li>
            <li>{isHe ? "תחת שעון" : "Timed"}: <b>{pct(topic.timedAccuracy)}</b></li>
            <li>{isHe ? "זמן ממוצע לשאלה" : "Avg time"}: <b>{topic.avgDurationMs ? `${Math.round(topic.avgDurationMs / 1000)} ${isHe ? "שנ׳" : "s"}` : "—"}</b></li>
            <li>
              {isHe ? "זכירה היום (הערכה)" : "Recall today (estimate)"}: <b>{pct(topic.predictedRecall)}</b>
            </li>
          </ul>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="mt-3">
          <p className="m-0 text-[11px] font-black text-muted">{isHe ? "טעויות שתויגו" : "Tagged mistakes"}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {errors.map(([k, v]) => (
              <span key={k} className="nb-pill text-[11px]">
                {isHe ? ERROR_HE[k] ?? k : ERROR_EN[k] ?? k} ×{v}
              </span>
            ))}
          </div>
        </div>
      )}

      {block.formulas.length > 0 && (
        <div className="mt-3">
          <p className="m-0 text-[11px] font-black text-muted">{isHe ? "נוסחאות" : "Formulas"}</p>
          <ul className="m-0 mt-1 list-none space-y-1 p-0">
            {block.formulas.slice(0, 3).map((f, i) => (
              <li key={i} className="rounded-lg bg-formula-bg px-2 py-1 text-xs text-formula-ink">
                <Ltr>{f.latexOrText}</Ltr>
              </li>
            ))}
          </ul>
        </div>
      )}

      {block.prerequisites.length > 0 && (
        <div className="mt-3">
          <p className="m-0 text-[11px] font-black text-muted">{isHe ? "נשען על" : "Builds on"}</p>
          <ul className="m-0 mt-1 list-none space-y-0.5 p-0 text-xs text-ink">
            {block.prerequisites.map((p) => (
              <li key={p.blockId}>
                {prereqTitle(p.blockId)}{" "}
                <span className="font-bold text-muted">
                  [{p.status === "verified" ? (isHe ? "מאומת" : "verified") : p.status === "inferred" ? (isHe ? "מוסק" : "inferred") : isHe ? "פתוח" : "open"}]
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {sources.length > 0 && (
        <p className="m-0 mt-3 text-[11px] text-muted">
          {isHe ? "מקורות: " : "Sources: "}
          {sources.slice(0, 6).join(" · ")}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {action && (
          <Link href={action.href} className="nb-btn nb-btn-primary px-3 py-1.5 text-xs">
            {isHe ? action.title.he : action.title.en} ←
          </Link>
        )}
        {qCount > 0 && !action?.href.includes(`block=${block.id}`) && (
          <Link href={`/quiz/${pack.course.id}?block=${block.id}`} className="nb-btn px-3 py-1.5 text-xs">
            {isHe ? `${qCount} שאלות בנושא` : `${qCount} questions`}
          </Link>
        )}
        <Link href={`/flashcards/${pack.course.id}?block=${block.id}`} className="nb-btn px-3 py-1.5 text-xs">
          {isHe ? "כרטיסיות בנושא" : "Topic flashcards"}
        </Link>
        <Link href={`/cheatsheet/${pack.course.id}`} className="nb-btn px-3 py-1.5 text-xs">
          {isHe ? "דף נוסחאות" : "Cheat sheet"}
        </Link>
      </div>
    </aside>
  );
}
