import type { Block, CoursePack, QuizQuestion } from "@/lib/coursepack/schema";

/**
 * Topic graph helpers: map evidence to blocks and order blocks along
 * prerequisite edges. Pure.
 */

export function sortedBlocks(pack: CoursePack): Block[] {
  return pack.blocks.slice().sort((a, b) => a.order - b.order);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/["'׳״`()[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Which block does a quiz question assess?
 * 1. explicit `blockId` (authored / ingested)
 * 2. the question's `topic` contained in a block title (or vice-versa)
 * 3. null — the answer still counts toward overall stats, never toward a
 *    guessed topic (we don't fabricate a mapping).
 */
export function questionBlockId(pack: CoursePack, q: QuizQuestion): string | null {
  if (q.blockId && pack.blocks.some((b) => b.id === q.blockId)) return q.blockId;
  if (!q.topic) return null;
  const t = norm(q.topic);
  if (t.length < 3) return null;
  const hit = pack.blocks.find((b) => {
    const hay = norm(`${b.title} ${b.enTitle ?? ""}`);
    return hay.includes(t) || t.includes(norm(b.title));
  });
  return hit?.id ?? null;
}

/** Flashcard ids are `c:{block}:{i}` / `f:{block}:{i}` / `p:{i}`. */
export function cardBlockId(cardId: string): string | null {
  const m = /^[cf]:(.+):\d+$/.exec(cardId);
  return m ? m[1] : null;
}

/** Practice items live on blocks. */
export function practiceBlockId(pack: CoursePack, itemId: string): string | null {
  for (const b of pack.blocks) if (b.practiceItems.some((p) => p.id === itemId)) return b.id;
  return null;
}

/**
 * Topological order over prerequisite edges, ties broken by course order.
 * Edges to unknown blocks and cycles are ignored (a cycle falls back to
 * course order instead of crashing).
 */
export function topoOrder(pack: CoursePack): Block[] {
  const blocks = sortedBlocks(pack);
  const ids = new Set(blocks.map((b) => b.id));
  const indeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const b of blocks) {
    indeg.set(b.id, 0);
    out.set(b.id, []);
  }
  for (const b of blocks) {
    for (const p of b.prerequisites) {
      if (!ids.has(p.blockId) || p.blockId === b.id) continue;
      out.get(p.blockId)!.push(b.id);
      indeg.set(b.id, (indeg.get(b.id) ?? 0) + 1);
    }
  }
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const ready = blocks.filter((b) => indeg.get(b.id) === 0);
  const result: Block[] = [];
  while (ready.length) {
    ready.sort((a, b) => a.order - b.order);
    const b = ready.shift()!;
    result.push(b);
    for (const nxt of out.get(b.id)!) {
      indeg.set(nxt, indeg.get(nxt)! - 1);
      if (indeg.get(nxt) === 0) ready.push(byId.get(nxt)!);
    }
  }
  // cycle remainder → course order
  for (const b of blocks) if (!result.includes(b)) result.push(b);
  return result;
}

/** Depth of each block in the prerequisite DAG (roots = 0). */
export function depths(pack: CoursePack): Map<string, number> {
  const d = new Map<string, number>();
  const byId = new Map(pack.blocks.map((b) => [b.id, b]));
  for (const b of topoOrder(pack)) {
    let depth = 0;
    for (const p of b.prerequisites) {
      if (!byId.has(p.blockId) || p.blockId === b.id) continue;
      depth = Math.max(depth, (d.get(p.blockId) ?? 0) + 1);
    }
    d.set(b.id, depth);
  }
  return d;
}
