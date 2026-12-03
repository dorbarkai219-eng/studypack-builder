"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView } from "@/lib/learner/view";
import { replaceEvents, resetLearner, saveSettings } from "@/lib/learner/store";
import { syntheticEvents } from "@/lib/learner/synthetic";
import type { NextAction } from "@/lib/learner/plan";
import type { Readiness } from "@/lib/learner/readiness";
import { useLearner } from "@/components/learn/useLearner";
import { LearningTunnel } from "@/components/learn/LearningTunnel";
import { TopicShelf } from "@/components/learn/TopicShelf";
import { UniverseMini } from "@/components/universe/UniverseMini";
import { Icon } from "@/components/ui/Icon";
import { KnowledgeMountain } from "@/components/learn/KnowledgeMountain";
import { TopicPanel } from "@/components/learn/TopicPanel";
import { pct } from "@/components/learn/status";

/**
 * Learning Center — the student's home for one course. Built to pass the
 * 30-second test (spec §7/§22): where am I, what do I know, what's
 * missing, what do I do today, is my plan realistic. Every number on this
 * page is derived from the event log; nothing is decorative.
 */
export function LearnCenter({ pack }: { pack: CoursePack }) {
  const isHe = pack.course.outputLanguage === "he";
  const isRtl = pack.course.direction === "rtl";
  const snap = useLearner(pack.course.id);
  const view = useMemo(
    () => (snap ? computeLearnerView(pack, snap.state, snap.now) : null),
    [pack, snap],
  );
  const [selected, setSelected] = useState<string | null>(null);
  const drawer = useRef<HTMLDivElement>(null);
  // Topic details drawer: focus moves in, Escape closes, focus returns.
  useEffect(() => {
    if (!selected) return;
    const back = document.activeElement as HTMLElement | null;
    drawer.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [selected]);
  const L = (he: string, en: string) => (isHe ? he : en);

  if (!snap || !view) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
        <div className="nb-card h-48 animate-pulse" />
      </main>
    );
  }
  const topic = selected ? view.topics.find((t) => t.blockId === selected) ?? null : null;
  const [first, ...rest] = view.actions;
  const id = pack.course.id;
  const hasBlocks = pack.blocks.length > 0;

  return (
    <div dir={pack.course.direction} lang={pack.course.language} className="desk min-h-dvh">
      {/* toolbar */}
      <div className="sticky top-0 z-20 flex flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap border-b-[1.5px] border-ink bg-canvas/95 px-4 py-2 backdrop-blur">
        <Link href="/" className="shrink-0 text-sm text-muted hover:text-ink" aria-label={L("חזרה לדף הבית", "Back home")}>
          {isRtl ? "→" : "←"}
        </Link>
        <div className="me-auto shrink-0">
          <h1 className="m-0 text-sm font-black text-navy">{L("מרכז הלמידה", "Learning center")} · {pack.course.title}</h1>
          <p className="m-0 text-xs text-muted">
            {view.daysLeft >= 0
              ? L(`${view.daysLeft} ימים למבחן (${view.examDate})`, `${view.daysLeft} days to the exam (${view.examDate})`)
              : L(`תאריך המבחן (${view.examDate}) עבר`, `Exam date (${view.examDate}) has passed`)}
          </p>
        </div>
        {hasBlocks && (
          <Link href={`/universe/${id}`} className="nb-btn nb-btn-lime shrink-0 px-2.5 py-1 text-xs">
            {L("עולם הידע · תלת־ממד", "Knowledge universe · 3D")}
          </Link>
        )}
        {pack.quiz.length > 0 && (
          <Link href={`/arena/${id}`} className="nb-btn nb-btn-ink shrink-0 px-2.5 py-1 text-xs">
            {L("חדר המבחנים", "Exam arena")}
          </Link>
        )}
        {pack.quiz.length > 0 && (
          <Link href={`/quiz/${id}`} className="nb-btn shrink-0 px-2.5 py-1 text-xs">{L("בוחן", "Quiz")}</Link>
        )}
        <Link href={`/flashcards/${id}`} className="nb-btn shrink-0 px-2.5 py-1 text-xs">{L("כרטיסיות", "Cards")}</Link>
        <Link href={`/plan/${id}`} className="nb-btn shrink-0 px-2.5 py-1 text-xs">{L("תכנית יומית", "Daily plan")}</Link>
        <Link href={`/cheatsheet/${id}`} className="nb-btn shrink-0 px-2.5 py-1 text-xs">{L("דף נוסחאות", "Cheat sheet")}</Link>
      </div>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {view.synthetic && (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-dashed border-example bg-example-bg px-4 py-2 text-sm">
            <span className="font-bold text-ink">
              {L("מוצגים נתוני הדגמה סינתטיים — סטודנט מדומה, לא ביצועים אמיתיים.", "Showing SYNTHETIC demo data — a simulated student, not real performance.")}
            </span>
            <button type="button" className="nb-btn px-3 py-1 text-xs" onClick={() => resetLearner(id)}>
              {L("נקה והתחל באמת", "Clear and start for real")}
            </button>
          </div>
        )}

        {/* ── Row 1: today's answer + readiness ───────────────────────── */}
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="nb-hero-dark p-6 sm:p-7 lg:col-span-2" aria-labelledby="now-h">
            <p id="now-h" className="m-0 text-xs font-bold uppercase tracking-wider text-lime">
              {L("מה הדבר הכי נכון עבורי ללמוד עכשיו, ולמה?", "What's the best thing to study right now — and why?")}
            </p>
            {first ? (
              <>
                <h2 className="m-0 mt-2 text-2xl font-black leading-tight sm:text-3xl">{L(first.title.he, first.title.en)}</h2>
                <p className="m-0 mt-2 max-w-2xl text-sm leading-relaxed text-blotter-ink/80">{L(first.why.he, first.why.en)}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link href={first.href} className="nb-btn nb-btn-lime px-5 py-2 text-sm">
                    {L("מתחילים", "Start")} · ~{first.minutes} {L("דק׳", "min")} <Icon name="arrow" size={16} />
                  </Link>
                  {view.totalEvents === 0 && hasBlocks && (
                    <button
                      type="button"
                      onClick={() => {
                        // A demo needs a future exam date for the tunnel/plan to mean anything.
                        if (view.daysLeft < 0) {
                          const d = new Date(Date.now() + 21 * 86_400_000);
                          saveSettings(id, { examDate: d.toISOString().slice(0, 10) });
                        }
                        replaceEvents(id, syntheticEvents(pack, Date.now()));
                      }}
                      className="rounded-lg border-[1.5px] border-blotter-ink/40 px-3 py-1.5 text-xs font-bold text-blotter-ink hover:bg-blotter-ink/10"
                    >
                      {L("הצג הדגמה עם סטודנט סינתטי", "Show a demo with a synthetic student")}
                    </button>
                  )}
                </div>
                {rest.length > 0 && (
                  <ul className="m-0 mt-5 grid list-none gap-2 p-0 sm:grid-cols-2">
                    {rest.slice(0, 2).map((a) => (
                      <AltAction key={`${a.kind}-${a.blockId}`} a={a} isHe={isHe} />
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="m-0 mt-2 text-lg font-black">{L("אין פעולה מומלצת — אין עדיין חומר בקורס.", "No recommendation — the course has no material yet.")}</p>
            )}
          </section>

          <ReadinessCard r={view.readiness} isHe={isHe} />
        </div>

        {/* ── Settings strip ─────────────────────────────────────────── */}
        <section className="nb-card-sm mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-xs" aria-label={L("הגדרות לוח זמנים", "Schedule settings")}>
          <label className="inline-flex items-center gap-2 font-bold text-ink">
            {L("תאריך המבחן שלי", "My exam date")}
            <input
              type="date"
              value={view.examDate}
              onChange={(e) => e.target.value && saveSettings(id, { examDate: e.target.value })}
              className="rounded-lg border-2 border-ink bg-paper px-2 py-1 font-mono text-xs text-ink"
            />
          </label>
          <label className="inline-flex items-center gap-2 font-bold text-ink">
            {L("זמן פנוי ביום", "Time per day")}
            <select
              value={snap.state.settings.dailyMinutes}
              onChange={(e) => saveSettings(id, { dailyMinutes: Number(e.target.value) })}
              className="rounded-lg border-2 border-ink bg-paper px-2 py-1 text-xs text-ink"
            >
              {[30, 45, 60, 90, 120, 180, 240].map((m) => (
                <option key={m} value={m}>
                  {m >= 60 ? `${m / 60} ${L("ש׳", "h")}` : `${m} ${L("דק׳", "min")}`}
                </option>
              ))}
            </select>
          </label>
          <span className="text-muted">
            {L(`${view.totalEvents} אירועי למידה נשמרו במכשיר הזה`, `${view.totalEvents} learning events stored on this device`)}
          </span>
          {view.totalEvents > 0 && !view.synthetic && (
            <button
              type="button"
              className="ms-auto text-xs font-bold text-mistake underline"
              onClick={() => {
                if (window.confirm(L("למחוק את כל נתוני הלמידה של הקורס הזה מהמכשיר? אי אפשר לשחזר.", "Delete all learning data for this course on this device? This can't be undone."))) resetLearner(id);
              }}
            >
              {L("מחיקת הנתונים שלי", "Delete my data")}
            </button>
          )}
        </section>

        {hasBlocks ? (
          <>
            {/* ── Material map: every topic, straight to its action ──── */}
            <section className="mt-6" aria-labelledby="map-h">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 id="map-h" className="m-0 text-2xl font-black text-ink">{L("מפת החומר", "Material map")}</h2>
                  <p className="m-0 mt-1 text-sm text-muted">
                    {L("כל דף הוא נושא. הלשונית אומרת איפה אתה עומד, השכבות מתחת — כמה ראיות יש. לחיצה על נושא לוקחת ישר למה שהוא צריך.", "Each sheet is a topic. The tab says where you stand; the layers under it show how much evidence there is. Tap a topic to go straight to what it needs.")}
                  </p>
                </div>
                <Link href={`/universe/${id}`} className="nb-btn px-3 py-1.5 text-xs">
                  <Icon name="orbit" size={15} /> {L("לעולם המלא, עם הסיפור", "Full world, with the story")}
                </Link>
              </div>
              <div className="mb-6">
                <UniverseMini pack={pack} source="real" className="aspect-[16/10] sm:aspect-[16/7]" />
                <p className="m-0 mt-1.5 text-[11px] text-muted">
                  {L("כל מגדל הוא נושא: הגובה הוא השליטה המשוערת, הצבע הוא המצב. לחיצה על הלשונית שמעל מגדל פותחת את מה שהנושא צריך.", "Each tower is a topic: height is estimated mastery, colour is status. Tap a tower's tab to open what it needs.")}
                </p>
              </div>
              <TopicShelf pack={pack} topics={view.topics} onDetails={setSelected} selected={selected} focusId={view.actions.find((a) => a.blockId)?.blockId ?? null} />
            </section>

            {/* ── Tunnel ─────────────────────────────────────────────── */}
            <section className="nb-card mt-6 p-5" aria-labelledby="tunnel-h">
              <SectionHead
                id="tunnel-h"
                title={L("מנהרת הלמידה", "Learning tunnel")}
                sub={L("הדרך האישית שלך מהיום ועד המבחן. הטבעות צבועות לפי מה שנמדד; נקודה אדומה = מסלול עוקף דרך יסוד חסר.", "Your personal path from today to the exam. Rings are colored by what was measured; red dot = detour through a missing foundation.")}
              />
              <LearningTunnel
                stations={view.tunnel}
                feasibility={view.feasibility}
                isRtl={isRtl}
                isHe={isHe}
                selected={selected}
                onSelect={setSelected}
              />
            </section>

            {/* ── Mountain ──────────────────────────────────────────── */}
            <section className="nb-card mt-6 p-5" aria-labelledby="mt-h">
              <SectionHead
                id="mt-h"
                title={L("הר הידע", "Knowledge mountain")}
                sub={L("גובה = שליטה משוערת · עומק = רמת הדרישה (שליפה → יישום → תנאי מבחן) · אריחים מקווקווים = אין נתונים, לא ציון נמוך.", "Height = estimated mastery · depth = demand level (recall → apply → exam) · hatched tiles = no data, not a low score.")}
              />
              <KnowledgeMountain cells={view.mountain} isHe={isHe} isRtl={isRtl} onSelect={setSelected} />
            </section>
          </>
        ) : (
          <section className="nb-card mt-6 p-6 text-sm text-muted">
            {L("לקורס הזה אין עדיין נושאים מובנים (רק שאלות), לכן אין מפה ומנהרה. התשובות שלך עדיין נספרות במדד ובחדר המבחנים.", "This course has no structured topics yet (questions only), so there's no map or tunnel. Your answers still count in the arena.")}
          </section>
        )}

        {topic && (
          <div className="fixed inset-0 z-30" role="dialog" aria-modal="true" aria-label={topic.title}>
            <button type="button" aria-label={L("סגירה", "Close")} className="absolute inset-0 bg-ink/25" onClick={() => setSelected(null)} />
            <div ref={drawer} tabIndex={-1} className="sheet-in absolute inset-y-0 end-0 w-[420px] max-w-[92vw] overflow-y-auto border-s-[1.5px] border-ink bg-canvas p-4 shadow-2xl">
              <TopicPanel pack={pack} topic={topic} actions={view.actions} isHe={isHe} onClose={() => setSelected(null)} />
              <Link href={`/study/${id}/${topic.blockId}`} className="nb-btn nb-btn-primary mt-3 w-full py-2 text-sm">
                <Icon name="book" size={16} /> {L("לפתוח את דף הלימוד של הנושא", "Open the topic's study sheet")}
              </Link>
            </div>
          </div>
        )}

        <details className="mt-6 rounded-xl border-[1.5px] border-lines bg-paper p-4 text-xs leading-relaxed text-muted">
          <summary className="cursor-pointer font-black text-ink">{L("איך המערכת מחליטה? (שקיפות)", "How does it decide? (transparency)")}</summary>
          <ul className="m-0 mt-2 space-y-1 ps-4">
            <li>{L("כל תשובה נשמרת כאירוע. כל המדדים מחושבים מחדש מהאירועים — אין ציון שנשמר בנפרד.", "Every answer is stored as an event; every metric is recomputed from events.")}</li>
            <li>{L("שליטה = ממוצע בייסיאני משוקלל: מבחן בזמן שוקל יותר מכרטיסייה, תשובה מלפני חודש שוקלת חצי.", "Mastery = weighted Bayesian mean: timed exams weigh more than flashcards; month-old answers weigh half.")}</li>
            <li>{L("פחות מ-2 יחידות ראיה בנושא ⇐ 'מעט נתונים' ולא ציון.", "Under 2 units of evidence ⇒ 'too little data', never a score.")}</li>
            <li>{L("'זכירה היום' היא הערכה ממודל שכחה, לא מדידה.", "'Recall today' is a forgetting-model estimate, not a measurement.")}</li>
            <li>{L("אין חיזוי ציון ואין 'סיכוי לעבור' — אין לכך בסיס אמפירי מנתוני סטודנט יחיד.", "No grade prediction or pass probability — there's no empirical basis from one student's data.")}</li>
            <li>{L("הנתונים נשמרים בדפדפן במכשיר הזה בלבד.", "Data is stored only in this browser, on this device.")}</li>
          </ul>
        </details>
      </main>
    </div>
  );
}

function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="m-0 text-lg font-black text-ink">{title}</h2>
      <p className="m-0 mt-0.5 text-xs text-muted">{sub}</p>
    </div>
  );
}

function AltAction({ a, isHe }: { a: NextAction; isHe: boolean }) {
  return (
    <li>
      <Link href={a.href} className="block rounded-xl border-2 border-[#f1eee4]/25 bg-[#f1eee4]/5 px-3 py-2 hover:bg-[#f1eee4]/10">
        <span className="block text-sm font-bold text-[#f1eee4]">{isHe ? a.title.he : a.title.en}</span>
        <span className="mt-0.5 line-clamp-2 block text-[11px] text-[#f1eee4]/65">{isHe ? a.why.he : a.why.en}</span>
      </Link>
    </li>
  );
}

function ReadinessCard({ r, isHe }: { r: Readiness; isHe: boolean }) {
  const L = (he: string, en: string) => (isHe ? he : en);
  const stateLabel = {
    insufficient: L("לא ניתן לחשב עדיין", "Not computable yet"),
    preliminary: L("מדד ראשוני", "Preliminary"),
    stable: L("מדד מבוסס", "Established"),
  }[r.state];
  const R = 46;
  const C = 2 * Math.PI * R;
  return (
    <section className="nb-card p-5" aria-labelledby="ready-h">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ready-h" className="m-0 text-sm font-black text-ink">{L("מדד מוכנות למבחן", "Exam readiness")}</h2>
        <span className={`nb-pill text-[10px] ${r.state === "stable" ? "nb-pill-lime" : ""}`}>{stateLabel}</span>
      </div>
      <div className="mt-3 flex items-center gap-4">
        <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={r.index === null ? stateLabel : `${Math.round(r.index * 100)}%`}>
          <circle cx="56" cy="56" r={R} fill="none" stroke="var(--color-lines)" strokeWidth="10" strokeDasharray={r.index === null ? "6 6" : undefined} />
          {r.index !== null && (
            <circle cx="56" cy="56" r={R} fill="none" stroke="var(--color-navy)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${C * r.index} ${C}`} transform="rotate(-90 56 56)" />
          )}
          <text x="56" y="62" textAnchor="middle" fontSize="24" fontWeight="900" fill="var(--color-ink)">
            {r.index === null ? "—" : `${Math.round(r.index * 100)}`}
          </text>
        </svg>
        <p className="m-0 text-xs leading-relaxed text-muted">
          {r.index === null
            ? L(`עוד ${r.answersNeeded} תשובות לפחות לפני שמוצג מספר. מדד בלי בסיס הוא ביטחון מזויף.`, `At least ${r.answersNeeded} more answers before a number is shown.`)
            : L("משקלל רק רכיבים שנמדדו. זה לא ציון צפוי במבחן ולא הסתברות לעבור.", "Weights only measured components. Not a predicted grade or a pass probability.")}
        </p>
      </div>
      <ul className="m-0 mt-3 list-none space-y-1.5 p-0">
        {r.components.map((c) => (
          <li key={c.key} title={isHe ? c.he : c.en}>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-ink">{(isHe ? c.he : c.en).split(":")[0]}</span>
              <span className="font-mono text-muted">
                {c.value === null ? (isHe ? c.missingHe ?? "—" : c.missingEn ?? "—") : pct(c.value)}
                <span className="ms-1 opacity-60">×{c.weight}</span>
              </span>
            </div>
            <div className="nb-progress mt-0.5 h-1.5">
              <span style={{ width: `${c.value === null ? 0 : Math.round(c.value * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
