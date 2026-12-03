"use client";

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Block, CoursePack, Visual } from "@/lib/coursepack/schema";
import type { TopicMastery } from "@/lib/learner/types";
import { ear, flows, forwards, priceAt, priceFromSpots, reinvest, stats, ytm } from "@/lib/finance/bond";
import { INSTRUMENT, STATUS } from "@/components/learn/status";

/**
 * Live models for the study screen. Every chart is computed from the same
 * bond math the course uses, and its starting values reproduce the topic's
 * own worked example (see `visual.note`). Charts are drawn LTR (numbers
 * and axes) inside RTL pages; labels stay Hebrew.
 */

const P = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
const N = (x: number, d = 2) => x.toFixed(d);

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  fmt,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt: (v: number) => string;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-bold text-ink">
          {label}
        </label>
        <bdi dir="ltr" className="font-mono font-bold text-navy">
          {fmt(value)}
        </bdi>
      </div>
      <input
        id={id}
        type="range"
        dir="ltr"
        className="desk-range mt-1"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={fmt(value)}
      />
    </div>
  );
}

function Readout({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" | "ink" }) {
  const c = tone === "good" ? "text-tip" : tone === "bad" ? "text-mistake" : "text-ink";
  return (
    <div className="rounded-lg border border-lines bg-paper px-2.5 py-1.5">
      <p className="m-0 text-[10px] font-bold text-muted">{label}</p>
      <p className={`m-0 font-mono text-sm font-bold ${c}`}>
        <bdi dir="ltr">{value}</bdi>
      </p>
    </div>
  );
}

/** A plain 2D frame: maps data → SVG coords; children draw in data space. */
function useFrame(w: number, h: number, pad: { l: number; r: number; t: number; b: number }, x: [number, number], y: [number, number]) {
  return useMemo(() => {
    const sx = (v: number) => pad.l + ((v - x[0]) / (x[1] - x[0] || 1)) * (w - pad.l - pad.r);
    const sy = (v: number) => h - pad.b - ((v - y[0]) / (y[1] - y[0] || 1)) * (h - pad.t - pad.b);
    return { sx, sy };
  }, [w, h, pad.l, pad.r, pad.t, pad.b, x, y]);
}

function Axes({
  w,
  h,
  pad,
  xTicks,
  yTicks,
  sx,
  sy,
  xLabel,
  yLabel,
}: {
  w: number;
  h: number;
  pad: { l: number; r: number; t: number; b: number };
  xTicks: { v: number; t: string }[];
  yTicks: { v: number; t: string }[];
  sx: (v: number) => number;
  sy: (v: number) => number;
  xLabel: string;
  yLabel: string;
}) {
  return (
    <g fontSize="10" fill="var(--color-muted)">
      {yTicks.map((k) => (
        <g key={`y${k.v}`}>
          <line x1={pad.l} x2={w - pad.r} y1={sy(k.v)} y2={sy(k.v)} stroke="var(--color-lines)" />
          <text x={pad.l - 6} y={sy(k.v) + 3} textAnchor="end">
            {k.t}
          </text>
        </g>
      ))}
      {xTicks.map((k) => (
        <text key={`x${k.v}`} x={sx(k.v)} y={h - pad.b + 14} textAnchor="middle">
          {k.t}
        </text>
      ))}
      <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="var(--color-ink)" />
      <text x={w - pad.r} y={h - 4} textAnchor="start" direction="rtl" fontWeight="700" fill="var(--color-ink)">
        {xLabel}
      </text>
      <text x={pad.l} y={pad.t - 6} textAnchor="end" direction="rtl" fontWeight="700" fill="var(--color-ink)">
        {yLabel}
      </text>
    </g>
  );
}

const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

// ── Price ↔ yield (duration & convexity) ─────────────────────────────────
function PriceYield({ v }: { v: Visual }) {
  const show = v.params.show ?? 0;
  const [c, setC] = useState((v.params.coupon ?? 5) / 100);
  const [T, setT] = useState(v.params.years ?? 3);
  const [y, setY] = useState((v.params.ytm ?? 4) / 100);
  const fs = useMemo(() => flows(c, T), [c, T]);
  const s = useMemo(() => stats(fs, y), [fs, y]);
  const curve = useMemo(() => {
    const pts: [number, number][] = [];
    for (let k = 0; k <= 80; k++) {
      const yy = 0.002 + (0.16 * k) / 80;
      pts.push([yy, stats(fs, yy).price]);
    }
    return pts;
  }, [fs]);
  const ys = curve.map((p) => p[1]);
  const W = 560;
  const H = 260;
  const pad = { l: 44, r: 14, t: 22, b: 30 };
  const lo = Math.floor(Math.min(...ys) / 10) * 10;
  const hi = Math.ceil(Math.max(...ys) / 10) * 10;
  const xr = useMemo<[number, number]>(() => [0, 0.16], []);
  const yr = useMemo<[number, number]>(() => [lo, hi], [lo, hi]);
  const { sx, sy } = useFrame(W, H, pad, xr, yr);
  const dy = 0.01;
  const exact = stats(fs, y + dy).price / s.price - 1;
  const d1 = -s.dmod * dy;
  const d2 = d1 + 0.5 * s.convexity * dy * dy;
  const tangent: [number, number][] = [y - 0.05, y + 0.05].map((yy) => [sx(yy), sy(s.price * (1 - s.dmod * (yy - y)))]);
  const parab: [number, number][] = [];
  for (let k = -25; k <= 25; k++) {
    const d = (k / 25) * 0.06;
    parab.push([sx(y + d), sy(s.price * (1 - s.dmod * d + 0.5 * s.convexity * d * d))]);
  }
  const prem = c > y + 1e-9 ? "פרמיה" : c < y - 1e-9 ? "ניכיון" : "פארי";
  return (
    <div>
      <div dir="ltr" className="overflow-x-auto rounded-xl border border-lines bg-paper">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[460px]" role="img" aria-label={`עקומת מחיר מול תשואה. בתשואה ${P(y)} המחיר ${N(s.price)}`}>
          <clipPath id="pyclip">
            <rect x={pad.l} y={pad.t} width={W - pad.l - pad.r} height={H - pad.t - pad.b} />
          </clipPath>
          <Axes
            w={W}
            h={H}
            pad={pad}
            sx={sx}
            sy={sy}
            xTicks={[0, 0.04, 0.08, 0.12, 0.16].map((k) => ({ v: k, t: P(k, 0) }))}
            yTicks={[lo, (lo + hi) / 2, hi].map((k) => ({ v: k, t: N(k, 0) }))}
            xLabel="תשואה לפדיון"
            yLabel="מחיר"
          />
          {lo < 100 && hi > 100 && (
            <line x1={pad.l} x2={W - pad.r} y1={sy(100)} y2={sy(100)} stroke="var(--color-graphite)" strokeDasharray="4 4" />
          )}
          <g clipPath="url(#pyclip)">
            {show >= 2 && <path d={path(parab)} fill="none" stroke="var(--color-tip)" strokeWidth="2" strokeDasharray="6 4" />}
            <path d={path(curve.map(([a, b]) => [sx(a), sy(b)]))} fill="none" stroke="var(--color-ink)" strokeWidth="2.4" />
            {show >= 1 && <path d={path(tangent)} fill="none" stroke="var(--color-navy)" strokeWidth="2" />}
          </g>
          <line x1={sx(y)} x2={sx(y)} y1={sy(s.price)} y2={H - pad.b} stroke="var(--color-ink)" strokeDasharray="2 3" />
          <circle cx={sx(y)} cy={sy(s.price)} r="6.5" fill="var(--color-lime)" stroke="var(--color-ink)" strokeWidth="2" />
          <g fontSize="10" fontWeight="700" direction="rtl">
            {show >= 1 && (
              <text x={W - pad.r} y={pad.t + 10} textAnchor="start" fill="var(--color-navy)">
                ── קירוב מח״מ (קו ישר)
              </text>
            )}
            {show >= 2 && (
              <text x={W - pad.r} y={pad.t + 24} textAnchor="start" fill="var(--color-tip)">
                - - מח״מ + קמירות
              </text>
            )}
          </g>
        </svg>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Slider label="תשואה לפדיון" value={y} min={0.005} max={0.15} step={0.0005} onChange={setY} fmt={(x) => P(x, 2)} />
        <Slider label="קופון" value={c} min={0} max={0.12} step={0.0025} onChange={setC} fmt={(x) => P(x, 2)} />
        <Slider label="שנים לפדיון" value={T} min={1} max={30} step={1} onChange={setT} fmt={(x) => `${x}`} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Readout label={`מחיר (${prem})`} value={N(s.price)} />
        <Readout label="מח״מ Macaulay" value={N(s.dmac, 3)} />
        <Readout label="מח״מ משופר" value={N(s.dmod, 3)} />
        <Readout label="קמירות" value={N(s.convexity, 2)} />
      </div>
      {show >= 1 && (
        <p className="m-0 mt-3 text-sm leading-relaxed text-ink">
          אם התשואה עולה בנקודת אחוז: מדויק <bdi dir="ltr" className="font-mono font-bold">{P(exact, 2)}</bdi> · לפי מח״מ{" "}
          <bdi dir="ltr" className="font-mono font-bold text-navy">{P(d1, 2)}</bdi>
          {show >= 2 && (
            <>
              {" "}· מח״מ + קמירות <bdi dir="ltr" className="font-mono font-bold text-tip">{P(d2, 2)}</bdi>
            </>
          )}
          .
        </p>
      )}
    </div>
  );
}

// ── Pull to par: price(yield, years left) as a rotatable 3D surface ───────
function PullToPar({ v }: { v: Visual }) {
  const [c, setC] = useState((v.params.coupon ?? 5) / 100);
  const [y, setY] = useState((v.params.ytm ?? 5) / 100);
  const T = v.params.years ?? 10;
  const [yaw, setYaw] = useState(-0.75);
  const [pitch, setPitch] = useState(0.55);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const W = 560;
  const H = 300;
  const YS = Array.from({ length: 13 }, (_, i) => i / 100); // 0–12%
  const LS = Array.from({ length: T + 1 }, (_, i) => i); // years left
  const grid = useMemo(() => YS.map((yy) => LS.map((l) => priceAt(c, l, yy))), [c, T]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxDev = Math.max(10, ...grid.flat().map((p) => Math.abs(p - 100)));
  const proj = (i: number, j: number, p: number): [number, number] => {
    const x = (i / (YS.length - 1)) * 2 - 1; // yield
    const z = (j / T) * 2 - 1; // years left
    const h = ((p - 100) / maxDev) * 0.9;
    const cx = x * Math.cos(yaw) - z * Math.sin(yaw);
    const cz = x * Math.sin(yaw) + z * Math.cos(yaw);
    const sy2 = h * Math.cos(pitch) - cz * Math.sin(pitch);
    return [W / 2 + cx * 175, H / 2 - sy2 * 120 + 10];
  };
  const tone = (p: number) => (p > 100.05 ? "var(--color-navy)" : p < 99.95 ? "var(--color-mistake)" : "var(--color-ink)");
  const segs: { d: string; c: string }[] = [];
  for (let i = 0; i < YS.length; i++)
    for (let j = 0; j < LS.length; j++) {
      const p = grid[i][j];
      if (i + 1 < YS.length) segs.push({ d: path([proj(i, j, p), proj(i + 1, j, grid[i + 1][j])]), c: tone((p + grid[i + 1][j]) / 2) });
      if (j + 1 < LS.length) segs.push({ d: path([proj(i, j, p), proj(i, j + 1, grid[i][j + 1])]), c: tone((p + grid[i][j + 1]) / 2) });
    }
  const yi = y * 100;
  const pathAt = LS.map((l) => {
    const p = priceAt(c, l, y);
    return proj(yi, l, p);
  });
  const parRect = [proj(0, 0, 100), proj(12, 0, 100), proj(12, T, 100), proj(0, T, 100), proj(0, 0, 100)];
  const today = priceAt(c, T, y);
  const mid = priceAt(c, Math.round(T / 2), y);
  const onKey = (e: React.KeyboardEvent) => {
    const k = 0.12;
    if (e.key === "ArrowLeft") setYaw((a) => a - k);
    else if (e.key === "ArrowRight") setYaw((a) => a + k);
    else if (e.key === "ArrowUp") setPitch((a) => Math.min(1.25, a + k));
    else if (e.key === "ArrowDown") setPitch((a) => Math.max(0.1, a - k));
    else return;
    e.preventDefault();
  };
  return (
    <div>
      <div dir="ltr" className="relative overflow-x-auto rounded-xl border border-lines bg-paper">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full min-w-[460px] cursor-grab touch-none select-none active:cursor-grabbing"
          tabIndex={0}
          role="img"
          aria-label={`משטח תלת־ממדי של מחיר האג״ח לפי תשואה ושנים לפדיון. בתשואה ${P(y)} המחיר היום ${N(today)} ובפדיון 100. חיצים מסובבים.`}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            setYaw((a) => a + (e.clientX - drag.current!.x) * 0.008);
            setPitch((a) => Math.max(0.1, Math.min(1.25, a + (e.clientY - drag.current!.y) * 0.006)));
            drag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <path d={path(parRect)} fill="color-mix(in oklab, var(--color-graphite) 10%, transparent)" stroke="var(--color-graphite)" strokeDasharray="4 4" />
          {segs.map((s, k) => (
            <path key={k} d={s.d} stroke={s.c} strokeWidth="1" opacity="0.75" fill="none" />
          ))}
          <path d={path(pathAt)} stroke="var(--color-ink)" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.9" />
          <path d={path(pathAt)} stroke="var(--color-lime)" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx={pathAt[T][0]} cy={pathAt[T][1]} r="6" fill="var(--color-lime)" stroke="var(--color-ink)" strokeWidth="2" />
          <circle cx={pathAt[0][0]} cy={pathAt[0][1]} r="5" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2" />
          <g fontSize="10" fontWeight="700" direction="rtl">
            <text x={proj(12, 0, 100)[0] + 8} y={proj(12, 0, 100)[1] + 4} fill="var(--color-muted)" textAnchor="end">תשואה 12%</text>
            <text x={proj(0, 0, 100)[0] - 8} y={proj(0, 0, 100)[1] + 14} fill="var(--color-muted)" textAnchor="start">תשואה 0%</text>
            <text x={proj(0, T, 100)[0]} y={proj(0, T, 100)[1] - 8} fill="var(--color-muted)" textAnchor="middle">{`${T} שנים לפדיון`}</text>
            <text x={pathAt[0][0]} y={pathAt[0][1] - 10} fill="var(--color-ink)" textAnchor="middle">פדיון · 100</text>
          </g>
        </svg>
        <p className="pointer-events-none absolute bottom-2 start-3 m-0 text-[10px] font-bold text-muted" dir="rtl">
          גררו (או חיצים) כדי לסובב · <span className="text-navy">כחול = פרמיה</span> · <span className="text-mistake">אדום = ניכיון</span>
        </p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Slider label="תשואת השוק" value={y} min={0} max={0.12} step={0.01} onChange={setY} fmt={(x) => P(x, 0)} />
        <Slider label="קופון" value={c} min={0} max={0.12} step={0.005} onChange={setC} fmt={(x) => P(x, 1)} />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Readout label="מחיר היום" value={N(today)} tone={today > 100.05 ? "ink" : today < 99.95 ? "bad" : "ink"} />
        <Readout label="באמצע הדרך" value={N(mid)} />
        <Readout label="בפדיון" value="100.00" />
      </div>
      <p className="m-0 mt-3 text-sm leading-relaxed text-ink">
        הקו המסומן הוא המסלול של האג״ח שלך: {c > y ? "קופון מעל התשואה — מתחילה בפרמיה ויורדת" : c < y ? "קופון מתחת לתשואה — מתחילה בניכיון ועולה" : "קופון שווה לתשואה — נשארת על 100"} אל 100 ביום הפדיון.
      </p>
    </div>
  );
}

// ── Spot curve → forwards → YTM (coupon effect) ───────────────────────────
function SpotForward({ v }: { v: Visual }) {
  const init = [1, 2, 3, 4, 5].map((k) => (v.params[`r${k}`] ?? 3 + k * 0.5) / 100);
  const [spots, setSpots] = useState(init);
  const [c, setC] = useState((v.params.coupon ?? 5) / 100);
  const fw = useMemo(() => forwards(spots), [spots]);
  const ytms = useMemo(() => [1, 2, 3, 4, 5].map((t) => ytm(priceFromSpots(flows(c, t), spots), flows(c, t))), [spots, c]);
  const W = 560;
  const H = 260;
  const pad = { l: 44, r: 14, t: 22, b: 30 };
  const all = [...spots, ...fw, ...ytms];
  const lo = Math.max(-0.01, Math.floor(Math.min(...all) * 100 - 1) / 100);
  const hi = Math.ceil(Math.max(...all) * 100 + 1) / 100;
  const xr = useMemo<[number, number]>(() => [0.5, 5.5], []);
  const yr = useMemo<[number, number]>(() => [lo, hi], [lo, hi]);
  const { sx, sy } = useFrame(W, H, pad, xr, yr);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const setAt = (i: number, r: number) => setSpots((s) => s.map((x, k) => (k === i ? Math.max(-0.01, Math.min(0.15, Math.round(r * 2000) / 2000)) : x)));
  const fromEvent = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const b = svg.getBoundingClientRect();
    const yy = ((e.clientY - b.top) / b.height) * H;
    return yr[0] + ((H - pad.b - yy) / (H - pad.t - pad.b)) * (yr[1] - yr[0]);
  };
  const price5 = priceFromSpots(flows(c, 5), spots);
  return (
    <div>
      <div dir="ltr" className="overflow-x-auto rounded-xl border border-lines bg-paper">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full min-w-[460px] touch-none select-none"
          role="img"
          aria-label="עקום ריביות ספוט, ריביות פורוורד ותשואות לפדיון"
          onPointerMove={(e) => {
            if (dragging.current === null) return;
            const r = fromEvent(e);
            if (r !== null) setAt(dragging.current, r);
          }}
          onPointerUp={() => (dragging.current = null)}
          onPointerLeave={() => (dragging.current = null)}
        >
          <Axes
            w={W}
            h={H}
            pad={pad}
            sx={sx}
            sy={sy}
            xTicks={[1, 2, 3, 4, 5].map((k) => ({ v: k, t: `${k}` }))}
            yTicks={[lo, (lo + hi) / 2, hi].map((k) => ({ v: k, t: P(k, 1) }))}
            xLabel="שנים"
            yLabel="ריבית"
          />
          {fw.map((f, i) => (
            <rect
              key={i}
              x={sx(i + 1) - 16}
              y={Math.min(sy(f), sy(Math.max(lo, 0)))}
              width="32"
              height={Math.abs(sy(Math.max(lo, 0)) - sy(f))}
              fill="color-mix(in oklab, var(--color-navy) 16%, transparent)"
              stroke="var(--color-navy)"
              strokeWidth="1"
            />
          ))}
          <path d={path(ytms.map((r, i) => [sx(i + 1), sy(r)]))} fill="none" stroke="var(--color-orange)" strokeWidth="2" strokeDasharray="6 4" />
          <path d={path(spots.map((r, i) => [sx(i + 1), sy(r)]))} fill="none" stroke="var(--color-ink)" strokeWidth="2.4" />
          {spots.map((r, i) => (
            <circle
              key={i}
              cx={sx(i + 1)}
              cy={sy(r)}
              r="8"
              fill="var(--color-lime)"
              stroke="var(--color-ink)"
              strokeWidth="2"
              className="cursor-ns-resize"
              onPointerDown={(e) => {
                (e.target as Element).setPointerCapture?.(e.pointerId);
                dragging.current = i;
              }}
            />
          ))}
          <g fontSize="10" fontWeight="700" direction="rtl">
            <text x={W - pad.r} y={pad.t + 10} textAnchor="start" fill="var(--color-ink)">● ספוט (גררו נקודה)</text>
            <text x={W - pad.r} y={pad.t + 24} textAnchor="start" fill="var(--color-navy)">▮ פורוורד לאותה שנה</text>
            <text x={W - pad.r} y={pad.t + 38} textAnchor="start" fill="var(--color-orange)">- - תשואה לפדיון של אג״ח עם קופון</text>
          </g>
        </svg>
      </div>
      <fieldset className="mt-3 grid grid-cols-2 gap-3 border-0 p-0 sm:grid-cols-6">
        <legend className="sr-only">ריביות ספוט</legend>
        {spots.map((r, i) => (
          <Slider key={i} label={`R${i + 1}`} value={r} min={-0.01} max={0.15} step={0.0005} onChange={(x) => setAt(i, x)} fmt={(x) => P(x, 2)} />
        ))}
        <Slider label="קופון" value={c} min={0} max={0.12} step={0.005} onChange={setC} fmt={(x) => P(x, 1)} />
      </fieldset>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Readout label="f(1→2)" value={P(fw[1], 2)} />
        <Readout label="f(4→5)" value={P(fw[4], 2)} />
        <Readout label="מחיר אג״ח 5 שנים" value={N(price5)} />
        <Readout label="התשואה לפדיון שלה" value={P(ytms[4], 2)} />
      </div>
      <p className="m-0 mt-3 text-sm leading-relaxed text-ink">
        {spots[4] > spots[0] ? "העקום עולה: הפורוורד (השולי) מעל הספוט (הממוצע), והתשואה לפדיון של אג״ח עם קופון נמוכה מהספוט — אפקט הקופון." : spots[4] < spots[0] ? "העקום יורד: הפורוורד מתחת לספוט, והתשואה לפדיון של אג״ח עם קופון גבוהה מהספוט." : "עקום שטוח: ספוט, פורוורד ותשואה לפדיון — הכל שווה."}
      </p>
    </div>
  );
}

// ── Compounding: APR → EAR ────────────────────────────────────────────────
function Compounding({ v }: { v: Visual }) {
  const [apr, setApr] = useState((v.params.apr ?? 6) / 100);
  const ks: { k: number; he: string }[] = [
    { k: 1, he: "שנתית" },
    { k: 2, he: "חצי־שנתית" },
    { k: 4, he: "רבעונית" },
    { k: 12, he: "חודשית" },
    { k: 365, he: "יומית" },
    { k: Infinity, he: "רציפה" },
  ];
  const vals = ks.map((x) => ear(apr, x.k));
  const top = Math.max(...vals) || 0.01;
  return (
    <div>
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-6">
        {ks.map((x, i) => (
          <li key={x.he} className="flex flex-col items-center">
            <div className="flex h-40 w-full items-end justify-center rounded-lg border border-lines bg-paper p-1.5">
              <div
                className="w-9 rounded-t-md border-[1.5px] border-ink bg-lime transition-[height] duration-300"
                style={{ height: `${Math.max(4, (vals[i] / top) * 100)}%` }}
              />
            </div>
            <bdi dir="ltr" className="mt-1 font-mono text-xs font-bold text-ink">
              {P(vals[i], 3)}
            </bdi>
            <span className="text-[11px] font-bold text-muted">{x.he}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 max-w-sm">
        <Slider label="ריבית נקובה שנתית (APR)" value={apr} min={0} max={0.2} step={0.0025} onChange={setApr} fmt={(x) => P(x, 2)} />
      </div>
      <p className="m-0 mt-3 text-sm leading-relaxed text-ink">
        אותה ריבית נקובה, שש ריביות אפקטיביות. הפער בין שנתית לרציפה כאן:{" "}
        <bdi dir="ltr" className="font-mono font-bold text-navy">{P(vals[5] - vals[0], 3)}</bdi> — וככל שהריבית גבוהה יותר, הפער גדל.
      </p>
    </div>
  );
}

// ── Reinvestment: where the money at maturity comes from ──────────────────
function Reinvestment({ v }: { v: Visual }) {
  const c = (v.params.coupon ?? 8) / 100;
  const n = v.params.years ?? 3;
  const [r, setR] = useState((v.params.reinvest ?? 2) / 100);
  const out = reinvest(c, n, r);
  const promised = 100 * (1 + out.ytm) ** n;
  const top = Math.max(out.total, promised, reinvest(c, n, 0.15).total);
  const h = (x: number) => `${(x / top) * 100}%`;
  const curve = useMemo(() => Array.from({ length: 31 }, (_, k) => reinvest(c, n, k / 200).realized), [c, n]);
  const W = 260;
  const H = 150;
  const pad = { l: 36, r: 8, t: 14, b: 24 };
  const xr = useMemo<[number, number]>(() => [0, 0.15], []);
  const yr = useMemo<[number, number]>(() => [Math.min(...curve) - 0.002, Math.max(...curve) + 0.002], [curve]);
  const { sx, sy } = useFrame(W, H, pad, xr, yr);
  return (
    <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
      <div className="flex flex-col items-center">
        <div className="relative flex h-56 w-24 flex-col-reverse overflow-hidden rounded-md border-[1.5px] border-ink bg-paper">
          <div style={{ height: h(out.principal) }} className="grid place-items-center bg-canvas text-[10px] font-bold text-ink">קרן</div>
          <div style={{ height: h(out.coupons) }} className="grid place-items-center border-t border-ink bg-hl text-[10px] font-bold text-ink">קופונים</div>
          <div style={{ height: h(Math.max(0, out.interestOnInterest)) }} className="border-t border-ink bg-lime transition-[height] duration-300" />
          <div className="absolute inset-x-0 border-t-2 border-dashed border-navy" style={{ bottom: h(promised) }} aria-hidden />
        </div>
        <p className="m-0 mt-1 text-center text-[11px] font-bold text-muted">
          בסוף שנה {n}: <bdi dir="ltr" className="font-mono text-ink">{N(out.total)}</bdi>
          <br />
          <span className="text-navy">קו מקווקו = מה שהתשואה לפדיון ״מבטיחה״</span>
        </p>
      </div>
      <div>
        <div dir="ltr" className="overflow-x-auto rounded-xl border border-lines bg-paper">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[460px]" role="img" aria-label="תשואה בפועל כפונקציה של ריבית ההשקעה מחדש" style={{ minWidth: 0 }}>
            <Axes
              w={W}
              h={H}
              pad={pad}
              sx={sx}
              sy={sy}
              xTicks={[0, 0.05, 0.1, 0.15].map((k) => ({ v: k, t: P(k, 0) }))}
              yTicks={[yr[0], yr[1]].map((k) => ({ v: k, t: P(k, 1) }))}
              xLabel="ריבית השקעה מחדש"
              yLabel="תשואה בפועל"
            />
            <line x1={pad.l} x2={W - pad.r} y1={sy(out.ytm)} y2={sy(out.ytm)} stroke="var(--color-navy)" strokeDasharray="5 4" />
            <path d={path(curve.map((x, k) => [sx(k / 200), sy(x)]))} fill="none" stroke="var(--color-ink)" strokeWidth="2" />
            <circle cx={sx(r)} cy={sy(out.realized)} r="6" fill="var(--color-lime)" stroke="var(--color-ink)" strokeWidth="2" />
          </svg>
        </div>
        <div className="mt-3">
          <Slider label="ריבית ההשקעה מחדש" value={r} min={0} max={0.15} step={0.0025} onChange={setR} fmt={(x) => P(x, 2)} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Readout label="תשואה לפדיון" value={P(out.ytm, 2)} />
          <Readout label="תשואה בפועל" value={P(out.realized, 2)} tone={out.realized < out.ytm - 1e-6 ? "bad" : out.realized > out.ytm + 1e-6 ? "good" : "ink"} />
        </div>
      </div>
    </div>
  );
}

// ── Concept web: topic in the middle, its ideas around, its links outside ─
function ConceptWeb({ pack, block, topics }: { pack: CoursePack; block: Block; topics: TopicMastery[] | null }) {
  const [pick, setPick] = useState(0);
  const concepts = block.concepts.slice(0, 6);
  const byId = new Map(pack.blocks.map((b) => [b.id, b]));
  const status = new Map((topics ?? []).map((t) => [t.blockId, t.status]));
  const from = block.prerequisites.map((p) => byId.get(p.blockId)).filter(Boolean) as Block[];
  const to = pack.blocks.filter((b) => b.prerequisites.some((p) => p.blockId === block.id));
  const pos = concepts.map((_, i) => {
    const a = -Math.PI / 2 + (i / Math.max(1, concepts.length)) * Math.PI * 2;
    return { x: 50 + Math.cos(a) * 30, y: 50 + Math.sin(a) * 34 };
  });
  const sel = concepts[pick];
  return (
    <div>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-lines bg-paper sm:aspect-[16/8]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          {pos.map((p, i) => (
            <line key={i} x1="50" y1="50" x2={p.x} y2={p.y} stroke={i === pick ? "var(--color-ink)" : "var(--color-lines)"} strokeWidth={i === pick ? 0.6 : 0.4} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="absolute start-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rtl:translate-x-1/2">
          <span className="hl block max-w-[11rem] text-center font-display text-sm font-black leading-tight text-ink sm:text-base">{block.title}</span>
        </div>
        {concepts.map((cpt, i) => (
          <button
            key={cpt.term}
            type="button"
            onClick={() => setPick(i)}
            aria-pressed={i === pick}
            className={`absolute z-10 max-w-[38%] -translate-x-1/2 -translate-y-1/2 rounded-md border-[1.5px] px-2 py-1 text-[11px] font-bold leading-tight sm:text-xs ${i === pick ? "border-ink bg-lime text-ink" : "border-ink bg-paper text-ink hover:bg-canvas"}`}
            style={{ left: `${pos[i].x}%`, top: `${pos[i].y}%` }}
          >
            {cpt.term}
          </button>
        ))}
      </div>
      {sel && (
        <p key={pick} className="sheet-in m-0 mt-3 text-sm leading-relaxed text-ink">
          <span className="hl font-bold">{sel.term}</span> — {sel.explanation}
        </p>
      )}
      {(from.length > 0 || to.length > 0) && (
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          {from.length > 0 && (
            <div>
              <p className="m-0 font-bold text-muted">נשען על</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {from.map((b) => (
                  <TopicChip key={b.id} pack={pack} b={b} st={status.get(b.id)} />
                ))}
              </div>
            </div>
          )}
          {to.length > 0 && (
            <div>
              <p className="m-0 font-bold text-muted">פותח את</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {to.map((b) => (
                  <TopicChip key={b.id} pack={pack} b={b} st={status.get(b.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TopicChip({ pack, b, st }: { pack: CoursePack; b: Block; st?: TopicMastery["status"] }) {
  const s = st ?? "unexplored";
  return (
    <Link
      href={`/study/${pack.course.id}/${b.id}`}
      className={`inline-flex items-center gap-1.5 rounded-md border-[1.5px] bg-paper px-2 py-1 font-bold text-ink hover:bg-canvas ${s === "unexplored" || s === "insufficient" ? "pencil" : "border-ink"}`}
    >
      <span aria-hidden className="h-2.5 w-2.5 rounded-sm border border-ink" style={{ background: INSTRUMENT[s].fill }} />
      {b.title}
      <span className="sr-only"> · {STATUS[s].he}</span>
    </Link>
  );
}

export function TopicVisual({ pack, block, topics }: { pack: CoursePack; block: Block; topics: TopicMastery[] | null }) {
  const v: Visual = block.visual ?? { kind: "concept-web", params: {} };
  switch (v.kind) {
    case "price-yield":
      return <PriceYield v={v} />;
    case "pull-to-par":
      return <PullToPar v={v} />;
    case "spot-forward":
      return <SpotForward v={v} />;
    case "compounding":
      return <Compounding v={v} />;
    case "reinvestment":
      return <Reinvestment v={v} />;
    default:
      return <ConceptWeb pack={pack} block={block} topics={topics} />;
  }
}

export const VISUAL_TITLE: Record<Visual["kind"], string> = {
  "price-yield": "מחיר מול תשואה — הזיזו את התשואה",
  "pull-to-par": "המסלול אל הפדיון — בתלת־ממד",
  "spot-forward": "עקום הספוט ומה נגזר ממנו",
  compounding: "אותה ריבית, תדירות צבירה שונה",
  reinvestment: "מאיפה מגיע הכסף ביום הפדיון",
  "concept-web": "מפת המושגים של הנושא",
};
