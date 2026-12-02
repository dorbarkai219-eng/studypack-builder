"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView } from "@/lib/learner/view";
import { replaceEvents, saveSettings } from "@/lib/learner/store";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { questionBlockId } from "@/lib/learner/topics";
import { SplatRenderer } from "@/lib/prism/renderer";
import { OrbitCamera } from "@/lib/prism/camera";
import { L } from "@/lib/prism/splatbuf";
import { project } from "@/lib/prism/math";
import {
  CRITERIA,
  DEFAULT_WEIGHTS,
  MAX_TOPICS,
  buildStory,
  rank,
  universeTopics,
  type Chapter,
  type UniverseTopic,
  type Weights,
} from "@/lib/universe/model";
import { FOG, H_MAX, buildUniverse } from "@/lib/universe/scene";
import { useLearner } from "@/components/learn/useLearner";
import { STATUS, pct, truncate } from "@/components/learn/status";

/**
 * Knowledge Universe — the course as a living 3D world, rendered with the
 * PRISM Gaussian-splat engine (WebGL2, no libraries). A story director walks
 * the student through five chapters whose titles are conclusions computed
 * from their own data; the last chapter is PRISM's live weighted ranking,
 * applied to "what to study next". Nothing on screen is decorative: every
 * height, colour and fog patch comes from the learner model.
 */

const SKY = {
  dayFog: [0.945, 0.933, 0.894],
  nightFog: [0.035, 0.045, 0.07],
  dayGround: [0.9, 0.88, 0.83],
  nightGround: [0.03, 0.035, 0.05],
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

interface Engine {
  renderer: SplatRenderer;
  cam: OrbitCamera;
  layerCur: Float32Array;
  layerTgt: Float32Array;
  candH: Float32Array;
  candTgt: Float32Array;
  focus: number;
  night: number;
  radius: number;
  topics: UniverseTopic[];
  raf: number;
}

export function UniverseView({ pack }: { pack: CoursePack }) {
  const isHe = pack.course.outputLanguage === "he";
  const rtl = pack.course.direction === "rtl";
  const L2 = (o: { he: string; en: string }) => (isHe ? o.he : o.en);
  const id = pack.course.id;

  const snap = useLearner(id);
  const view = useMemo(() => (snap ? computeLearnerView(pack, snap.state, snap.now) : null), [pack, snap]);
  const uni = useMemo(() => (view ? universeTopics(pack, view, rtl) : null), [pack, view, rtl]);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const story = useMemo<Chapter[]>(
    () => (view && uni ? buildStory(pack, view, uni.topics, uni.radius, weights) : []),
    [pack, view, uni, weights],
  );
  const ranked = useMemo(() => (uni ? rank(uni.topics, weights) : []), [uni, weights]);
  const [ci, setCi] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const labelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const eng = useRef<Engine | null>(null);
  const chapter = story[ci];

  // ── engine: created once ────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: SplatRenderer;
    try {
      renderer = new SplatRenderer(canvas);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(isHe ? "הדפדפן הזה לא תומך ב-WebGL2, ולכן אין תצוגת תלת־ממד. מפת הידע הדו־ממדית במרכז הלמידה מציגה את אותו מידע." : "This browser has no WebGL2. The 2D knowledge map shows the same data.");
      return;
    }
    const cam = new OrbitCamera(canvas);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (reduce) {
      const fly = cam.flyTo.bind(cam);
      cam.flyTo = (pose: unknown) => fly(pose, 1);
    }
    const e: Engine = {
      renderer,
      cam,
      layerCur: new Float32Array(16),
      layerTgt: new Float32Array(16),
      candH: new Float32Array(MAX_TOPICS),
      candTgt: new Float32Array(MAX_TOPICS),
      focus: -1,
      night: 0,
      radius: 1200,
      topics: [],
      raf: 0,
    };
    e.layerTgt[L.GROUND] = 1;
    renderer.onFirstSort = () => setReady(true);
    eng.current = e;
    let last = performance.now();
    let w = 0;
    let h = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const cw = canvas.clientWidth;
      const chh = canvas.clientHeight;
      if (cw !== w || chh !== h) {
        w = cw;
        h = chh;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const k = 1 - Math.exp(-dt * 2.6);
      for (let j = 0; j < 16; j++) e.layerCur[j] += (e.layerTgt[j] - e.layerCur[j]) * k;
      const kh = 1 - Math.exp(-dt * 3);
      for (let j = 0; j < MAX_TOPICS; j++) e.candH[j] += (e.candTgt[j] - e.candH[j]) * kh;
      const dark = document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
      e.night += ((dark ? 1 : 0) - e.night) * (1 - Math.exp(-dt * 2));
      // keep the subject clear of the panel (PRISM)
      const panel = panelRef.current;
      if (panel) {
        const pr = panel.getBoundingClientRect();
        const mobile = w <= 720;
        const sgn = rtl ? -1 : 1;
        const want = mobile ? [0, Math.min(0.5, (h - pr.top) / h)] : [sgn * Math.min(0.45, (pr.width + 24) / w), 0];
        cam.shift[0] += (want[0] - cam.shift[0]) * Math.min(1, dt * 4);
        cam.shift[1] += (want[1] - cam.shift[1]) * Math.min(1, dt * 4);
      }
      cam.update(now, canvas.width, canvas.height);
      renderer.layer.set(e.layerCur);
      const vis = Array.from(e.layerCur, (v, j) => (v > 0.004 || e.layerTgt[j] > 0 ? 1 : 0));
      renderer.maybeSort(cam.view, vis);
      renderer.render(
        { view: cam.view, proj: cam.proj, eye: cam.eyeP, focal: cam.focal },
        {
          prof: [0, 0, 0, 0],
          peak: 1,
          night: e.night * 0.6,
          time: now / 1000,
          fog: 0.00012,
          fogCol: mix(SKY.dayFog, SKY.nightFog, e.night),
          ground: mix(SKY.dayGround, SKY.nightGround, e.night),
          radius: e.radius,
          candH: e.candH,
          focus: e.focus,
        },
      );
      // labels follow the tower tops
      for (const t of e.topics) {
        const el = labelRefs.current.get(t.blockId);
        if (!el) continue;
        const p = project(cam.vp, [t.x, e.candH[t.i] * H_MAX + 16, t.z], w, h);
        const showLabels = e.layerCur[L.CAND] > 0.3;
        if (!p || !showLabels) {
          el.style.opacity = "0";
          continue;
        }
        el.style.opacity = p[2] > 6000 ? "0" : "1";
        el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) translate(-50%, -100%)`;
      }
      e.raf = requestAnimationFrame(loop);
    };
    e.raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(e.raf);
      (renderer as unknown as { worker?: Worker }).worker?.terminate();
      eng.current = null;
    };
  }, [isHe, rtl]);

  // ── scene: rebuilt whenever the learner data changes ────────────────────
  useEffect(() => {
    const e = eng.current;
    if (!e || !uni) return;
    e.topics = uni.topics;
    e.radius = uni.radius * 1.7;
    e.renderer.upload(buildUniverse(pack, uni.topics));
  }, [pack, uni]);

  // ── deep link (#chapter) ────────────────────────────────────────────────
  useEffect(() => {
    if (!story.length) return;
    const h = window.location.hash.slice(1);
    const i = story.findIndex((c) => c.id === h);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (i >= 0) setCi(i);
    // run once when the story first exists
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.length > 0]);

  // ── director: chapter → camera, layers, heights, focus ──────────────────
  const chapterId = chapter?.id;
  useEffect(() => {
    const e = eng.current;
    if (!e || !chapter) return;
    e.layerTgt[L.CAND] = chapter.layers.towers;
    e.layerTgt[L.RING] = chapter.layers.frames;
    e.layerTgt[L.RAIL] = chapter.layers.rails;
    e.layerTgt[FOG] = chapter.layers.fog;
    e.layerTgt[L.GROUND] = 1;
    e.cam.orbit = chapter.orbit;
    e.cam.flyTo(chapter.cam, 2400);
    if (window.location.hash.slice(1) !== chapter.id) history.replaceState(null, "", `#${chapter.id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId, uni]);

  // heights + focus follow the chapter mode and the live weights
  useEffect(() => {
    const e = eng.current;
    if (!e || !uni || !chapter) return;
    e.candTgt.fill(0);
    const scores = new Map(ranked.map((r) => [r.t.blockId, r.score]));
    for (const t of uni.topics) {
      const judged = t.status !== "unexplored" && t.status !== "insufficient";
      e.candTgt[t.i] = chapter.heights === "priority" ? (scores.get(t.blockId) ?? 0) / 100 : judged ? (t.mastery ?? 0) : 0;
    }
    const f = picked ?? chapter.focus;
    e.focus = f ? (uni.topics.find((t) => t.blockId === f)?.i ?? -1) : -1;
  }, [uni, chapter, ranked, picked]);

  const go = useCallback(
    (d: number) => {
      setPicked(null);
      setCi((i) => Math.max(0, Math.min(story.length - 1, i + d)));
    },
    [story.length],
  );

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (ev.key === "ArrowLeft") go(rtl ? 1 : -1);
      else if (ev.key === "ArrowRight") go(rtl ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, rtl]);

  const flyToTopic = (t: UniverseTopic) => {
    setPicked(t.blockId);
    eng.current?.cam.flyTo({ t: [t.x, 50, t.z], yaw: (eng.current.cam.s.yaw * 180) / Math.PI, pitch: 26, dist: 700 }, 1600);
  };

  const actionHref = (t: UniverseTopic) => {
    const a = view?.actions.find((x) => x.blockId === t.blockId);
    if (a) return a.href;
    return pack.quiz.some((q) => questionBlockId(pack, q) === t.blockId) ? `/quiz/${id}?block=${t.blockId}` : `/flashcards/${id}?block=${t.blockId}`;
  };

  const pickedTopic = picked ? uni?.topics.find((t) => t.blockId === picked) : undefined;

  return (
    <div dir={pack.course.direction} lang={pack.course.language} className="fixed inset-0 overflow-hidden bg-canvas">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        role="img"
        aria-label={chapter ? `${L2(chapter.kicker)} — ${L2(chapter.title)}` : L2({ he: "עולם הידע", en: "Knowledge universe" })}
      />

      {/* tower labels (positions written by the render loop) */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {uni?.topics.map((t) => {
          const s = ranked.find((r) => r.t.blockId === t.blockId)?.score ?? 0;
          const val = chapter?.heights === "priority" ? Math.round(s) : t.status === "unexplored" || t.status === "insufficient" ? "?" : pct(t.mastery);
          return (
            <div
              key={t.blockId}
              ref={(el) => {
                if (el) labelRefs.current.set(t.blockId, el);
                else labelRefs.current.delete(t.blockId);
              }}
              className="absolute whitespace-nowrap rounded-full border-2 border-ink bg-paper px-2 py-0.5 text-[11px] font-bold text-ink opacity-0 shadow-[2px_2px_0_0_var(--color-ink)] transition-opacity"
              style={{ left: 0, top: 0 }}
            >
              <span className="me-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: STATUS[t.status].fill }} />
              {truncate(t.short, 18)} <span className="font-mono text-muted">{val}</span>
            </div>
          );
        })}
      </div>

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-4 py-3">
        <Link href={`/learn/${id}`} className="nb-btn px-3 py-1.5 text-xs">
          {rtl ? "→" : "←"} {isHe ? "מרכז הלמידה" : "Learning center"}
        </Link>
        <span className="nb-pill text-[11px]">{isHe ? "עולם הידע · תלת־ממד" : "Knowledge universe · 3D"}</span>
        {view?.synthetic && <span className="nb-pill text-[11px]">🧪 {isHe ? "נתונים סינתטיים" : "Synthetic data"}</span>}
        {!ready && !failed && <span className="text-xs font-bold text-muted">{isHe ? "בונה את העולם…" : "Building…"}</span>}
      </div>

      {failed && (
        <div className="absolute inset-0 z-20 grid place-items-center p-6">
          <div className="nb-card max-w-md p-6 text-center">
            <p className="m-0 text-sm font-bold text-ink">{failed}</p>
            <Link href={`/learn/${id}`} className="nb-btn nb-btn-primary mt-4 px-4 py-2 text-sm">
              {isHe ? "למפת הידע" : "To the map"}
            </Link>
          </div>
        </div>
      )}

      {/* chapter panel */}
      {chapter && view && (
        <aside
          ref={panelRef}
          aria-live="polite"
          className="nb-card absolute inset-x-3 bottom-20 z-10 max-h-[46vh] overflow-y-auto p-5 md:inset-x-auto md:bottom-24 md:start-5 md:top-16 md:max-h-none md:w-[380px]"
        >
          <p className="m-0 text-[11px] font-black uppercase tracking-wider text-muted">{L2(chapter.kicker)}</p>
          <h1 className="m-0 mt-1 text-2xl font-black leading-tight text-ink">{L2(chapter.title)}</h1>
          {chapter.body.map((b, i) => (
            <p key={i} className="m-0 mt-2 text-sm leading-relaxed text-ink">
              {L2(b)}
            </p>
          ))}

          <div className="mt-4">
            {chapter.ui === "stats" && (
              <StatsWidget view={view} isHe={isHe} onDemo={() => {
                if (view.daysLeft < 0) saveSettings(id, { examDate: new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10) });
                replaceEvents(id, syntheticEvents(pack, Date.now()));
              }} learnHref={`/quiz/${id}?mode=diagnostic`} />
            )}
            {(chapter.ui === "strong" || chapter.ui === "gaps") && uni && (
              <TopicList
                isHe={isHe}
                items={uni.topics.filter((t) =>
                  chapter.ui === "strong" ? t.status === "mastered" : ["weak", "fading", "unexplored", "insufficient"].includes(t.status),
                )}
                onPick={flyToTopic}
                picked={picked}
              />
            )}
            {chapter.ui === "links" && (
              <ul className="m-0 list-none space-y-1 p-0 text-xs text-ink">
                <li>━━ {isHe ? "קשר מאומת בחומר הקורס" : "verified in course material"}</li>
                <li>╍╍ {isHe ? "קשר מוסק (סדר הרצאות)" : "inferred (lecture order)"}</li>
              </ul>
            )}
            {chapter.ui === "ranking" && (
              <div>
                {CRITERIA.map((c) => (
                  <label key={c.id} className="mt-2 flex items-center gap-2 text-xs" title={isHe ? c.hintHe : c.hintEn}>
                    <span className="w-28 shrink-0 font-bold text-ink">{isHe ? c.he : c.en}</span>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={1}
                      value={weights[c.id]}
                      onChange={(ev) => setWeights((w) => ({ ...w, [c.id]: Number(ev.target.value) }))}
                      className="min-w-0 flex-1 accent-[var(--color-navy)]"
                      aria-label={isHe ? c.he : c.en}
                    />
                    <output className="w-6 text-end font-mono text-muted">{weights[c.id]}</output>
                  </label>
                ))}
                <button type="button" onClick={() => setWeights(DEFAULT_WEIGHTS)} className="mt-2 text-[11px] font-bold text-muted underline">
                  {isHe ? "איפוס משקלים" : "Reset weights"}
                </button>
                <ol className="m-0 mt-3 list-none space-y-1 p-0">
                  {ranked.slice(0, 7).map((r, k) => (
                    <li key={r.t.blockId}>
                      <button
                        type="button"
                        onClick={() => flyToTopic(r.t)}
                        aria-pressed={picked === r.t.blockId}
                        className={`flex w-full items-center gap-2 rounded-xl border-2 px-2 py-1.5 text-start text-xs ${picked === r.t.blockId || (!picked && k === 0) ? "border-ink bg-canvas" : "border-lines bg-paper hover:border-ink"}`}
                      >
                        <span className="w-4 font-mono text-muted">{k + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-bold text-ink">{r.t.short}</span>
                        <span className="nb-progress h-1.5 w-16"><span style={{ width: `${Math.round(r.score)}%` }} /></span>
                        <span className="w-6 text-end font-mono font-bold text-ink">{Math.round(r.score)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {ranked[0] && (
                  <Link href={actionHref(pickedTopic ?? ranked[0].t)} className="nb-btn nb-btn-primary mt-3 w-full py-2 text-sm">
                    {isHe ? `ללמוד את "${truncate((pickedTopic ?? ranked[0].t).short, 22)}" עכשיו ←` : `Study "${(pickedTopic ?? ranked[0].t).short}" now →`}
                  </Link>
                )}
              </div>
            )}
          </div>

          {pickedTopic && chapter.ui !== "ranking" && (
            <TopicCard t={pickedTopic} isHe={isHe} href={actionHref(pickedTopic)} />
          )}
          {pickedTopic && chapter.ui === "ranking" && <CritBreakdown t={pickedTopic} isHe={isHe} />}

          {chapter.note && <p className="m-0 mt-3 text-[11px] leading-relaxed text-muted">{L2(chapter.note)}</p>}
        </aside>
      )}

      {/* chapter nav */}
      {story.length > 0 && (
        <nav className="absolute inset-x-0 bottom-3 z-10 flex justify-center px-3" aria-label={isHe ? "פרקים" : "Chapters"}>
          <div className="nb-card-sm flex items-center gap-1 overflow-x-auto p-1.5">
            <button type="button" onClick={() => go(-1)} disabled={ci === 0} className="nb-btn px-2 py-1 text-xs disabled:opacity-40" aria-label={isHe ? "הפרק הקודם" : "Previous"}>
              {rtl ? "›" : "‹"}
            </button>
            {story.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setPicked(null);
                  setCi(i);
                }}
                aria-current={i === ci}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${i === ci ? "bg-ink text-paper" : "text-ink hover:bg-canvas"}`}
              >
                <span className="me-1 font-mono opacity-60">{i + 1}</span>
                {L2(c.nav)}
              </button>
            ))}
            <button type="button" onClick={() => go(1)} disabled={ci === story.length - 1} className="nb-btn px-2 py-1 text-xs disabled:opacity-40" aria-label={isHe ? "הפרק הבא" : "Next"}>
              {rtl ? "‹" : "›"}
            </button>
          </div>
        </nav>
      )}

      <p className="pointer-events-none absolute bottom-1 start-3 z-0 m-0 text-[10px] text-muted">
        {isHe ? "מנוע תלת־ממד: PRISM (Gaussian Splatting, WebGL2)" : "3D engine: PRISM (Gaussian splatting, WebGL2)"}
      </p>
    </div>
  );
}

function StatsWidget({
  view,
  isHe,
  onDemo,
  learnHref,
}: {
  view: NonNullable<ReturnType<typeof computeLearnerView>>;
  isHe: boolean;
  onDemo: () => void;
  learnHref: string;
}) {
  const order = ["mastered", "developing", "fading", "weak", "insufficient", "unexplored"] as const;
  const counts = Object.fromEntries(order.map((k) => [k, view.topics.filter((t) => t.status === k).length]));
  return (
    <div>
      <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0 text-xs">
        {order.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2" style={{ background: STATUS[k].fill, borderColor: STATUS[k].stroke, borderStyle: k === "unexplored" ? "dashed" : "solid" }} />
            <span className="text-ink">{isHe ? STATUS[k].he : STATUS[k].en}</span>
            <b className="ms-auto font-mono text-ink">{counts[k]}</b>
          </li>
        ))}
      </ul>
      {view.totalEvents === 0 && (
        <div className="mt-3 grid gap-2">
          <Link href={learnHref} className="nb-btn nb-btn-primary py-2 text-sm">
            {isHe ? "אבחון פתיחה: 8 שאלות ←" : "Opening diagnostic →"}
          </Link>
          <button type="button" onClick={onDemo} className="nb-btn py-1.5 text-xs">
            🧪 {isHe ? "הצג הדגמה עם סטודנט סינתטי" : "Demo with a synthetic student"}
          </button>
        </div>
      )}
    </div>
  );
}

function TopicList({ items, isHe, onPick, picked }: { items: UniverseTopic[]; isHe: boolean; onPick: (t: UniverseTopic) => void; picked: string | null }) {
  if (!items.length) return <p className="m-0 text-xs text-muted">{isHe ? "אין נושאים בקבוצה הזו כרגע." : "No topics here yet."}</p>;
  return (
    <ul className="m-0 list-none space-y-1 p-0">
      {items.map((t) => (
        <li key={t.blockId}>
          <button
            type="button"
            onClick={() => onPick(t)}
            aria-pressed={picked === t.blockId}
            className={`flex w-full items-center gap-2 rounded-xl border-2 px-2 py-1.5 text-start text-xs ${picked === t.blockId ? "border-ink bg-canvas" : "border-lines bg-paper hover:border-ink"}`}
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: STATUS[t.status].fill }} />
            <span className="min-w-0 flex-1 truncate font-bold text-ink">{t.short}</span>
            <span className="font-mono text-muted">{t.status === "unexplored" || t.status === "insufficient" ? "?" : pct(t.mastery)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function TopicCard({ t, isHe, href }: { t: UniverseTopic; isHe: boolean; href: string }) {
  return (
    <div className="nb-card-sm mt-3 p-3">
      <p className="m-0 text-sm font-black text-ink">{t.title}</p>
      <p className="m-0 mt-0.5 text-xs" style={{ color: STATUS[t.status].stroke }}>
        {isHe ? STATUS[t.status].he : STATUS[t.status].en}
        {t.status !== "unexplored" && t.status !== "insufficient" ? ` · ${pct(t.mastery)}` : ""}
      </p>
      <Link href={href} className="nb-btn nb-btn-primary mt-2 w-full py-1.5 text-xs">
        {isHe ? "לתרגל את הנושא ←" : "Practice this topic →"}
      </Link>
    </div>
  );
}

function CritBreakdown({ t, isHe }: { t: UniverseTopic; isHe: boolean }) {
  return (
    <div className="nb-card-sm mt-3 p-3">
      <p className="m-0 text-xs font-black text-ink">{t.short}</p>
      <ul className="m-0 mt-1 list-none space-y-1 p-0">
        {CRITERIA.map((c) => (
          <li key={c.id} className="flex items-center gap-2 text-[11px]">
            <span className="w-24 shrink-0 text-ink">{isHe ? c.he : c.en}</span>
            <span className="nb-progress h-1.5 flex-1"><span style={{ width: `${t.crit[c.id]}%` }} /></span>
            <b className="w-6 text-end font-mono text-ink">{t.crit[c.id]}</b>
          </li>
        ))}
      </ul>
      {t.gapAssumed && (
        <p className="m-0 mt-1 text-[10px] text-muted">{isHe ? "הנושא לא נמדד — הפער נלקח כ-50 (לא ידוע)." : "Unmeasured — gap set to 50 (unknown)."}</p>
      )}
    </div>
  );
}
