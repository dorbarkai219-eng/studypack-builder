import { describe, expect, it } from "vitest";
import { ear, flows, forwards, priceAt, reinvest, stats, ytm } from "./bond";

describe("bond math behind the study visuals", () => {
  it("prices, duration and convexity match the worked example", () => {
    const s = stats(flows(0.05, 3), 0.04);
    expect(s.price).toBeCloseTo(102.775, 2);
    expect(s.dmac).toBeCloseTo(2.861, 3);
    expect(s.dmod).toBeCloseTo(2.751, 3);
    expect(s.convexity).toBeCloseTo(10.41, 2);
  });
  it("ytm inverts pricing", () => {
    expect(ytm(stats(flows(0.06, 5), 0.07).price, flows(0.06, 5))).toBeCloseTo(0.07, 8);
  });
  it("forwards chain back to spots", () => {
    const f = forwards([0.03, 0.045]);
    expect(f[1]).toBeCloseTo(1.045 ** 2 / 1.03 - 1, 12);
  });
  it("compounding and pull to par", () => {
    expect(ear(0.08, 2)).toBeCloseTo(0.0816, 10);
    expect(ear(0.04, Infinity)).toBeCloseTo(Math.exp(0.04) - 1, 12);
    expect(priceAt(0.05, 0, 0.08)).toBe(100);
    expect(priceAt(0.05, 10, 0.05)).toBeCloseTo(100, 8);
  });
  it("reinvestment reproduces the 8% / 2% example", () => {
    const r = reinvest(0.08, 3, 0.02);
    expect(r.total).toBeCloseTo(124.4832, 4);
    expect(r.realized).toBeCloseTo(0.0757, 4);
    expect(r.ytm).toBeCloseTo(0.08, 8);
  });
});
