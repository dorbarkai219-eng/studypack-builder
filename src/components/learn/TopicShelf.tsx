"use client";

import { useState } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import type { TopicMastery, TopicStatus } from "@/lib/learner/types";
import { questionBlockId } from "@/lib/learner/topics";
import { CONFIDENCE, INSTRUMENT, LAYERS, STATUS, pct, topicAction } from "@/components/learn/status";
import { Icon } from "@/components/ui/Icon";

type Filter = "all" | "todo" | "new" | "done";
const IN: Record<Filter, (s: TopicStatus) => boolean> = {
  all: () => true,
  todo: (s) => s === "weak" || s === "fading" || s === "developing",
  new: (s) => s === "unexplored" || s === "insufficient",
  done: (s) => s === "mastered",
};

/**
 * Material map — every topic as a sheet on the desk, in course order.
 *   index tab colour  = status (same instruments everywhere)
 *   sheets underneath = how much evidence there is (none → 3 layers)
 *   bar + band        = estimated mastery and its 90% range
 * Tapping a topic goes straight to the action it needs (learn / practise /
 * refresh); "details" opens the explanation panel.
 */
export function TopicShelf({
  pack,
  topics,
  onDetails,
  selected,
  focusId,
}: {
  pack: CoursePack;
  topics: TopicMastery[];
  onDetails: (blockId: string) => void;
  selected: string | null;
  /** The topic the orchestrator would open next — the only filled button. */
  focusId?: string | null;
}) {
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const [filter, setFilter] = useState<Filter>("all");
  const order = new Map(pack.blocks.map((b) => [b.id, b.order]));
  const withQ = new Set(pack.quiz.map((q) => questionBlockId(pack, q)).filter(Boolean) as string[]);
  const list = topics.slice().sort((a, b) => (order.get(a.blockId) ?? 0) - (order.get(b.blockId) ?? 0));
  const counts: Record<Filter, number> = {
    all: list.length,
    todo: list.filter((t) => IN.todo(t.status)).length,
    new: list.filter((t) => IN.new(t.status)).length,
    done: list.filter((t) => IN.done(t.status)).length,
  };
  const shown = list.filter((t) => IN[filter](t.status));
  const primary = focusId ?? list.find((t) => t.status === "weak")?.blockId ?? list.find((t) => t.status === "unexplored")?.blockId ?? null;
  const FILTERS: { k: Filter; he: string; en: string }[] = [
    { k: "all", he: "הכל", en: "All" },
    { k: "todo", he: "לחזור עליהם", en: "To revisit" },
    { k: "new", he: "עוד לא נפתחו", en: "Not opened" },
    { k: "done", he: "סגורים", en: "Done" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={L("סינון נושאים", "Filter topics")}>
        {FILTERS.map((f) => (
          <button
            key={f.k}
            type="button"
            onClick={() => setFilter(f.k)}
            aria-pressed={filter === f.k}
            className={`nb-pill text-xs ${filter === f.k ? "bg-ink text-canvas" : ""}`}
          >
            {L(f.he, f.en)} <span className="font-mono opacity-70">{counts[f.k]}</span>
          </button>
        ))}
        <ul className="m-0 ms-auto hidden list-none flex-wrap gap-3 p-0 text-[11px] text-muted md:flex" aria-label={L("מקרא", "Legend")}>
          {(["mastered", "developing", "fading", "weak", "unexplored"] as TopicStatus[]).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span aria-hidden className={`h-3 w-5 rounded-sm border border-ink ${s === "unexplored" ? "border-dashed" : ""}`} style={{ background: INSTRUMENT[s].fill }} />
              {STATUS[s].he}
            </li>
          ))}
        </ul>
      </div>

      {shown.length === 0 ? (
        <p className="m-0 mt-6 text-sm text-muted">{L("אין נושאים בקבוצה הזו כרגע.", "No topics in this group right now.")}</p>
      ) : (
        <ol className="m-0 mt-4 grid list-none gap-x-4 gap-y-6 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((t) => {
            const b = pack.blocks.find((x) => x.id === t.blockId);
            const n = (order.get(t.blockId) ?? 0) as number;
            const act = topicAction(pack.course.id, t, withQ.has(t.blockId));
            const layers = LAYERS[t.confidence];
            const isNew = t.status === "unexplored" || t.status === "insufficient";
            const ins = INSTRUMENT[t.status];
            return (
              <li key={t.blockId} className="relative">
                <div className="flex items-end justify-between">
                  <span
                    className={`tab ${isNew ? "pencil" : ""}`}
                    style={{ ["--tab" as string]: ins.tab, color: t.status === "weak" ? "#fff" : undefined }}
                  >
                    <span className="font-mono">{n}</span> {STATUS[t.status].he}
                  </span>
                  {t.starLevel > 0 && (
                    <span className="pb-0.5 text-xs font-black text-orange" title={L("משקל במבחן", "Exam weight")}>
                      {"★".repeat(t.starLevel)}
                    </span>
                  )}
                </div>
                <div className="relative isolate">
                  {/* evidence = paper layers underneath */}
                  {Array.from({ length: layers }).map((_, k) => (
                    <span
                      key={k}
                      aria-hidden
                      className="absolute inset-0 rounded-[0_12px_12px_12px] border-[1.5px] border-ink bg-paper"
                      style={{ transform: `translate(${(k + 1) * 3}px, ${(k + 1) * 3.5}px)`, zIndex: -1 - k }}
                    />
                  ))}
                  <div
                    className={`relative flex h-full flex-col rounded-[0_12px_12px_12px] border-[1.5px] bg-paper p-4 transition ${isNew ? "pencil" : "border-ink"} ${selected === t.blockId ? "ring-2 ring-navy ring-offset-2 ring-offset-canvas" : ""}`}
                  >
                    {t.blockId === primary && (
                      <span className="margin-note absolute -top-3 end-4 rotate-2 rounded bg-paper px-1.5 text-base leading-none">← מתחילים כאן</span>
                    )}
                    <Link href={act.href} className="group block text-ink no-underline">
                      <h3 className="m-0 font-display text-lg font-black leading-snug">
                        <span className={ins.mark}>{b?.title ?? t.title}</span>
                      </h3>
                      {b?.framing && <p className="m-0 mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{b.framing}</p>}
                    </Link>

                    <div className="mt-3">
                      {t.mastery !== null && !isNew ? (
                        <>
                          <div className="relative h-2.5 rounded-full border border-ink bg-canvas" aria-hidden>
                            <span
                              className="absolute inset-y-0 rounded-full opacity-35"
                              style={{ insetInlineStart: `${(t.low ?? 0) * 100}%`, width: `${Math.max(2, ((t.high ?? 0) - (t.low ?? 0)) * 100)}%`, background: ins.fill }}
                            />
                            <span className="absolute inset-y-0 start-0 rounded-full" style={{ width: `${t.mastery * 100}%`, background: ins.fill }} />
                          </div>
                          <p className="m-0 mt-1 text-[11px] text-muted">
                            <bdi dir="ltr" className="font-mono font-bold text-ink">{pct(t.mastery)}</bdi>{" "}
                            <bdi dir="ltr" className="font-mono">
                              ({pct(t.low)}–{pct(t.high)})
                            </bdi>{" "}
                            · {CONFIDENCE[t.confidence].he} · {t.attempts} {L("תשובות", "answers")}
                          </p>
                        </>
                      ) : (
                        <p className="m-0 text-[11px] text-muted">{t.attempts > 0 ? L(`${t.attempts} תשובות — עוד מעט מדי להערכה`, `${t.attempts} answers — too few for an estimate`) : L("עוד לא נפתח", "Not opened yet")}</p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center gap-2 pt-1">
                      <Link href={act.href} className={`nb-btn flex-1 px-3 py-1.5 text-xs ${t.blockId === primary ? "nb-btn-primary" : ""}`}>
                        {L(act.he, act.en)} <Icon name="arrow" size={14} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => onDetails(t.blockId)}
                        aria-pressed={selected === t.blockId}
                        className="nb-btn px-2.5 py-1.5 text-xs"
                        aria-label={L(`פרטים על ${b?.title ?? t.title}`, `Details for ${b?.title ?? t.title}`)}
                      >
                        {L("פרטים", "Details")}
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
