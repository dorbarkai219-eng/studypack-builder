"use client";

import type { Feasibility, TunnelStation } from "@/lib/learner/plan";
import { STATUS, pct, truncate } from "@/components/learn/status";

/**
 * The Learning Tunnel — the student's personal path from today to the
 * exam, drawn in perspective (inspired by the discounting-tunnel concept):
 * the near ring is "now", rings recede toward the exam at the vanishing
 * point. Every ring's color is the measured status of that topic; nothing
 * is decorative. An ordered list below is the accessible / mobile twin.
 */

const W = 900;
const H = 300;

export function LearningTunnel({
  stations,
  feasibility,
  isRtl,
  isHe,
  selected,
  onSelect,
}: {
  stations: TunnelStation[];
  feasibility: Feasibility;
  isRtl: boolean;
  isHe: boolean;
  selected: string | null;
  onSelect: (blockId: string) => void;
}) {
  // In RTL the path starts on the right (near) and recedes left; LTR mirrors.
  const X = (x: number) => (isRtl ? x : W - x);
  const near = 800;
  const far = 120;
  const geo = stations.map((s, i) => {
    const sc = 1 / (1 + 0.28 * i); // perspective scale
    const t = 1 - sc;
    const x = near - (near - far) * Math.min(1, t * 1.25);
    return { s, i, sc, x: X(x), ry: 120 * sc, rx: 34 * sc };
  });
  // Topic stations are numbered 1..k (checkpoints/exam are not), same in SVG and list.
  const numbers: number[] = [];
  let k = 0;
  for (const s of stations) numbers.push(s.kind === "topic" ? ++k : 0);
  const youAreHere = stations.findIndex(
    (s) => s.kind === "topic" && s.status !== "mastered",
  );

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={isHe ? "מנהרת הלמידה: הדרך מהיום ועד המבחן" : "Learning tunnel: the path from today to the exam"}
      >
        <defs>
          <radialGradient id="tunnel-depth" cx={isRtl ? "15%" : "85%"} cy="50%" r="80%">
            <stop offset="0%" stopColor="var(--color-ink)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-ink)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="url(#tunnel-depth)" rx="18" />
        {/* guide rails toward the vanishing point */}
        {[-1, 1].map((k) => (
          <line
            key={k}
            x1={X(near)}
            y1={H / 2 + k * 120}
            x2={X(far - 10)}
            y2={H / 2 + k * 8}
            stroke="var(--color-lines)"
            strokeWidth="1.5"
          />
        ))}
        {geo
          .slice()
          .reverse()
          .map(({ s, i, sc, x, rx, ry }) => {
            const isTopic = s.kind === "topic";
            const st = isTopic ? STATUS[s.status ?? "unexplored"] : null;
            const isSel = isTopic && s.blockId === selected;
            const stroke =
              s.kind === "exam" ? "var(--color-ink)" : s.kind === "checkpoint" ? "var(--color-navy)" : st!.stroke;
            const passed = youAreHere >= 0 && i < youAreHere;
            return (
              <g
                key={`${s.kind}-${s.blockId ?? i}`}
                onClick={isTopic && s.blockId ? () => onSelect(s.blockId!) : undefined}
                style={{ cursor: isTopic ? "pointer" : "default" }}
              >
                <title>
                  {s.title}
                  {isTopic ? ` · ${isHe ? st!.he : st!.en} · ${pct(s.mastery)}` : ""}
                  {s.detour ? (isHe ? " · מסלול עוקף: יסוד חסר" : " · detour: missing foundation") : ""}
                </title>
                {s.kind === "exam" ? (
                  <>
                    <circle cx={x} cy={H / 2} r={Math.max(14, 40 * sc)} fill="var(--color-ink)" />
                    <text x={x} y={H / 2 + 4} textAnchor="middle" fontSize="11" fontWeight="900" fill="var(--color-paper)">
                      {isHe ? "מבחן" : "EXAM"}
                    </text>
                  </>
                ) : (
                  <ellipse
                    cx={x}
                    cy={H / 2}
                    rx={rx}
                    ry={ry}
                    fill={passed ? st?.fill ?? "none" : "none"}
                    fillOpacity={passed ? 0.12 : 0}
                    stroke={stroke}
                    strokeWidth={Math.max(1.5, (isSel ? 9 : 6) * sc)}
                    strokeDasharray={
                      s.kind === "checkpoint" || s.status === "unexplored" ? `${8 * sc} ${6 * sc}` : undefined
                    }
                  />
                )}
                {s.detour && (
                  <circle cx={x} cy={H / 2 - ry - 8 * sc} r={Math.max(3, 6 * sc)} fill="var(--color-mistake)" />
                )}
                {isTopic && i < 7 && (
                  <text
                    x={x}
                    y={H / 2 + ry + 14 * Math.max(sc, 0.7)}
                    textAnchor="middle"
                    fontSize={Math.max(9, 13 * sc)}
                    fontWeight="700"
                    fill="var(--color-ink)"
                  >
                    {numbers[i]}
                  </text>
                )}
                {i === youAreHere && (
                  <g>
                    <rect x={x - 40} y={H / 2 - ry - 34} width="80" height="22" rx="11" fill="var(--color-lime)" stroke="var(--color-ink)" strokeWidth="2" />
                    <text x={x} y={H / 2 - ry - 19} textAnchor="middle" fontSize="11" fontWeight="900" fill="var(--color-lime-ink)">
                      {isHe ? "את/ה כאן" : "You are here"}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
      </svg>

      <FeasibilityBar f={feasibility} isHe={isHe} />

      {/* accessible twin + mobile view */}
      <ol className="m-0 mt-4 grid list-none gap-1.5 p-0 sm:grid-cols-2">
        {stations.map((s, i) => {
          if (s.kind !== "topic") {
            return (
              <li key={`k${i}`} className="flex items-center gap-2 text-xs font-bold text-navy">
                <span aria-hidden>{s.kind === "exam" ? "🏁" : "◆"}</span>
                {s.kind === "exam" ? (isHe ? "המבחן" : "The exam") : isHe ? `נקודת ביקורת: ${s.title}` : "Checkpoint mock"}
              </li>
            );
          }
          const st = STATUS[s.status ?? "unexplored"];
          return (
            <li key={s.blockId} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(s.blockId!)}
                aria-pressed={selected === s.blockId}
                className={`flex w-full items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-start text-xs ${
                  selected === s.blockId ? "border-ink bg-canvas" : "border-lines bg-paper hover:border-ink"
                }`}
              >
                <span
                  aria-hidden
                  className="h-3 w-3 flex-none rounded-full border-2"
                  style={{ background: st.fill, borderColor: st.stroke }}
                />
                <span className="font-mono text-[10px] text-muted">{numbers[i]}</span>
                <span className="min-w-0 flex-1 truncate font-bold text-ink" title={s.title}>
                  {truncate(s.title, 46)}
                </span>
                {s.detour && <span className="nb-pill text-[10px]">{isHe ? "עוקף" : "detour"}</span>}
                <span className="text-[10px] font-bold text-muted">{isHe ? st.he : st.en}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function FeasibilityBar({ f, isHe }: { f: Feasibility; isHe: boolean }) {
  const h = (m: number) => `${Math.round(m / 6) / 10}`;
  const label: Record<Feasibility["state"], { he: string; en: string; cls: string }> = {
    realistic: { he: "התוכנית ריאלית", en: "Plan is realistic", cls: "bg-tip-bg text-tip border-tip" },
    tight: { he: "צפוף — אפשרי עם עקביות", en: "Tight — doable with consistency", cls: "bg-example-bg text-example border-example" },
    unrealistic: { he: "לא ריאלי בקצב הנוכחי", en: "Not realistic at this pace", cls: "bg-mistake-bg text-mistake border-mistake" },
    past: { he: "תאריך המבחן עבר — עדכן/י תאריך", en: "Exam date has passed — update it", cls: "bg-canvas text-muted border-lines" },
    unknown: { he: "לא ידוע", en: "Unknown", cls: "bg-canvas text-muted border-lines" },
  };
  const l = label[f.state];
  const ratio = f.availableMinutes > 0 ? Math.min(1.5, f.neededMinutes / f.availableMinutes) : 1.5;
  return (
    <div className={`mt-3 rounded-xl border-2 px-3 py-2 text-xs ${l.cls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-black">{isHe ? l.he : l.en}</span>
        {f.state !== "past" && (
          <span className="font-bold text-ink">
            {isHe
              ? `נדרש כ-${h(f.neededMinutes)} ש׳ · זמין ${h(f.availableMinutes)} ש׳ ב-${Math.max(0, f.daysLeft) + 1} ימים`
              : `~${h(f.neededMinutes)}h needed · ${h(f.availableMinutes)}h available over ${Math.max(0, f.daysLeft) + 1} days`}
          </span>
        )}
      </div>
      {f.state !== "past" && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-paper" aria-hidden>
          <div className="h-full rounded-full bg-current" style={{ width: `${Math.round((Math.min(ratio, 1.5) / 1.5) * 100)}%` }} />
        </div>
      )}
      <p className="m-0 mt-1 text-[10px] text-muted">
        {isHe
          ? "הערכת זמן לפי הנחה מתועדת: ~40 דק׳ לנושא + 20 לכל כוכב, מוכפל במצב השליטה. לא מדידה."
          : "Time estimate from a documented assumption (~40 min/topic + 20 per star, scaled by mastery). Not a measurement."}
      </p>
    </div>
  );
}
