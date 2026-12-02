"use client";

import { useState } from "react";
import { LEVELS, LEVEL_LABEL, type MountainCell } from "@/lib/learner/mountain";
import { CONFIDENCE, masteryColor, pct, truncate } from "@/components/learn/status";

/**
 * Knowledge Mountain — an isometric relief of mastery:
 *   X topics · Y demand level (recall → apply → exam conditions) · Z mastery.
 * Peaks = evidence of mastery; valleys = gaps; flat hatched tiles = NO
 * DATA (never drawn as a low value). Rotate swaps the viewing corner.
 * A plain heat-table is one click away as the accessible 2D twin.
 */

const TILE = 46;
const MAX_H = 96;

export function KnowledgeMountain({
  cells,
  isHe,
  isRtl,
  onSelect,
}: {
  cells: MountainCell[];
  isHe: boolean;
  isRtl: boolean;
  onSelect: (blockId: string) => void;
}) {
  const [view, setView] = useState<"3d" | "table">("3d");
  const [angle, setAngle] = useState(0); // 0..3
  const topics = [...new Map(cells.map((c) => [c.blockId, c.title])).entries()];

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={isHe ? "תצוגה" : "View"} className="flex gap-1.5">
          <button type="button" role="tab" aria-selected={view === "3d"} onClick={() => setView("3d")} className={`nb-pill text-[11px] ${view === "3d" ? "nb-pill-blue" : ""}`}>
            {isHe ? "תלת־ממד" : "3D"}
          </button>
          <button type="button" role="tab" aria-selected={view === "table"} onClick={() => setView("table")} className={`nb-pill text-[11px] ${view === "table" ? "nb-pill-blue" : ""}`}>
            {isHe ? "טבלה (נגיש)" : "Table (accessible)"}
          </button>
        </div>
        {view === "3d" && (
          <button type="button" onClick={() => setAngle((a) => (a + 1) % 4)} className="nb-btn px-2.5 py-1 text-xs">
            ⟲ {isHe ? "סובב" : "Rotate"}
          </button>
        )}
      </div>
      {view === "3d" ? (
        <>
          <div className="overflow-x-auto">
            <Iso cells={cells} topics={topics} angle={angle} isHe={isHe} isRtl={isRtl} onSelect={onSelect} />
          </div>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-x-3 gap-y-1 p-0 text-[11px] text-muted">
            {topics.map(([id, title]) => (
              <li key={id}>
                <button type="button" onClick={() => onSelect(id)} className="hover:text-ink hover:underline">
                  <b className="text-ink">{id}</b> {truncate(title.split(/[:—]/)[0].trim(), 28)}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <HeatTable cells={cells} topics={topics} isHe={isHe} onSelect={onSelect} />
      )}
    </div>
  );
}

function Iso({
  cells,
  topics,
  angle,
  isHe,
  isRtl,
  onSelect,
}: {
  cells: MountainCell[];
  topics: [string, string][];
  angle: number;
  isHe: boolean;
  isRtl: boolean;
  onSelect: (id: string) => void;
}) {
  const nCols = topics.length;
  const nRows = LEVELS.length;
  const flipCols = isRtl !== (angle === 1 || angle === 2);
  const flipRows = angle >= 2;
  const colIdx = (id: string) => {
    const i = topics.findIndex(([b]) => b === id);
    return flipCols ? nCols - 1 - i : i;
  };
  const rowIdx = (lv: string) => {
    const i = LEVELS.indexOf(lv as (typeof LEVELS)[number]);
    return flipRows ? nRows - 1 - i : i;
  };
  // isometric projection
  const cx = (c: number, r: number) => 60 + (c + r) * TILE * 0.87;
  const cy = (c: number, r: number) => 40 + MAX_H + (r - c) * TILE * 0.5 + nCols * TILE * 0.5;
  const W = cx(nCols, nRows) + 60;
  const H = cy(0, nRows) + 70;

  const sorted = cells
    .map((c) => ({ c, col: colIdx(c.blockId), row: rowIdx(c.level) }))
    // painter's order: back (high col − row) first
    .sort((a, b) => b.col - b.row - (a.col - a.row) || a.row - b.row);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={isHe ? "הר הידע" : "Knowledge mountain"}>
      <defs>
        <pattern id="mt-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-muted)" strokeWidth="1.2" opacity="0.5" />
        </pattern>
      </defs>
      {sorted.map(({ c, col, row }) => {
        const x0 = cx(col, row);
        const y0 = cy(col, row);
        const hw = TILE * 0.87 * 0.5;
        const hh = TILE * 0.5 * 0.5;
        const known = c.mastery !== null;
        const h = known ? 8 + (c.mastery as number) * MAX_H : 0;
        const color = masteryColor(c.mastery);
        const op = CONFIDENCE[c.confidence].opacity;
        // diamond corners of the top face
        const top = (dy: number) =>
          `${x0},${y0 - hh - dy} ${x0 + hw},${y0 - dy} ${x0},${y0 + hh - dy} ${x0 - hw},${y0 - dy}`;
        return (
          <g key={`${c.blockId}-${c.level}`} onClick={() => onSelect(c.blockId)} style={{ cursor: "pointer" }}>
            <title>
              {`${c.title} · ${isHe ? LEVEL_LABEL[c.level].he : LEVEL_LABEL[c.level].en} · ${
                known ? `${pct(c.mastery)} (${c.attempts} ${isHe ? "ניסיונות" : "attempts"}, ${isHe ? CONFIDENCE[c.confidence].he : CONFIDENCE[c.confidence].en})` : isHe ? "אין נתונים" : "no data"
              }`}
            </title>
            {known ? (
              <>
                {/* left face */}
                <polygon points={`${x0 - hw},${y0 - h} ${x0},${y0 + hh - h} ${x0},${y0 + hh} ${x0 - hw},${y0}`} fill={color} fillOpacity={op * 0.75} stroke="var(--color-ink)" strokeWidth="1" />
                {/* right face */}
                <polygon points={`${x0 + hw},${y0 - h} ${x0},${y0 + hh - h} ${x0},${y0 + hh} ${x0 + hw},${y0}`} fill={color} fillOpacity={op * 0.55} stroke="var(--color-ink)" strokeWidth="1" />
                <polygon points={top(h)} fill={color} fillOpacity={op} stroke="var(--color-ink)" strokeWidth="1.2" />
              </>
            ) : (
              <polygon points={top(0)} fill="url(#mt-hatch)" stroke="var(--color-lines)" strokeWidth="1" />
            )}
          </g>
        );
      })}
      {/* axis labels: topic ids along the front edge (full names in the key below) */}
      {topics.map(([id]) => {
        const col = colIdx(id);
        const r = flipRows ? -0.85 : nRows - 0.15;
        return (
          <text key={id} x={cx(col, r)} y={cy(col, r) + 18} fontSize="12" fontWeight="900" fill="var(--color-ink)" textAnchor="middle">
            {id}
          </text>
        );
      })}
      {LEVELS.map((lv) => {
        const row = rowIdx(lv);
        const c = flipCols ? nCols - 0.2 : -0.8;
        return (
          <text key={lv} x={cx(c, row) - 4} y={cy(c, row) + 4} fontSize="10" fontWeight="900" fill="var(--color-navy)" textAnchor="end">
            {isHe ? LEVEL_LABEL[lv].he : LEVEL_LABEL[lv].en}
          </text>
        );
      })}
    </svg>
  );
}

function HeatTable({
  cells,
  topics,
  isHe,
  onSelect,
}: {
  cells: MountainCell[];
  topics: [string, string][];
  isHe: boolean;
  onSelect: (id: string) => void;
}) {
  const get = (id: string, lv: string) => cells.find((c) => c.blockId === id && c.level === lv)!;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <caption className="sr-only">{isHe ? "שליטה לפי נושא ורמת דרישה" : "Mastery by topic and demand level"}</caption>
        <thead>
          <tr>
            <th scope="col" className="p-1.5 text-start font-black text-muted">{isHe ? "נושא" : "Topic"}</th>
            {LEVELS.map((lv) => (
              <th key={lv} scope="col" className="p-1.5 text-center font-black text-muted">
                {isHe ? LEVEL_LABEL[lv].he : LEVEL_LABEL[lv].en}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {topics.map(([id, title]) => (
            <tr key={id} className="border-t border-lines">
              <th scope="row" className="p-1.5 text-start font-bold text-ink">
                <button type="button" onClick={() => onSelect(id)} className="text-start hover:underline">
                  {truncate(title, 40)}
                </button>
              </th>
              {LEVELS.map((lv) => {
                const c = get(id, lv);
                return (
                  <td key={lv} className="p-1 text-center">
                    {c.mastery === null ? (
                      <span className="text-muted">{isHe ? "אין נתונים" : "no data"}</span>
                    ) : (
                      <span
                        className="inline-block min-w-14 rounded-md border-2 px-1.5 py-0.5 font-mono font-bold text-ink"
                        style={{ borderColor: masteryColor(c.mastery), opacity: Math.max(0.6, CONFIDENCE[c.confidence].opacity) }}
                      >
                        {pct(c.mastery)} <span className="text-[9px] text-muted">n={c.attempts}</span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
