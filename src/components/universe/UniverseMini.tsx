"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView, type LearnerView } from "@/lib/learner/view";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { DEFAULT_SETTINGS } from "@/lib/learner/types";
import { questionBlockId } from "@/lib/learner/topics";
import { SplatRenderer } from "@/lib/prism/renderer";
import { OrbitCamera } from "@/lib/prism/camera";
import { L } from "@/lib/prism/splatbuf";
import { project } from "@/lib/prism/math";
import { MAX_TOPICS, universeTopics, type UniverseTopic } from "@/lib/universe/model";
import { FOG, H_MAX, buildUniverse } from "@/lib/universe/scene";
import { useLearner } from "@/components/learn/useLearner";
import { INSTRUMENT, STATUS, pct, topicAction } from "@/components/learn/status";

/**
 * The course as a small 3D world (the PRISM engine of /universe), sized to
 * sit on the desk: one tower per topic, height = estimated mastery, colour
 * = the same status instruments as everywhere else. Each tower carries an
 * index-tab label that goes straight to the topic's next action.
 *
 *   source="real"  — this device's learning log only (an honest flat world
 *                    if nothing was answered yet)
 *   source="auto"  — real data when there is any; otherwise a synthetic
 *                    student computed in memory and labelled as such
 *
 * The canvas never takes pointer/scroll input (it lives inside scrolling
 * pages); it idles in a slow orbit, which reduced-motion turns off.
 */

const MAT = [0.121, 0.168, 0.149]; // --color-blotter, so the world sits on the mat

export function UniverseMini({
  pack,
  source = "real",
  focusBlockId = null,
  labels = "all",
  className = "aspect-[16/10]",
  caption = true,
}: {
  pack: CoursePack;
  source?: "real" | "auto";
  focusBlockId?: string | null;
  labels?: "all" | "focus" | "none";
  className?: string;
  caption?: boolean;
}) {
  const id = pack.course.id;
  const rtl = pack.course.direction === "rtl";
  const router = useRouter();
  const snap = useLearner(id);
  const realView = useMemo(() => (snap ? computeLearnerView(pack, snap.state, snap.now) : null), [pack, snap]);
  const hasReal = !!realView && !realView.synthetic && realView.totalEvents > 0;
  const [demoView, setDemoView] = useState<LearnerView | null>(null);
  const useDemo = source === "auto" && !!snap && !hasReal;

  useEffect(() => {
    if (!useDemo || demoView) return;
    const now = Date.now();
    const examDate = new Date(now + 21 * 86_400_000).toISOString().slice(0, 10);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDemoView(computeLearnerView(pack, { version: 1, events: syntheticEvents(pack, now), settings: { ...DEFAULT_SETTINGS, examDate } }, now));
  }, [useDemo, demoView, pack]);

  const view = useDemo ? demoView : realView;
  const uni = useMemo(() => (view ? universeTopics(pack, view, rtl) : null), [pack, view, rtl]);
  const withQ = useMemo(() => new Set(pack.quiz.map((q) => questionBlockId(pack, q)).filter(Boolean) as string[]), [pack]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const eng = useRef<{
    renderer: SplatRenderer;
    cam: OrbitCamera;
    candT: Float32Array;
    topics: UniverseTopic[];
    radius: number;
    focus: number;
  } | null>(null);
  const [gl, setGl] = useState<"pending" | "ok" | "none">("pending");

  // engine: created once per pack
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: SplatRenderer;
    try {
      renderer = new SplatRenderer(canvas);
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGl("none");
      return;
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const cam = new OrbitCamera(canvas);
    cam.orbit = !reduce;
    renderer.onFirstSort = () => setGl("ok");
    const layer = new Float32Array(16);
    const tgt = new Float32Array(16);
    for (const j of [L.GROUND, L.CAND, L.RING, L.RAIL, FOG]) tgt[j] = 1;
    const candH = new Float32Array(MAX_TOPICS);
    const e = { renderer, cam, candT: new Float32Array(MAX_TOPICS), topics: [] as UniverseTopic[], radius: 600, focus: -1 };
    eng.current = e;
    let raf = 0;
    let last = performance.now();
    let w = 0;
    let h = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const k = 1 - Math.exp(-dt * 2.2);
      for (let j = 0; j < 16; j++) layer[j] += (tgt[j] - layer[j]) * k;
      const kh = reduce ? 1 : 1 - Math.exp(-dt * 2.4);
      for (let j = 0; j < MAX_TOPICS; j++) candH[j] += (e.candT[j] - candH[j]) * kh;
      cam.update(now, canvas.width, canvas.height);
      renderer.layer.set(layer);
      renderer.maybeSort(cam.view, Array.from(layer, (v, j) => (v > 0.004 || tgt[j] > 0 ? 1 : 0)));
      renderer.render(
        { view: cam.view, proj: cam.proj, eye: cam.eyeP, focal: cam.focal },
        { prof: [0, 0, 0, 0], peak: 1, night: 0.65, time: now / 1000, fog: 0.00018, fogCol: MAT, ground: [0.07, 0.1, 0.09], radius: e.radius, candH, focus: e.focus },
      );
      // index-tab labels ride on the tower tops (CSS px, not device px)
      for (const t of e.topics) {
        const el = labelRefs.current.get(t.blockId);
        if (!el) continue;
        const p = project(cam.vp, [t.x, candH[t.i] * H_MAX + 14, t.z], w, h);
        if (!p || p[2] > 7000) {
          el.style.opacity = "0";
          continue;
        }
        el.style.opacity = "1";
        el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px) translate(-50%, -100%)`;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      (renderer as unknown as { worker?: Worker }).worker?.terminate();
      eng.current = null;
    };
  }, [pack]);

  // scene + heights + focus follow the data
  const prevKey = useRef("");
  useEffect(() => {
    const e = eng.current;
    if (!e || !uni) return;
    const key = uni.topics.map((t) => t.blockId).join(",");
    if (key !== prevKey.current) {
      e.renderer.upload(buildUniverse(pack, uni.topics));
      prevKey.current = key;
    }
    e.topics = uni.topics;
    e.radius = uni.radius * 1.7;
    e.candT.fill(0);
    for (const t of uni.topics) {
      const judged = t.status !== "unexplored" && t.status !== "insufficient";
      e.candT[t.i] = judged ? (t.mastery ?? 0) : 0.04; // a stub even when unknown, so the plot is visible
    }
    const f = focusBlockId ? uni.topics.find((t) => t.blockId === focusBlockId) : undefined;
    e.focus = f ? f.i : -1;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const far = Math.max(560, uni.radius * 1.55);
    if (f) e.cam.flyTo({ t: [f.x * 0.55, 60, f.z * 0.55], yaw: 205, pitch: 30, dist: far * 0.8 }, reduce ? 1 : 1800);
    else {
      // aim at the middle of the topics, not the world origin
      const cx = uni.topics.reduce((a, t) => a + t.x, 0) / Math.max(1, uni.topics.length);
      const cz = uni.topics.reduce((a, t) => a + t.z, 0) / Math.max(1, uni.topics.length);
      e.cam.flyTo({ t: [cx, 50, cz], yaw: 200, pitch: 27, dist: far }, reduce ? 1 : 2600);
    }
  }, [uni, focusBlockId, pack]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of view?.topics ?? []) c[t.status] = (c[t.status] ?? 0) + 1;
    return c;
  }, [view]);

  const shownLabels = (uni?.topics ?? []).filter((t) => labels === "all" || (labels === "focus" && t.blockId === focusBlockId));

  return (
    <div className={`relative overflow-hidden rounded-[14px] border-[1.5px] border-ink bg-blotter ${className}`}>
      <canvas
        ref={canvasRef}
        aria-hidden
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700 ${gl === "ok" ? "opacity-100" : "opacity-0"}`}
      />
      {gl === "none" && (
        <div className="absolute inset-x-6 bottom-10 top-12 flex items-end justify-center gap-1.5" aria-hidden>
          {(view?.topics ?? []).map((t) => (
            <span key={t.blockId} className="block w-full max-w-7 rounded-t" style={{ height: `${t.mastery !== null && t.status !== "insufficient" ? Math.max(6, t.mastery * 100) : 5}%`, background: INSTRUMENT[t.status].fill }} />
          ))}
        </div>
      )}

      {/* tower labels = index tabs → straight to the topic's action */}
      <div className="absolute inset-0 overflow-hidden" dir="ltr">
        {shownLabels.map((t) => {
          const isNew = t.status === "unexplored" || t.status === "insufficient";
          const act = topicAction(id, t, withQ.has(t.blockId));
          const n = pack.blocks.find((b) => b.id === t.blockId)?.order ?? t.i + 1;
          return (
            <button
              key={t.blockId}
              type="button"
              ref={(el) => {
                if (el) labelRefs.current.set(t.blockId, el);
                else labelRefs.current.delete(t.blockId);
              }}
              onClick={() => router.push(useDemo ? `/study/${id}/${t.blockId}` : act.href)}
              title={`${t.title} · ${STATUS[t.status].he}${!isNew && t.mastery !== null ? ` · ${pct(t.mastery)}` : ""}`}
              aria-label={`${n}. ${t.title} — ${STATUS[t.status].he}`}
              className={`absolute left-0 top-0 whitespace-nowrap rounded-t-md border-[1.5px] border-b-0 px-1.5 py-0.5 font-mono text-[11px] font-bold opacity-0 transition-opacity hover:-translate-y-0.5 focus-visible:outline-2 ${t.blockId === focusBlockId ? "z-10 px-2 text-xs" : ""} ${isNew ? "border-dashed border-[#c9c4b4] bg-[#fffdf7] text-[#1c1b16]" : "border-[#1c1b16]"}`}
              style={isNew ? undefined : { background: INSTRUMENT[t.status].tab, color: t.status === "weak" ? "#fff" : "#1c1b16" }}
            >
              {n}
              {t.blockId === focusBlockId && <span dir="rtl" className="ms-1 font-heb">· {t.short}</span>}
            </button>
          );
        })}
      </div>

      {caption && (
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2" dir="rtl">
          <span className="rounded-md border border-blotter-ink/25 bg-blotter/80 px-2 py-0.5 text-[11px] font-bold text-blotter-ink backdrop-blur">
            {useDemo ? "סטודנט לדוגמה · נתונים סינתטיים" : hasReal ? "העולם שלך — מגובה בתשובות שלך" : "העולם שלך — עוד ריק, כל תשובה בונה מגדל"}
          </span>
          <span className="hidden rounded-md bg-blotter/80 px-2 py-0.5 text-[11px] text-blotter-ink/80 backdrop-blur sm:inline">
            גובה = שליטה · צבע = מצב{counts.mastered ? ` · ${counts.mastered} סגורים` : ""}
          </span>
        </div>
      )}
    </div>
  );
}
