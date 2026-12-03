"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView } from "@/lib/learner/view";
import { sortedBlocks } from "@/lib/learner/topics";
import { useLearner } from "@/components/learn/useLearner";
import { INSTRUMENT, STATUS, pct } from "@/components/learn/status";
import { Icon } from "@/components/ui/Icon";
import { UniverseMini } from "@/components/universe/UniverseMini";

/**
 * The home screen's focal point: one course laid out on a desk mat.
 *   the notebook   = the course; its index tabs are the topics, coloured by
 *                    the same instruments as the material map
 *   the calendar   = days to the exam (the student's own date if set)
 *   the sticky     = the one next step from the orchestrator, with why
 * Everything comes from this device's learning log — never synthetic data.
 * A student with no answers gets an honest start state, not a fake demo.
 */
export function StudyDesk({ pack }: { pack: CoursePack }) {
  const id = pack.course.id;
  const snap = useLearner(id);
  const view = useMemo(() => (snap ? computeLearnerView(pack, snap.state, snap.now) : null), [pack, snap]);
  const blocks = useMemo(() => sortedBlocks(pack), [pack]);
  // A synthetic demo someone loaded in the Learning Center is not "your" progress.
  const real = view && !view.synthetic ? view : null;
  const started = !!real && real.totalEvents > 0;
  const byId = new Map((real?.topics ?? []).map((t) => [t.blockId, t]));
  const opened = (real?.topics ?? []).filter((t) => t.status !== "unexplored").length;
  const mastered = (real?.topics ?? []).filter((t) => t.status === "mastered").length;
  const next = real?.actions[0];
  const days = view?.daysLeft ?? null;
  const date = view?.examDate ?? pack.course.examDate;
  const [y, m, d] = date.split("-");

  return (
    <div className="relative rounded-[22px] border-[1.5px] border-ink bg-blotter p-4 text-blotter-ink shadow-[0_24px_40px_-24px_rgb(0_0_0/0.6)] sm:p-6">
      {/* stitched edge of the desk mat */}
      <div aria-hidden className="pointer-events-none absolute inset-2 rounded-[16px] border border-dashed border-blotter-ink/20" />

      {/* the course as a 3D world, sitting on the mat */}
      <div className="relative mb-5">
        <UniverseMini pack={pack} source="auto" className="aspect-[16/9]" />
      </div>

      <div className="relative grid gap-5 sm:grid-cols-[1fr_150px]">
        {/* the notebook = the course */}
        <div className="relative isolate min-w-0">
          <span aria-hidden className="absolute inset-0 -z-10 translate-x-[6px] translate-y-[7px] rounded-[4px_14px_14px_4px] border-[1.5px] border-ink bg-[#e9e2cf]" />
          <div className="relative flex min-h-[250px] rounded-[4px_14px_14px_4px] border-[1.5px] border-ink bg-paper text-ink">
            {/* spine */}
            <div aria-hidden className="w-4 flex-none rounded-s-[3px] border-e-[1.5px] border-ink bg-navy" />
            <div className="min-w-0 flex-1 p-4 sm:p-5">
              <p className="m-0 text-[11px] font-bold text-muted">{started ? "הקורס שאתה באמצע" : "קורס לדוגמה — פתוח לכולם"}</p>
              <h2 className="m-0 mt-1 text-2xl font-black leading-tight">{pack.course.title}</h2>
              <p className="m-0 mt-2 text-sm text-muted">
                {started ? (
                  <>
                    {opened} מתוך {blocks.length} נושאים נפתחו · <span className="hl-lime text-ink">{mastered} סגורים</span>
                  </>
                ) : (
                  <>
                    {blocks.length} נושאים · {pack.quiz.length} שאלות · עוד לא ענית על אף אחת
                  </>
                )}
              </p>

              {/* index tabs = topics */}
              <ol className="m-0 mt-4 flex list-none flex-wrap gap-1 p-0" aria-label="נושאי הקורס">
                {blocks.map((b, i) => {
                  const st = byId.get(b.id)?.status ?? "unexplored";
                  return (
                    <li key={b.id}>
                      <Link
                        href={`/study/${id}/${b.id}`}
                        title={`${b.title} · ${STATUS[st].he}`}
                        className={`grid h-8 min-w-8 place-items-center rounded-t-md border-[1.5px] border-b-0 px-1.5 font-mono text-xs font-bold text-ink hover:-translate-y-0.5 ${st === "unexplored" || st === "insufficient" ? "pencil bg-paper" : "border-ink"}`}
                        style={st === "unexplored" || st === "insufficient" ? undefined : { background: INSTRUMENT[st].tab, color: st === "weak" ? "#fff" : undefined }}
                      >
                        {i + 1}
                        <span className="sr-only">
                          {" "}
                          {b.title} · {STATUS[st].he}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
              <div aria-hidden className="h-[1.5px] bg-ink" />

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Link href={started && next ? next.href : `/quiz/${id}?mode=diagnostic`} className="nb-btn nb-btn-primary px-4 py-2 text-sm">
                  {started ? "להמשיך מאיפה שעצרתי" : "להתחיל: 8 שאלות ונדע איפה אני"} <Icon name="arrow" size={16} />
                </Link>
                <Link href={`/learn/${id}`} className="nb-btn px-3 py-2 text-sm">
                  <Icon name="map" size={16} /> מפת החומר
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* calendar + sticky */}
        <div className="grid content-start gap-5">
          <div className="overflow-hidden rounded-lg border-[1.5px] border-ink bg-paper text-center text-ink shadow-[0_10px_16px_-12px_rgb(0_0_0/0.6)]">
            <div className="bg-mistake py-1 text-[11px] font-black text-white">ימים למבחן</div>
            <div aria-hidden className="flex justify-center gap-3 border-b border-dashed border-lines py-0.5">
              {[0, 1, 2, 3].map((k) => (
                <span key={k} className="h-1.5 w-1.5 rounded-full bg-canvas ring-1 ring-ink/30" />
              ))}
            </div>
            <p className="m-0 py-2 font-display text-5xl font-black leading-none">
              <bdi dir="ltr">{days === null ? "—" : days >= 0 ? days : "0"}</bdi>
            </p>
            <p className="m-0 pb-2 text-[11px] font-bold text-muted">
              {days !== null && days < 0 ? "התאריך עבר — לעדכן במפה" : <bdi dir="ltr">{`${d}.${m}.${y}`}</bdi>}
            </p>
          </div>

          {started && next ? (
            <Link href={next.href} className="sticky-note block p-3 text-start no-underline">
              <span className="block text-[10px] font-black text-[#5a574b]">הצעד הבא</span>
              <span className="mt-0.5 block font-display text-[0.95rem] font-black leading-tight">{next.title.he}</span>
              <span className="mt-1 block text-[11px] leading-snug text-[#3d3b33]">~{next.minutes} דק׳</span>
            </Link>
          ) : (
            <div className="sticky-note p-3">
              <span className="block text-[10px] font-black text-[#5a574b]">איך זה עובד</span>
              <span className="mt-0.5 block font-hand text-lg leading-tight text-[#2443d6]">עונים → המפה נצבעת → יודעים מה לפתוח</span>
            </div>
          )}
        </div>
      </div>

      {real && real.readiness.index !== null ? (
        <p className="relative m-0 mt-4 text-xs text-blotter-ink/80">
          מדד מוכנות {real.readiness.state === "preliminary" ? "ראשוני" : ""}: <bdi dir="ltr" className="font-mono font-bold text-blotter-ink">{pct(real.readiness.index)}</bdi> · מחושב מ-{real.readiness.answers} תשובות
        </p>
      ) : started ? (
        <p className="relative m-0 mt-4 text-xs text-blotter-ink/80">עוד {real?.readiness.answersNeeded} תשובות עד מדד מוכנות ראשון — לפני זה כל מספר היה ניחוש.</p>
      ) : null}
    </div>
  );
}
