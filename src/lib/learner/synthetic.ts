import type { CoursePack } from "@/lib/coursepack/schema";
import { buildCards } from "@/lib/flashcards/buildCards";
import { cardBlockId, questionBlockId, sortedBlocks } from "@/lib/learner/topics";
import type { ErrorType, LearningEvent } from "@/lib/learner/types";

/**
 * SYNTHETIC demo student — for showing the learner model before any real
 * practice exists (spec §19: prototypes use synthetic data). Every event
 * is flagged `synthetic: true` and the UI shows a persistent banner; the
 * generator is seeded so the demo is reproducible.
 */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 86_400_000;
const ERRS: ErrorType[] = ["concept", "misread", "prerequisite", "guess", "formula"];

export function syntheticEvents(pack: CoursePack, now: number, seed = 7): LearningEvent[] {
  const r = rng(seed);
  const blocks = sortedBlocks(pack);
  // Latent skill per block: early topics strong, a few gaps, last ones untouched.
  const skill = new Map<string, number>();
  blocks.forEach((b, i) => {
    const frac = blocks.length > 1 ? i / (blocks.length - 1) : 0;
    let s = 0.85 - 0.45 * frac + (r() - 0.5) * 0.2;
    if (b.starLevel === 2 && r() < 0.5) s -= 0.25; // a heavy topic that hurts
    skill.set(b.id, Math.min(0.95, Math.max(0.15, s)));
  });
  const untouched = new Set(blocks.slice(-2).map((b) => b.id));

  const events: LearningEvent[] = [];
  const seen = new Set<string>();
  let n = 0;
  const push = (e: Omit<LearningEvent, "id" | "packId" | "synthetic">) =>
    events.push({ ...e, id: `syn-${seed}-${n++}`, packId: pack.course.id, synthetic: true });

  const questions = pack.quiz
    .map((q) => ({ q, b: questionBlockId(pack, q) }))
    .filter((x) => x.b && !untouched.has(x.b));
  const cards = buildCards(pack).filter((c) => {
    const b = cardBlockId(c.id);
    return b && !untouched.has(b);
  });

  for (let d = 16; d >= 1; d--) {
    if (r() < 0.25) continue; // skipped days are realistic
    const dayStart = now - d * DAY + 18 * 3_600_000;
    const nQ = 3 + Math.floor(r() * 5);
    for (let k = 0; k < nQ && questions.length; k++) {
      const { q, b } = questions[Math.floor(r() * questions.length)];
      const learnBoost = (16 - d) * 0.012; // practice helps
      const p = Math.min(0.97, (skill.get(b!) ?? 0.5) + learnBoost);
      const ok = r() < p;
      const novel = !seen.has(q.id);
      seen.add(q.id);
      push({
        ts: dayStart + k * 90_000,
        kind: "quiz",
        itemId: q.id,
        blockId: b,
        score: q.kind === "open" ? (ok ? 1 : 0) : ok ? 1 : 0,
        assisted: false,
        selfRated: q.kind === "open",
        novel,
        timed: false,
        durationMs: 25_000 + Math.floor(r() * 70_000),
        errorType: ok ? undefined : r() < 0.6 ? ERRS[Math.floor(r() * ERRS.length)] : undefined,
      });
    }
    const nC = Math.floor(r() * 8);
    for (let k = 0; k < nC && cards.length; k++) {
      const c = cards[Math.floor(r() * cards.length)];
      const b = cardBlockId(c.id)!;
      const ok = r() < (skill.get(b) ?? 0.5) + 0.1;
      push({
        ts: dayStart + 3_600_000 + k * 30_000,
        kind: "flashcard",
        itemId: c.id,
        blockId: b,
        score: ok ? 1 : 0,
        assisted: false,
        selfRated: true,
        novel: false,
        timed: false,
      });
    }
  }
  return events.sort((a, b) => a.ts - b.ts);
}
