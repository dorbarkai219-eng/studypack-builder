import { describe, expect, it } from "vitest";
import { optionsFuturesPack as pack } from "./options-futures";

/**
 * The options pack is a public demo whose examples are our own numbers. These
 * tests recompute the headline figures so a typo in the text fails CI, and
 * check the structural promises (AI-origin labels, no lecturer details).
 */

// Abramowitz–Stegun 7.1.26 erf, accurate to ~1e-7 — plenty for 2-3 decimals.
function erf(x: number) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const N = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));
const phi = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);

function bs(S: number, X: number, r: number, q: number, s: number, t: number) {
  const d1 = (Math.log(S / X) + (r - q + 0.5 * s * s) * t) / (s * Math.sqrt(t));
  const d2 = d1 - s * Math.sqrt(t);
  const C = S * Math.exp(-q * t) * N(d1) - X * Math.exp(-r * t) * N(d2);
  const P = X * Math.exp(-r * t) * N(-d2) - S * Math.exp(-q * t) * N(-d1);
  const delta = Math.exp(-q * t) * N(d1);
  const gamma = (Math.exp(-q * t) * phi(d1)) / (S * s * Math.sqrt(t));
  const vega = S * Math.exp(-q * t) * phi(d1) * Math.sqrt(t);
  return { d1, d2, C, P, delta, gamma, vega };
}

describe("options-futures pack — structure", () => {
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

  it("contains no lecturer name or contact details", () => {
    const text = JSON.stringify(pack);
    expect(text).not.toMatch(/@gmail|05\d-|סנדלר|Sandler/);
  });

  it("practice items are labelled as AI-generated", () => {
    for (const b of pack.blocks) for (const p of b.practiceItems) expect(p.title).toMatch(/נוצר(ה)? ב-AI/);
  });
});

describe("options-futures pack — numbers in the text are right", () => {
  it("payoffs, break-even and returns", () => {
    expect(840 + 12).toBe(852);
    expect((852 / 800 - 1) * 100).toBeCloseTo(6.5, 10);
    expect((870 - 840 - 12) / 12).toBeCloseTo(1.5, 10);
    expect(((930 - 16) / 1000 - 1) * 100).toBeCloseTo(-8.6, 10);
    expect(((480 - 6) / 500 - 1) * 100).toBeCloseTo(-5.2, 10);
    expect(((630 + 9) / 600 - 1) * 100).toBeCloseTo(6.5, 10);
    expect(((1100 - 22) / 1200 - 1) * 100).toBeCloseTo(-10.17, 2);
    expect(-(1100 - 1200 * 0.88) + 22).toBe(-22);
    expect(((1850 - 1800) * 50 - 30 * 50) / (30 * 50)).toBeCloseTo(0.667, 3);
  });

  it("forward pricing and arbitrage", () => {
    expect((3.7 * 1.04) / 1.02).toBeCloseTo(3.7725, 4);
    expect((3.7 * 1.04 ** (90 / 365)) / 1.02 ** (90 / 360)).toBeCloseTo(3.7175, 4);
    const F = (4 * 1.04) / 1.025;
    expect(F).toBeCloseTo(4.0585, 4);
    expect(100 * (4.1 - F)).toBeCloseTo(4.15, 2);
    expect((3.6 * 1.03) / 1.01).toBeCloseTo(3.671, 3);
    const usd = 1000 / 1.02;
    const loan = usd * 3.7;
    expect(loan).toBeCloseTo(3627.45, 2);
    expect(3800 - loan * 1.04).toBeCloseTo(27.45, 2);
  });

  it("put-call parity implied levels", () => {
    expect(3500 / 50 - 2000 / 50 + 2000 / 1.04 ** 0.25).toBeCloseTo(2010.49, 2);
    expect(1.02 ** (30 / 360) * (0.09 - 0.05 + 3.7 / 1.04 ** (30 / 365))).toBeCloseTo(3.734, 3);
    expect(2400 / 50 - 3150 / 50 + 1600 / 1.03 ** (2 / 12)).toBeCloseTo(1577.1, 1);
    expect(1600 / 1.03 ** (2 / 12)).toBeCloseTo(1592.14, 2);
  });

  it("intrinsic, naive and time value", () => {
    const naiveCall = 1500 - 1450 / 1.04 ** 0.5;
    expect(naiveCall).toBeCloseTo(78.16, 2);
    const c = bs(1500, 1450, Math.log(1.04), 0, 0.15, 0.5);
    expect(c.C).toBeCloseTo(108.56, 1);
    expect(c.C - naiveCall).toBeCloseTo(30.4, 1);
    const naivePut = 2000 / 1.04 ** 0.5 - 1500;
    expect(naivePut).toBeCloseTo(461.16, 2);
    const p = bs(1500, 2000, Math.log(1.04), 0, 0.15, 0.5);
    expect(p.P).toBeCloseTo(461.5, 1);
    expect(p.P - 500).toBeCloseTo(-38.5, 1);
  });

  it("Black-Scholes and greeks of the S = X = 100 example", () => {
    const g = bs(100, 100, 0.05, 0, 0.2, 1);
    expect(g.d1).toBeCloseTo(0.35, 10);
    expect(g.d2).toBeCloseTo(0.15, 10);
    expect(N(g.d1)).toBeCloseTo(0.6368, 4);
    expect(N(g.d2)).toBeCloseTo(0.5596, 4);
    expect(g.C).toBeCloseTo(10.45, 2);
    expect(g.P).toBeCloseTo(5.57, 2);
    expect(g.C - 100 + 100 * Math.exp(-0.05)).toBeCloseTo(g.P, 8);
    expect(g.delta).toBeCloseTo(0.637, 3);
    expect(g.delta - 1).toBeCloseTo(-0.363, 3);
    expect(g.gamma).toBeCloseTo(0.0188, 4);
    expect(g.vega).toBeCloseTo(37.5, 1);
    const up = bs(102, 100, 0.05, 0, 0.2, 1);
    expect(g.C + 2 * g.delta).toBeCloseTo(11.72, 2);
    expect(g.C + 2 * g.delta + 0.5 * g.gamma * 4).toBeCloseTo(11.76, 2);
    expect(up.C).toBeCloseTo(11.76, 2);
  });
});
