"use client";

import { useMemo } from "react";
import type { CoursePack } from "@/lib/coursepack/schema";
import { depths, sortedBlocks } from "@/lib/learner/topics";
import type { TopicMastery } from "@/lib/learner/types";
import { CONFIDENCE, STATUS, pct, truncate } from "@/components/learn/status";

/**
 * Knowledge Map — the course as a constellation. Columns follow the
 * prerequisite depth (foundations first, in reading direction); each star
 * is a topic, sized by exam weight, colored by measured status, with a
 * mastery arc that only appears once there is enough evidence. Unexplored
 * topics are drawn as dashed "fog". Edges are dependencies: solid =
 * verified in the materials, dashed = inferred (labelled in the legend).
 *
 * Decision: 2D, not 3D. A 3D orbit view looked impressive in sketches but
 * hid labels and edges behind each other; the map is a navigation tool
 * first (spec §6), so legibility wins. Depth is carried by layout instead.
 */

const W = 900;
const COL_PAD = 70;

export function KnowledgeMap({
  pack,
  topics,
  selected,
  onSelect,
  isHe,
}: {
  pack: CoursePack;
  topics: TopicMastery[];
  selected: string | null;
  onSelect: (id: string) => void;
  isHe: boolean;
}) {
  const isRtl = pack.course.direction === "rtl";
  const layout = useMemo(() => {
    const d = depths(pack);
    const cols = new Map<number, string[]>();
    for (const b of sortedBlocks(pack)) {
      const k = d.get(b.id) ?? 0;
      cols.set(k, [...(cols.get(k) ?? []), b.id]);
    }
    const maxDepth = Math.max(0, ...cols.keys());
    const maxRows = Math.max(1, ...[...cols.values()].map((c) => c.length));
    const H = Math.max(220, maxRows * 92 + 50);
    const colW = maxDepth > 0 ? (W - 2 * COL_PAD) / maxDepth : 0;
    const pos = new Map<string, { x: number; y: number }>();
    for (const [depth, ids] of cols) {
      const x0 = maxDepth > 0 ? COL_PAD + depth * colW : W / 2;
      const x = isRtl ? W - x0 : x0;
      ids.forEach((id, j) => {
        const y = ((j + 1) * H) / (ids.length + 1);
        // gentle zig-zag so labels in neighbouring columns don't collide
        pos.set(id, { x, y: y + (depth % 2 ? 14 : -6) });
      });
    }
    return { pos, H };
  }, [pack, isRtl]);

  const byId = new Map(topics.map((t) => [t.blockId, t]));
  const { pos, H } = layout;

  return (
    <div>
      <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[620px]"
        role="group"
        aria-label={isHe ? "מפת הידע של הקורס" : "Course knowledge map"}
      >
        <defs>
          <filter id="km-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {/* dependency edges */}
        {pack.blocks.flatMap((b) =>
          b.prerequisites.map((p) => {
            const a = pos.get(p.blockId);
            const c = pos.get(b.id);
            if (!a || !c) return null;
            const mx = (a.x + c.x) / 2;
            const hot = selected === b.id || selected === p.blockId;
            return (
              <path
                key={`${p.blockId}-${b.id}`}
                d={`M${a.x},${a.y} C${mx},${a.y} ${mx},${c.y} ${c.x},${c.y}`}
                fill="none"
                stroke={hot ? "var(--color-navy)" : "var(--color-lines)"}
                strokeWidth={hot ? 3 : 2}
                strokeDasharray={p.status === "verified" ? undefined : "6 6"}
              />
            );
          }),
        )}
        {/* topic stars */}
        {sortedBlocks(pack).map((b) => {
          const p = pos.get(b.id)!;
          const t = byId.get(b.id);
          const status = t?.status ?? "unexplored";
          const st = STATUS[status];
          const r = 16 + b.starLevel * 6;
          const conf = CONFIDENCE[t?.confidence ?? "none"];
          const judged = status !== "unexplored" && status !== "insufficient";
          const m = t?.mastery ?? 0;
          const circ = 2 * Math.PI * (r + 6);
          const isSel = selected === b.id;
          return (
            <g
              key={b.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSel}
              aria-label={`${b.title}: ${isHe ? st.he : st.en}${judged ? `, ${pct(t?.mastery)}` : ""}`}
              onClick={() => onSelect(b.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(b.id);
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>circle.km-core]:stroke-[5]"
            >
              {status === "mastered" && (
                <circle cx={p.x} cy={p.y} r={r + 8} fill="var(--color-lime)" opacity="0.55" filter="url(#km-glow)" />
              )}
              {judged && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={r + 6}
                  fill="none"
                  stroke={st.stroke}
                  strokeWidth="4"
                  strokeDasharray={`${circ * m} ${circ}`}
                  transform={`rotate(-90 ${p.x} ${p.y})`}
                  opacity={conf.opacity}
                />
              )}
              <circle
                className="km-core"
                cx={p.x}
                cy={p.y}
                r={r}
                fill={st.fill}
                fillOpacity={status === "unexplored" ? 1 : Math.max(0.35, conf.opacity)}
                stroke={isSel ? "var(--color-ink)" : st.stroke}
                strokeWidth={isSel ? 4 : 2}
                strokeDasharray={status === "unexplored" ? "4 4" : undefined}
              />
              <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize="12" fontWeight="900" fill="var(--color-ink)">
                {b.id.length <= 2 ? b.id : "•"}
              </text>
              <text
                x={p.x}
                y={p.y + r + 20}
                textAnchor="middle"
                fontSize="12"
                fontWeight={isSel ? 900 : 700}
                fill="var(--color-ink)"
              >
                {truncate(b.title.split(/[:—]/)[0].trim(), 24)}
              </text>
              <title>{b.title}</title>
            </g>
          );
        })}
      </svg>
      </div>
      <Legend isHe={isHe} />
    </div>
  );
}

function Legend({ isHe }: { isHe: boolean }) {
  const order = ["mastered", "developing", "fading", "weak", "insufficient", "unexplored"] as const;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
      {order.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-3 w-3 rounded-full border-2"
            style={{ background: STATUS[k].fill, borderColor: STATUS[k].stroke, borderStyle: k === "unexplored" ? "dashed" : "solid" }}
          />
          {isHe ? STATUS[k].he : STATUS[k].en}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <svg width="26" height="6" aria-hidden><line x1="0" y1="3" x2="26" y2="3" stroke="currentColor" strokeWidth="2" strokeDasharray="5 4" /></svg>
        {isHe ? "תלות מוסקת" : "inferred dependency"}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <svg width="26" height="6" aria-hidden><line x1="0" y1="3" x2="26" y2="3" stroke="currentColor" strokeWidth="2" /></svg>
        {isHe ? "תלות מאומתת" : "verified dependency"}
      </span>
      <span>{isHe ? "· קשת = שליטה משוערת · שקיפות = רמת ודאות" : "· arc = estimated mastery · opacity = confidence"}</span>
    </div>
  );
}
