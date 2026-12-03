/**
 * Plain bond math for the study screen's live models. Rates are decimals
 * (0.05 = 5%), annual compounding, face value 100, annual coupons — the
 * course's conventions. Pure functions, unit-tested.
 */

export type Flow = [t: number, cf: number];

export function flows(couponRate: number, years: number, face = 100): Flow[] {
  const out: Flow[] = [];
  const n = Math.max(1, Math.round(years));
  for (let t = 1; t <= n; t++) out.push([t, face * couponRate + (t === n ? face : 0)]);
  return out;
}

export const pv = (fs: Flow[], y: number) => fs.reduce((s, [t, cf]) => s + cf / (1 + y) ** t, 0);

export function stats(fs: Flow[], y: number) {
  const P = pv(fs, y);
  const dmac = fs.reduce((s, [t, cf]) => s + (t * cf) / (1 + y) ** t, 0) / P;
  const conv = fs.reduce((s, [t, cf]) => s + ((cf / (1 + y) ** t) / P) * t * (t + 1), 0) / (1 + y) ** 2;
  return { price: P, dmac, dmod: dmac / (1 + y), convexity: conv };
}

/** Bisection YTM — robust for the well-behaved flows we draw. */
export function ytm(price: number, fs: Flow[]): number {
  let lo = -0.9;
  let hi = 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (pv(fs, mid) > price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Price from a spot curve: spots[t-1] is R_t. */
export const priceFromSpots = (fs: Flow[], spots: number[]) =>
  fs.reduce((s, [t, cf]) => s + cf / (1 + spots[Math.min(t, spots.length) - 1]) ** t, 0);

/** One-year forwards f(t-1→t) from annual spots. f[0] = R1. */
export function forwards(spots: number[]): number[] {
  return spots.map((r, i) => (i === 0 ? r : (1 + r) ** (i + 1) / (1 + spots[i - 1]) ** i - 1));
}

/** Effective annual rate; k = Infinity → continuous. */
export const ear = (apr: number, k: number) => (Number.isFinite(k) ? (1 + apr / k) ** k - 1 : Math.exp(apr) - 1);

/**
 * Hold a coupon bond bought at `price` to maturity, reinvesting each coupon
 * at `r`. Returns the terminal pot split into principal, coupons and
 * interest-on-interest, plus the realized annual return.
 */
export function reinvest(couponRate: number, years: number, r: number, price = 100, face = 100) {
  const n = Math.max(1, Math.round(years));
  const c = face * couponRate;
  let pot = 0;
  for (let t = 1; t <= n; t++) pot += c * (1 + r) ** (n - t);
  const coupons = c * n;
  const total = pot + face;
  return {
    principal: face,
    coupons,
    interestOnInterest: pot - coupons,
    total,
    realized: (total / price) ** (1 / n) - 1,
    ytm: ytm(price, flows(couponRate, n, face)),
  };
}

/** Price of a coupon bond with `left` years to maturity at yield y (pull-to-par path). */
export const priceAt = (couponRate: number, left: number, y: number) =>
  left <= 0 ? 100 : pv(flows(couponRate, left), y);
