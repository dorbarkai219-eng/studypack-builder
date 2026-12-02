"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePack, QuizQuestion } from "@/lib/coursepack/schema";
import { questionBlockId } from "@/lib/learner/topics";
import { loadLearner, newEventId, recordEvents, tagError } from "@/lib/learner/store";
import { topicMastery } from "@/lib/learner/mastery";
import { ERROR_EN, ERROR_HE } from "@/lib/learner/plan";
import type { ErrorType, LearningEvent } from "@/lib/learner/types";
import { OriginBadge } from "@/components/learn/OriginBadge";
import { pct } from "@/components/learn/status";

/**
 * The Exam Arena (spec §11) — a simulation that behaves like the real
 * exam: fixed clock, free navigation, flag-for-review, final submit, NO
 * hints or answers until submission. Choice questions are graded
 * deterministically; open questions are self-graded against the model
 * answer after submission and recorded as self-assessment (weaker
 * evidence). The score is a simulation estimate, never a promise.
 */

type Phase = "setup" | "running" | "selfgrade" | "report";
type Mode = "mixed" | "weak-first";

interface Answer {
  choice?: number;
  text?: string;
  flagged?: boolean;
  timeMs: number;
  selfScore?: number; // open questions, after submit
}

const CAUSES: ErrorType[] = ["concept", "misread", "prerequisite", "formula", "calculation", "time", "guess"];

function pickQuestions(pack: CoursePack, n: number, mode: Mode): QuizQuestion[] {
  const groups = new Map<string, QuizQuestion[]>();
  for (const q of pack.quiz) {
    const k = questionBlockId(pack, q) ?? q.topic ?? "_";
    groups.set(k, [...(groups.get(k) ?? []), q]);
  }
  let keys = [...groups.keys()];
  if (mode === "weak-first") {
    const mastery = new Map(
      topicMastery(pack, loadLearner(pack.course.id).events, Date.now()).map((t) => [t.blockId, t.mastery ?? 0.5]),
    );
    keys = keys.sort((a, b) => (mastery.get(a) ?? 0.5) - (mastery.get(b) ?? 0.5));
  }
  // interleave across topics (spec §8 interleaving) — round-robin
  const out: QuizQuestion[] = [];
  for (let r = 0; out.length < n && keys.some((k) => groups.get(k)!.length > r); r++)
    for (const k of keys) {
      const q = groups.get(k)![r];
      if (q && out.length < n) out.push(q);
    }
  return out;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function ExamArena({ pack }: { pack: CoursePack }) {
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const id = pack.course.id;

  const [phase, setPhase] = useState<Phase>("setup");
  const [count, setCount] = useState(Math.min(10, pack.quiz.length));
  const [mode, setMode] = useState<Mode>("mixed");
  const [minutesPerQ, setMinutesPerQ] = useState(2);
  const [qs, setQs] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [cur, setCur] = useState(0);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(0);
  const [sessionId, setSessionId] = useState("");
  const [eventIds, setEventIds] = useState<string[]>([]);
  const [causes, setCauses] = useState<Record<number, ErrorType | undefined>>({});
  const shownAt = useRef(0);

  const start = () => {
    const picked = pickQuestions(pack, count, mode);
    setQs(picked);
    setAnswers(picked.map(() => ({ timeMs: 0 })));
    setCur(0);
    const t = Date.now();
    setDeadline(t + picked.length * minutesPerQ * 60_000);
    setNow(t);
    setSessionId(`exam-${t.toString(36)}`);
    shownAt.current = t;
    setPhase("running");
  };

  // accumulate time on the visible question
  const bank = useCallback(() => {
    const t = Date.now();
    const dt = t - shownAt.current;
    shownAt.current = t;
    setAnswers((a) => a.map((x, i) => (i === cur ? { ...x, timeMs: x.timeMs + dt } : x)));
  }, [cur]);

  const go = (i: number) => {
    bank();
    setCur(Math.max(0, Math.min(qs.length - 1, i)));
  };

  const submit = useCallback(() => {
    bank();
    const hasOpen = qs.some((q) => q.kind === "open");
    setPhase(hasOpen ? "selfgrade" : "report");
  }, [bank, qs]);

  // clock — auto-submits when time runs out (like the real exam)
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);
  useEffect(() => {
    if (phase !== "running") return;
    const h = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= deadline) {
        window.clearInterval(h);
        submitRef.current();
      }
    }, 500);
    return () => window.clearInterval(h);
  }, [phase, deadline]);
  const remaining = deadline - now;

  const scoreOf = useCallback(
    (q: QuizQuestion, a: Answer): number =>
      q.kind === "choice" ? (a.choice === q.correct ? 1 : 0) : a.selfScore ?? 0,
    [],
  );

  // record once when the report opens
  const recorded = useRef(false);
  useEffect(() => {
    if (phase !== "report" || recorded.current) return;
    recorded.current = true;
    const prior = new Set(loadLearner(id).events.filter((e) => !e.synthetic).map((e) => e.itemId));
    const ts = Date.now();
    const evs: LearningEvent[] = qs.map((q, i) => ({
      id: newEventId() + i,
      packId: id,
      ts: ts + i,
      kind: "exam",
      itemId: q.id,
      blockId: questionBlockId(pack, q),
      score: scoreOf(q, answers[i]),
      assisted: false,
      selfRated: q.kind === "open",
      novel: !prior.has(q.id),
      timed: true,
      durationMs: answers[i].timeMs,
      sessionId,
    }));
    recordEvents(id, evs);
    setEventIds(evs.map((e) => e.id));
  }, [phase, qs, answers, id, pack, sessionId, scoreOf]);

  // ── setup ────────────────────────────────────────────────────────────────
  if (phase === "setup") {
    const origins = pack.quiz.reduce<Record<string, number>>((m, q) => ({ ...m, [q.origin]: (m[q.origin] ?? 0) + 1 }), {});
    return (
      <Shell pack={pack} isHe={isHe}>
        <div className="nb-card mx-auto max-w-xl p-6">
          <h1 className="m-0 text-2xl font-black text-ink">{L("חדר המבחנים", "Exam arena")}</h1>
          <p className="m-0 mt-1 text-sm text-muted">
            {L("סימולציה בתנאי אמת: שעון רץ, ניווט חופשי, סימון לחזרה — ובלי רמזים או תשובות עד ההגשה.", "Real conditions: running clock, free navigation, flag for review — no hints or answers until you submit.")}
          </p>
          {pack.quiz.length === 0 ? (
            <p className="mt-4 text-sm font-bold text-ink">{L("אין שאלות בקורס הזה עדיין.", "No questions in this course yet.")}</p>
          ) : (
            <>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-bold text-ink">
                  {L("מספר שאלות", "Questions")}
                  <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-1 block w-full rounded-lg border-2 border-ink bg-paper px-2 py-1.5">
                    {[5, 10, 15, 20, pack.quiz.length].filter((x, i, a) => x <= pack.quiz.length && a.indexOf(x) === i).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-ink">
                  {L("דקות לשאלה", "Min / question")}
                  <select value={minutesPerQ} onChange={(e) => setMinutesPerQ(Number(e.target.value))} className="mt-1 block w-full rounded-lg border-2 border-ink bg-paper px-2 py-1.5">
                    {[1, 1.5, 2, 3, 4, 6].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-ink">
                  {L("הרכב", "Mix")}
                  <select value={mode} onChange={(e) => setMode(e.target.value as Mode)} className="mt-1 block w-full rounded-lg border-2 border-ink bg-paper px-2 py-1.5">
                    <option value="mixed">{L("מעורב לפי נושאים", "Interleaved topics")}</option>
                    <option value="weak-first">{L("נושאים חלשים קודם", "Weak topics first")}</option>
                  </select>
                </label>
              </div>
              <p className="m-0 mt-4 text-[11px] text-muted">
                {L("מקור השאלות במאגר: ", "Question sources: ")}
                {Object.entries(origins).map(([o, n]) => (
                  <span key={o} className="me-2 inline-flex items-center gap-1">
                    <OriginBadge origin={o as QuizQuestion["origin"]} isHe={isHe} /> ×{n}
                  </span>
                ))}
              </p>
              <button type="button" onClick={start} className="nb-btn nb-btn-primary mt-5 w-full py-2.5 text-sm">
                {L(`התחלת מבחן · ${count} שאלות · ${Math.round(count * minutesPerQ)} דק׳`, `Start · ${count} questions · ${Math.round(count * minutesPerQ)} min`)}
              </button>
            </>
          )}
        </div>
      </Shell>
    );
  }

  // ── running ──────────────────────────────────────────────────────────────
  if (phase === "running") {
    const q = qs[cur];
    const a = answers[cur];
    const set = (patch: Partial<Answer>) => setAnswers((all) => all.map((x, i) => (i === cur ? { ...x, ...patch } : x)));
    const answered = (x: Answer, qq: QuizQuestion) => (qq.kind === "choice" ? x.choice !== undefined : !!x.text?.trim());
    const unanswered = qs.filter((qq, i) => !answered(answers[i], qq)).length;
    const low = remaining < 60_000;
    return (
      <Shell pack={pack} isHe={isHe} right={<span className={`nb-timer px-3 py-1 text-sm ${low ? "animate-pulse" : ""}`} role="timer" aria-live="off">{fmt(remaining)}</span>}>
        <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-[1fr_220px]">
          <div className="nb-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-muted">{L(`שאלה ${cur + 1} מתוך ${qs.length}`, `Question ${cur + 1} of ${qs.length}`)}</span>
              <div className="flex items-center gap-2">
                <OriginBadge origin={q.origin} isHe={isHe} />
                <button type="button" onClick={() => set({ flagged: !a.flagged })} aria-pressed={!!a.flagged} className={`nb-pill text-[11px] ${a.flagged ? "nb-pill-blue" : ""}`}>
                  ⚑ {L("לחזרה", "Flag")}
                </button>
              </div>
            </div>
            <p className="m-0 mt-3 text-lg font-bold leading-snug text-ink">{q.prompt}</p>
            {q.kind === "choice" ? (
              <div className="mt-4 grid gap-2" role="radiogroup">
                {q.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={a.choice === idx}
                    onClick={() => set({ choice: idx })}
                    className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-start text-sm font-semibold ${a.choice === idx ? "border-navy bg-keyidea-bg" : "border-ink bg-paper hover:bg-canvas"}`}
                  >
                    <span aria-hidden className="grid h-5 w-5 flex-none place-items-center rounded-md border-2 border-current text-[11px]">
                      {isHe ? String.fromCharCode(0x5d0 + idx) : String.fromCharCode(65 + idx)}
                    </span>
                    <span className="min-w-0 flex-1 text-ink">{opt}</span>
                  </button>
                ))}
              </div>
            ) : (
              <textarea
                value={a.text ?? ""}
                onChange={(e) => set({ text: e.target.value })}
                rows={7}
                className="mt-4 w-full rounded-xl border-2 border-ink bg-paper p-3 text-sm text-ink"
                placeholder={L("כתוב/י את התשובה כמו במבחן…", "Write your answer as in the exam…")}
              />
            )}
            <div className="mt-4 flex items-center justify-between gap-2">
              <button type="button" disabled={cur === 0} onClick={() => go(cur - 1)} className="nb-btn px-4 py-1.5 text-sm disabled:opacity-40">
                {L("הקודמת", "Previous")}
              </button>
              {cur < qs.length - 1 ? (
                <button type="button" onClick={() => go(cur + 1)} className="nb-btn nb-btn-primary px-4 py-1.5 text-sm">
                  {L("הבאה", "Next")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (unanswered === 0 || window.confirm(L(`יש ${unanswered} שאלות בלי תשובה. להגיש בכל זאת?`, `${unanswered} unanswered. Submit anyway?`))) submit();
                  }}
                  className="nb-btn nb-btn-ink px-4 py-1.5 text-sm"
                >
                  {L("הגשה סופית", "Final submit")}
                </button>
              )}
            </div>
          </div>
          <nav className="nb-card-sm h-fit p-3" aria-label={L("ניווט בין שאלות", "Question navigation")}>
            <div className="grid grid-cols-5 gap-1.5">
              {qs.map((qq, i) => {
                const done = answered(answers[i], qq);
                return (
                  <button
                    key={qq.id}
                    type="button"
                    onClick={() => go(i)}
                    aria-current={i === cur}
                    aria-label={`${i + 1}${done ? L(" נענתה", " answered") : ""}${answers[i].flagged ? L(" מסומנת", " flagged") : ""}`}
                    className={`relative h-8 rounded-lg border-2 text-xs font-black ${i === cur ? "border-ink bg-ink text-paper" : done ? "border-navy bg-keyidea-bg text-ink" : "border-lines bg-paper text-muted"}`}
                  >
                    {i + 1}
                    {answers[i].flagged && <span aria-hidden className="absolute -top-1.5 -end-1 text-[10px] text-orange">⚑</span>}
                  </button>
                );
              })}
            </div>
            <p className="m-0 mt-3 text-[11px] text-muted">
              {L(`נענו ${qs.length - unanswered}/${qs.length}`, `Answered ${qs.length - unanswered}/${qs.length}`)}
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(L("להגיש את המבחן עכשיו?", "Submit the exam now?"))) submit();
              }}
              className="nb-btn mt-2 w-full py-1.5 text-xs"
            >
              {L("הגשה", "Submit")}
            </button>
          </nav>
        </div>
      </Shell>
    );
  }

  // ── self-grade open questions ────────────────────────────────────────────
  if (phase === "selfgrade") {
    const open = qs.map((q, i) => ({ q, i })).filter((x) => x.q.kind === "open");
    const allDone = open.every(({ i }) => answers[i].selfScore !== undefined);
    return (
      <Shell pack={pack} isHe={isHe}>
        <div className="mx-auto max-w-3xl">
          <div className="nb-card-sm mb-4 p-4 text-sm text-ink">
            {L("שאלות פתוחות נבדקות בבדיקה עצמית מול תשובת המודל. זו הערכה עצמית — היא נספרת במשקל נמוך יותר ממענה סגור.", "Open questions are self-checked against the model answer. Self-assessment counts with lower weight than closed answers.")}
          </div>
          {open.map(({ q, i }) => (
            <div key={q.id} className="nb-card mb-4 p-5">
              <p className="m-0 text-sm font-bold text-ink">{i + 1}. {q.prompt}</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border-2 border-lines bg-paper p-3 text-sm">
                  <p className="m-0 text-[11px] font-black text-muted">{L("התשובה שלך", "Your answer")}</p>
                  <p className="m-0 mt-1 whitespace-pre-wrap text-ink">{answers[i].text?.trim() || L("(לא נענתה)", "(no answer)")}</p>
                </div>
                <div className="rounded-xl border-2 border-ink bg-canvas p-3 text-sm">
                  <p className="m-0 text-[11px] font-black text-muted">{L("תשובת המודל", "Model answer")}</p>
                  <p className="m-0 mt-1 text-ink">{q.answer}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={L("ציון עצמי", "Self score")}>
                {[
                  { v: 1, he: "מלאה", en: "Full" },
                  { v: 0.5, he: "חלקית", en: "Partial" },
                  { v: 0, he: "שגויה / חסרה", en: "Wrong / missing" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    role="radio"
                    aria-checked={answers[i].selfScore === o.v}
                    onClick={() => setAnswers((all) => all.map((x, j) => (j === i ? { ...x, selfScore: !x.text?.trim() ? 0 : o.v } : x)))}
                    className={`nb-pill text-xs ${answers[i].selfScore === o.v ? "nb-pill-blue" : ""}`}
                  >
                    {isHe ? o.he : o.en}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button type="button" disabled={!allDone} onClick={() => setPhase("report")} className="nb-btn nb-btn-primary w-full py-2.5 text-sm disabled:opacity-40">
            {L("לדוח הביצועים", "See the report")}
          </button>
        </div>
      </Shell>
    );
  }

  // ── report ──────────────────────────────────────────────────────────────
  return (
    <Shell pack={pack} isHe={isHe}>
      <Report
        pack={pack}
        qs={qs}
        answers={answers}
        scoreOf={scoreOf}
        isHe={isHe}
        sessionId={sessionId}
        onTag={(i, c) => {
          setCauses((m) => ({ ...m, [i]: m[i] === c ? undefined : c }));
          if (eventIds[i]) tagError(id, eventIds[i], causes[i] === c ? undefined : c);
        }}
        causes={causes}
        onAgain={() => {
          recorded.current = false;
          setCauses({});
          setPhase("setup");
        }}
      />
    </Shell>
  );
}

function Report({
  pack,
  qs,
  answers,
  scoreOf,
  isHe,
  sessionId,
  causes,
  onTag,
  onAgain,
}: {
  pack: CoursePack;
  qs: QuizQuestion[];
  answers: Answer[];
  scoreOf: (q: QuizQuestion, a: Answer) => number;
  isHe: boolean;
  sessionId: string;
  causes: Record<number, ErrorType | undefined>;
  onTag: (i: number, c: ErrorType) => void;
  onAgain: () => void;
}) {
  const L = (he: string, en: string) => (isHe ? he : en);
  const scores = qs.map((q, i) => scoreOf(q, answers[i]));
  const total = scores.reduce((s, x) => s + x, 0) / Math.max(1, qs.length);
  const avgTime = answers.reduce((s, a) => s + a.timeMs, 0) / Math.max(1, answers.length);

  const byTopic = useMemo(() => {
    const m = new Map<string, { title: string; n: number; s: number }>();
    qs.forEach((q, i) => {
      const b = questionBlockId(pack, q);
      const title = (b && pack.blocks.find((x) => x.id === b)?.title) || q.topic || L("ללא נושא", "Untagged");
      const k = b ?? title;
      const cur = m.get(k) ?? { title, n: 0, s: 0 };
      m.set(k, { title, n: cur.n + 1, s: cur.s + scores[i] });
    });
    return [...m.values()].sort((a, b) => a.s / a.n - b.s / b.n);
  }, [qs, pack, scores]); // eslint-disable-line react-hooks/exhaustive-deps

  const history = useMemo(() => {
    const evs = loadLearner(pack.course.id).events.filter((e) => e.timed && e.sessionId && !e.synthetic);
    const m = new Map<string, { ts: number; s: number; n: number }>();
    for (const e of evs) {
      const c = m.get(e.sessionId!) ?? { ts: e.ts, s: 0, n: 0 };
      m.set(e.sessionId!, { ts: Math.min(c.ts, e.ts), s: c.s + e.score, n: c.n + 1 });
    }
    return [...m.entries()].map(([sid, v]) => ({ sid, ts: v.ts, score: v.s / v.n, n: v.n })).sort((a, b) => a.ts - b.ts);
  }, [pack.course.id, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const wrong = qs.map((q, i) => ({ q, i })).filter(({ i }) => scores[i] < 1);
  const slow = qs
    .map((q, i) => ({ q, i, t: answers[i].timeMs }))
    .filter((x) => x.t > avgTime * 1.6 && x.t > 30_000);

  return (
    <div className="mx-auto max-w-4xl">
      <section className="nb-hero-dark p-6">
        <p className="m-0 text-xs font-bold uppercase tracking-wider text-lime">{L("דוח סימולציה", "Simulation report")}</p>
        <div className="mt-2 flex flex-wrap items-end gap-6">
          <span className="nb-numeral text-6xl text-[#f1eee4]">{Math.round(total * 100)}</span>
          <div className="text-sm text-[#f1eee4]/80">
            <p className="m-0">{L(`ציון סימולציה · ${qs.length} שאלות`, `Simulation score · ${qs.length} questions`)}</p>
            <p className="m-0">{L(`זמן ממוצע לשאלה: ${Math.round(avgTime / 1000)} שנ׳`, `Avg time per question: ${Math.round(avgTime / 1000)}s`)}</p>
          </div>
        </div>
        <p className="m-0 mt-3 text-[11px] text-[#f1eee4]/60">
          {L("זו הערכה מבוססת סימולציה על מאגר השאלות הזמין — לא הבטחה לציון במבחן האמיתי.", "A simulation-based estimate on the available question bank — not a promise of your real exam grade.")}
        </p>
      </section>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="nb-card p-5">
          <h2 className="m-0 text-sm font-black text-ink">{L("ביצועים לפי נושא", "By topic")}</h2>
          <ul className="m-0 mt-2 list-none space-y-2 p-0">
            {byTopic.map((t) => (
              <li key={t.title}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink">{t.title}</span>
                  <span className="font-mono text-muted">{pct(t.s / t.n)} · n={t.n}</span>
                </div>
                <div className="nb-progress mt-0.5 h-1.5"><span style={{ width: `${Math.round((t.s / t.n) * 100)}%` }} /></div>
              </li>
            ))}
          </ul>
          {byTopic.some((t) => t.n < 3) && (
            <p className="m-0 mt-2 text-[10px] text-muted">{L("נושא עם פחות מ-3 שאלות — תוצאה אינדיקטיבית בלבד.", "Topics with <3 questions — indicative only.")}</p>
          )}
        </section>
        <section className="nb-card p-5">
          <h2 className="m-0 text-sm font-black text-ink">{L("השוואה לסימולציות קודמות", "Previous simulations")}</h2>
          {history.length <= 1 ? (
            <p className="m-0 mt-2 text-xs text-muted">{L("זו הסימולציה הראשונה — ההשוואה תופיע מהסימולציה הבאה.", "First simulation — comparison starts next time.")}</p>
          ) : (
            <ol className="m-0 mt-2 list-none space-y-1 p-0 text-xs">
              {history.map((h, k) => (
                <li key={h.sid} className={`flex items-center justify-between ${h.sid === sessionId ? "font-black text-navy" : "text-ink"}`}>
                  <span>{L(`סימולציה ${k + 1}`, `Sim ${k + 1}`)} · {new Date(h.ts).toLocaleDateString(isHe ? "he-IL" : "en-GB")}</span>
                  <span className="font-mono">{pct(h.score)} · n={h.n}</span>
                </li>
              ))}
            </ol>
          )}
          {slow.length > 0 && (
            <p className="m-0 mt-3 text-xs text-ink">
              ⏱ {L(`${slow.length} שאלות לקחו הרבה יותר מהממוצע — סימן לניהול זמן או חוסר ביטחון בנושא.`, `${slow.length} questions took far longer than average.`)}
            </p>
          )}
        </section>
      </div>

      {wrong.length > 0 && (
        <section className="nb-card mt-4 p-5">
          <h2 className="m-0 text-sm font-black text-ink">{L("השאלות שלא הלכו — ולמה?", "What went wrong — and why?")}</h2>
          <p className="m-0 mt-0.5 text-[11px] text-muted">{L("סמנ/י סיבה לכל טעות. זה מכוון את התרגול הבא ומופיע במפת הידע.", "Tag a cause per mistake; it steers the next practice.")}</p>
          <ul className="m-0 mt-3 list-none space-y-3 p-0">
            {wrong.map(({ q, i }) => (
              <li key={q.id} className="rounded-xl border-2 border-lines p-3">
                <p className="m-0 text-sm font-bold text-ink">{i + 1}. {q.prompt}</p>
                {q.kind === "choice" && (
                  <p className="m-0 mt-1 text-xs text-ink">
                    <span className="font-bold text-mistake">{L("ענית: ", "You: ")}{answers[i].choice !== undefined ? q.options[answers[i].choice!] : L("לא נענתה", "unanswered")}</span>
                    {" · "}
                    <span className="font-bold text-tip">{L("נכון: ", "Correct: ")}{q.correct !== undefined ? q.options[q.correct] : "—"}</span>
                  </p>
                )}
                <p className="m-0 mt-1 text-xs text-muted">{q.answer}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CAUSES.map((c) => (
                    <button key={c} type="button" onClick={() => onTag(i, c)} aria-pressed={causes[i] === c} className={`nb-pill text-[10px] ${causes[i] === c ? "nb-pill-blue" : ""}`}>
                      {isHe ? ERROR_HE[c] : ERROR_EN[c]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/learn/${pack.course.id}`} className="nb-btn nb-btn-primary px-5 py-2 text-sm">
          {L("לתוכנית ההמשך המעודכנת ←", "Updated next steps →")}
        </Link>
        <button type="button" onClick={onAgain} className="nb-btn px-5 py-2 text-sm">
          {L("סימולציה נוספת", "Another simulation")}
        </button>
      </div>
    </div>
  );
}

function Shell({ pack, isHe, right, children }: { pack: CoursePack; isHe: boolean; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div dir={pack.course.direction} lang={pack.course.language} className="min-h-dvh bg-canvas">
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b-2 border-ink bg-paper/95 px-4 py-2 backdrop-blur">
        <Link href={`/learn/${pack.course.id}`} className="text-sm text-muted hover:text-ink" aria-label={isHe ? "למרכז הלמידה" : "To learning center"}>
          {pack.course.direction === "rtl" ? "→" : "←"}
        </Link>
        <h1 className="m-0 me-auto text-sm font-black text-navy">{isHe ? "חדר המבחנים" : "Exam arena"} · {pack.course.title}</h1>
        {right}
      </div>
      <main className="px-4 py-6">{children}</main>
    </div>
  );
}
