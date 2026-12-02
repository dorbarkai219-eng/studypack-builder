"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView, type LearnerView } from "@/lib/learner/view";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { DEFAULT_SETTINGS, type TopicStatus } from "@/lib/learner/types";
import { SplatRenderer } from "@/lib/prism/renderer";
import { OrbitCamera } from "@/lib/prism/camera";
import { L } from "@/lib/prism/splatbuf";
import { MAX_TOPICS, universeTopics } from "@/lib/universe/model";
import { FOG, STATUS_RGB, buildUniverse } from "@/lib/universe/scene";
import { STATUS, pct } from "@/components/learn/status";

/**
 * Landing hero visual — the demo course's Knowledge Universe, rendered live
 * with the same PRISM engine and the same learner model as /universe, for a
 * synthetic student computed in memory. Nothing is written to the visitor's
 * storage, and the frame says plainly that the data is synthetic.
 *
 * Purely visual: the canvas ignores pointer input (no scroll hijack on a
 * landing page) and idles in a slow orbit. No WebGL2 → a static fallback
 * with the same numbers.
 */

const BG = [0.09, 0.086, 0.059]; // #17160f — blends into the dark hero

const LEGEND: TopicStatus[] = ["mastered", "developing", "weak", "unexplored"];

export function HeroUniverse({ pack }: { pack: CoursePack }) {
  const rtl = pack.course.direction === "rtl";
  const id = pack.course.id;
  const [view, setView] = useState<LearnerView | null>(null);
  const [gl, setGl] = useState<"pending" | "ok" | "none">("pending");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Synthetic student, computed once on the client (Date.now is impure).
  useEffect(() => {
    const now = Date.now();
    const examDate = new Date(now + 21 * 86_400_000).toISOString().slice(0, 10);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView(
      computeLearnerView(
        pack,
        { version: 1, events: syntheticEvents(pack, now), settings: { ...DEFAULT_SETTINGS, examDate } },
        now,
      ),
    );
  }, [pack]);

  const uni = useMemo(() => (view ? universeTopics(pack, view, rtl) : null), [pack, view, rtl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !uni) return;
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
    const far = Math.max(900, uni.radius * 2.3);
    cam.s = { t: [0, 30, 0], yaw: (228 * Math.PI) / 180, pitch: (30 * Math.PI) / 180, dist: far * 1.35 };
    cam.flyTo({ t: [0, 50, 0], yaw: 200, pitch: 26, dist: far }, reduce ? 1 : 3200);
    cam.orbit = !reduce;

    const layer = new Float32Array(16);
    const tgt = new Float32Array(16);
    tgt[L.GROUND] = 1;
    tgt[L.CAND] = 1;
    tgt[L.RING] = 1;
    tgt[L.RAIL] = 1;
    tgt[FOG] = 1;
    const candH = new Float32Array(MAX_TOPICS);
    const candT = new Float32Array(MAX_TOPICS);
    for (const t of uni.topics) {
      const judged = t.status !== "unexplored" && t.status !== "insufficient";
      candT[t.i] = judged ? (t.mastery ?? 0) : 0;
    }
    renderer.upload(buildUniverse(pack, uni.topics));
    renderer.onFirstSort = () => setGl("ok");

    let raf = 0;
    let last = performance.now();
    const t0 = last;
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
      // towers rise one after another, a beat after the ground appears
      for (const t of uni.topics) {
        if (reduce || now - t0 > 500 + t.i * 90) candH[t.i] += (candT[t.i] - candH[t.i]) * (reduce ? 1 : 1 - Math.exp(-dt * 2.4));
      }
      cam.update(now, canvas.width, canvas.height);
      renderer.layer.set(layer);
      renderer.maybeSort(cam.view, Array.from(layer, (v, j) => (v > 0.004 || tgt[j] > 0 ? 1 : 0)));
      renderer.render(
        { view: cam.view, proj: cam.proj, eye: cam.eyeP, focal: cam.focal },
        {
          prof: [0, 0, 0, 0],
          peak: 1,
          night: 0.6,
          time: now / 1000,
          fog: 0.00016,
          fogCol: BG,
          ground: [0.05, 0.05, 0.04],
          radius: uni.radius * 1.7,
          candH,
          focus: -1,
        },
      );
      if (!reduce) raf = requestAnimationFrame(loop);
      else if (now - t0 < 400) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      (renderer as unknown as { worker?: Worker }).worker?.terminate();
    };
  }, [pack, uni]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of view?.topics ?? []) {
      const k = t.status === "insufficient" ? "unexplored" : t.status === "fading" ? "weak" : t.status;
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [view]);
  const next = view?.actions[0];
  const r = view?.readiness;

  return (
    <div className="relative">
      <div className="relative aspect-[4/3.1] overflow-hidden rounded-[22px] border-2 border-[#3a382c] bg-[#17160f] sm:aspect-[4/3]">
        <canvas
          ref={canvasRef}
          aria-hidden
          className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-1000 ${gl === "ok" ? "opacity-100" : "opacity-0"}`}
        />
        {gl === "none" && <StaticSkyline view={view} />}

        {/* honesty label — always visible */}
        <span className="absolute start-3 top-3 rounded-full border border-[#f1eee4]/25 bg-[#17160f]/80 px-2.5 py-1 text-[11px] font-black text-[#f1eee4]/85 backdrop-blur">
          🧪 סטודנט לדוגמה · נתונים סינתטיים
        </span>

        {/* legend */}
        <ul className="absolute start-3 top-12 m-0 flex list-none flex-col gap-1 p-0 text-[11px] font-bold text-[#f1eee4]/80">
          {LEGEND.map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-sm"
                style={{ background: `rgb(${STATUS_RGB[s].join(",")})` }}
              />
              {STATUS[s].he}
              {counts[s] ? <span className="text-[#f1eee4]/50">· {counts[s]}</span> : null}
            </li>
          ))}
        </ul>
      </div>

      {/* floating readout: the system's conclusion, not decoration */}
      {view && (
        <div className="nb-card relative mt-3 p-3.5 sm:absolute sm:-bottom-8 sm:end-[-14px] sm:mt-0 sm:w-[min(290px,78%)] animate-fade-in-up [animation-delay:600ms]">
          <p className="m-0 text-[10px] font-black uppercase tracking-wider text-muted">הצעד הבא שהמערכת בחרה</p>
          <p className="m-0 mt-1 line-clamp-2 text-sm font-black leading-snug text-ink">{next?.title.he ?? "—"}</p>
          <div className="mt-2 flex items-center justify-between gap-2 border-t-2 border-dashed border-lines pt-2 text-[11px] font-bold text-muted">
            <span>
              מדד מוכנות:{" "}
              <span className="text-ink">
                {r && r.index !== null ? <bdi>{pct(r.index)}</bdi> : `עוד ${r?.answersNeeded ?? "—"} תשובות`}
              </span>
            </span>
            <Link href={`/universe/${id}`} className="font-black text-navy underline-offset-2 hover:underline">
              לעולם המלא ←
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

/** No WebGL2: the same data as flat bars, so the hero never shows an empty box. */
function StaticSkyline({ view }: { view: LearnerView | null }) {
  const topics = (view?.topics ?? []).slice(0, 14);
  return (
    <div className="absolute inset-x-6 bottom-12 top-14 flex items-end justify-center gap-1.5" aria-hidden>
      {topics.map((t) => {
        const judged = t.status !== "unexplored" && t.status !== "insufficient";
        return (
          <span
            key={t.blockId}
            className="block w-full max-w-7 rounded-t-md"
            style={{
              height: `${judged ? Math.max(8, (t.mastery ?? 0) * 100) : 6}%`,
              background: `rgb(${STATUS_RGB[t.status].join(",")})`,
              opacity: judged ? 1 : 0.35,
            }}
          />
        );
      })}
    </div>
  );
}
