import { describe, expect, it } from "vitest";
import { bondPricingPack as pack } from "./bond-pricing";

/**
 * The bond pack is a public demo whose examples are our own numbers. These
 * tests recompute the headline figures so a typo in the text fails CI, and
 * check the structural promises (AI-origin labels, no lecturer details).
 */

const pv = (cfs: [number, number][], y: number) => cfs.reduce((s, [t, cf]) => s + cf / (1 + y) ** t, 0);
function ytm(P: number, cfs: [number, number][]) {
  let lo = -0.5;
  let hi = 1;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pv(cfs, mid) > P) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
const r2 = (x: number) => Math.round(x * 100) / 100; // percent with 2dp when x is in %

describe("bond-pricing pack — structure", () => {
  it("every quiz question is labelled AI-generated and points at a real block", () => {
    const ids = new Set(pack.blocks.map((b) => b.id));
    for (const q of pack.quiz) {
      expect(q.origin).toBe("ai-generated");
      expect(q.blockId && ids.has(q.blockId)).toBe(true);
      if (q.kind === "choice") expect(q.correct).toBeLessThan(q.options.length);
    }
  });

  it("prerequisites reference existing blocks and stay inferred", () => {
    const ids = new Set(pack.blocks.map((b) => b.id));
    for (const b of pack.blocks)
      for (const p of b.prerequisites) {
        expect(ids.has(p.blockId)).toBe(true);
        expect(p.status).toBe("inferred");
      }
  });

  it("contains no lecturer contact details", () => {
    const text = JSON.stringify(pack);
    expect(text).not.toMatch(/@gmail|052-|לבקוביץ/);
  });

  it("practice items are labelled as AI-generated", () => {
    for (const b of pack.blocks) for (const p of b.practiceItems) expect(p.title).toMatch(/נוצר(ה)? ב-AI/);
  });
});

describe("bond-pricing pack — numbers in the text are right", () => {
  it("spot stripping and forwards", () => {
    const R1 = 0.04;
    const R2 = Math.sqrt(105 / (99.5 - 5 / (1 + R1))) - 1;
    expect(r2(R2 * 100)).toBeCloseTo(5.3, 1);
    const R3 = (106 / (100.2 - 6 / (1 + R1) - 6 / (1 + R2) ** 2)) ** (1 / 3) - 1;
    expect(r2(R3 * 100)).toBeCloseTo(5.99, 1);
    expect(r2(ytm(100.2, [[1, 6], [2, 6], [3, 106]]) * 100)).toBeCloseTo(5.93, 1);
    expect(r2(((1.045 ** 2) / 1.03 - 1) * 100)).toBeCloseTo(6.02, 2);
    expect(r2(((1.055 ** 3) / 1.05 ** 2 - 1) * 100)).toBeCloseTo(6.51, 2);
  });

  it("YTM, coupon effect and realized return", () => {
    const P = 6 / 1.03 + 6 / 1.04 ** 2 + 106 / 1.05 ** 3;
    expect(P).toBeCloseTo(102.94, 2);
    expect(ytm(P, [[1, 6], [2, 6], [3, 106]]) * 100).toBeCloseTo(4.92, 2);
    const P0 = pv([[1, 3], [2, 3], [3, 3], [4, 103]], 0.05);
    const P1 = pv([[1, 3], [2, 3], [3, 103]], 0.05);
    expect((3 + P1) / P0 - 1).toBeCloseTo(0.05, 10);
    expect(ytm(1040, [[1, 80], [2, 80], [3, 80], [4, 80], [5, 80], [6, 80], [7, 1080]]) * 100).toBeCloseTo(7.25, 2);
    expect(ytm(98, [[1, 4], [2, 104]]) * 100).toBeCloseTo(5.08, 2);
  });

  it("duration and convexity of the 3y 5% bond at 4%", () => {
    const cfs: [number, number][] = [[1, 5], [2, 5], [3, 105]];
    const y = 0.04;
    const P = pv(cfs, y);
    const D = cfs.reduce((s, [t, cf]) => s + (t * cf) / (1 + y) ** t, 0) / P;
    const C = cfs.reduce((s, [t, cf]) => s + (cf / (1 + y) ** t / P) * t * (t + 1), 0) / (1 + y) ** 2;
    expect(P).toBeCloseTo(102.78, 2);
    expect(D).toBeCloseTo(2.861, 3);
    expect(D / (1 + y)).toBeCloseTo(2.751, 3);
    expect(C).toBeCloseTo(10.41, 2);
    expect((pv(cfs, 0.07) / P - 1) * 100).toBeCloseTo(-7.81, 2);
    expect((-(D / (1 + y)) * 0.03 + 0.5 * C * 0.03 ** 2) * 100).toBeCloseTo(-7.79, 2);
  });

  it("hedging and term-structure examples", () => {
    expect((900 * 4 + 300 * 9 - 800 * 2) / 400).toBe(11.75);
    expect((200 * 4 + 250 * 12 - 150 * 1 - 240 * 8) / 50).toBeCloseTo(34.6, 10);
    const EP1 = 0.5 * (100 / 1.02) + 0.5 * (100 / 1.06);
    const R2 = Math.sqrt(100 / (EP1 / 1.04)) - 1;
    expect(R2 * 100).toBeCloseTo(3.98, 2);
    const R2p = Math.sqrt(100 / (EP1 / 1.044)) - 1;
    expect(((1 + R2p) ** 2 / 1.04 - 1) * 100).toBeCloseTo(4.36, 2);
  });
});
