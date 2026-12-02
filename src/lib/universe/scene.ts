import { L, SplatBuffer, fbits } from "@/lib/prism/splatbuf";
import { hash } from "@/lib/prism/math";
import type { CoursePack } from "@/lib/coursepack/schema";
import type { TopicStatus } from "@/lib/learner/types";
import type { UniverseTopic } from "@/lib/universe/model";

/**
 * Knowledge Universe scene generator — PRISM's "send vectors, build splats in
 * the browser" applied to a course instead of a city. Every visual property
 * is a function of learner data:
 *   tower  (CAND layer)  — one per topic; each splat stores its height fraction,
 *                           the shader hides splats above the live uCandH[i]
 *   frame  (RING layer)  — thin outline at 100%, so a tower reads as a fraction
 *   plaza  (GROUND)      — the topic's ground; one navy ring per exam star
 *   rails  (RAIL)        — prerequisite edges; dashed when inferred
 *   fog    (FOG = 12)    — over topics with no or too little evidence
 */

export const FOG = 12;
export const H_MAX = 180; // world units for 100%
export const VIS = { towers: [L.CAND], frames: [L.RING], rails: [L.RAIL], fog: [FOG], plazas: [L.GROUND] } as const;

export const STATUS_RGB: Record<TopicStatus, [number, number, number]> = {
  mastered: [47, 143, 47],
  developing: [240, 130, 43],
  weak: [214, 58, 47],
  fading: [180, 83, 9],
  insufficient: [154, 151, 138],
  unexplored: [154, 151, 138],
};

const UP = [0, 1, 0];
const X = [1, 0, 0];
const Z = [0, 0, 1];

export const towerSide = (star: number) => 30 + star * 6;

function tower(buf: SplatBuffer, t: UniverseTopic) {
  const S = towerSide(t.starLevel);
  const h = S / 2;
  const rgb = STATUS_RGB[t.status];
  const aux = L.CAND | (t.i << 8);
  const faces: { o: [number, number]; u: number[]; n: number[] }[] = [
    { o: [t.x - h, t.z + h], u: X, n: Z },
    { o: [t.x + h, t.z - h], u: [-1, 0, 0], n: [0, 0, -1] },
    { o: [t.x + h, t.z + h], u: [0, 0, -1], n: X },
    { o: [t.x - h, t.z - h], u: Z, n: [-1, 0, 0] },
  ];
  const step = 3;
  for (const f of faces) {
    const lit = 0.7 + 0.3 * Math.max(0, f.n[0] * -0.8 + f.n[2] * 0.45);
    for (let a = step / 2; a < S; a += step) {
      const x = f.o[0] + f.u[0] * a;
      const z = f.o[1] + f.u[2] * a;
      for (let y = 1.5; y < H_MAX; y += step) {
        const band = Math.floor(y / 9) % 2 === 0 ? 1 : 0.86; // "floors" read as mastery steps
        const k = lit * band * (0.95 + 0.05 * hash(t.i, Math.round(a), Math.round(y)));
        buf.disk(x + f.n[0] * 0.05, y, z + f.n[2] * 0.05, f.u, step * 0.62, UP, step * 0.62, f.n, 0.12,
          [rgb[0] * k, rgb[1] * k, rgb[2] * k], 245, aux, fbits(y / H_MAX));
      }
    }
  }
  // No roof: the shader brightens the top 3% band (PRISM's pillar trick), which reads as a cap at any height.
}

function frame(buf: SplatBuffer, t: UniverseTopic) {
  const S = towerSide(t.starLevel) + 4;
  const h = S / 2;
  const col: [number, number, number] = [120, 118, 110];
  for (const [cx, cz] of [[-h, -h], [h, -h], [h, h], [-h, h]])
    for (let y = 2; y < H_MAX; y += 4) buf.ball(t.x + cx, y, t.z + cz, 0.9, 1.8, 0.9, col, 150, L.RING);
  for (let a = -h; a <= h; a += 3) {
    buf.ball(t.x + a, H_MAX, t.z - h, 1.4, 0.8, 0.8, col, 170, L.RING);
    buf.ball(t.x + a, H_MAX, t.z + h, 1.4, 0.8, 0.8, col, 170, L.RING);
    buf.ball(t.x - h, H_MAX, t.z + a, 0.8, 0.8, 1.4, col, 170, L.RING);
    buf.ball(t.x + h, H_MAX, t.z + a, 0.8, 0.8, 1.4, col, 170, L.RING);
  }
}

function plaza(buf: SplatBuffer, t: UniverseTopic) {
  const R = towerSide(t.starLevel) * 1.3 + 26;
  const base: [number, number, number] = [226, 220, 204];
  for (let x = -R; x <= R; x += 7)
    for (let z = -R; z <= R; z += 7) {
      if (x * x + z * z > R * R) continue;
      const k = 0.96 + 0.04 * hash(t.i, Math.round(x), Math.round(z));
      buf.disk(t.x + x, 0.6, t.z + z, X, 4.6, Z, 4.6, UP, 0.1, [base[0] * k, base[1] * k, base[2] * k], 255, L.GROUND);
    }
  for (let s = 1; s <= t.starLevel; s++) {
    const r = R + 6 + s * 7;
    const seg = Math.round((2 * Math.PI * r) / 4);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      buf.disk(t.x + Math.cos(a) * r, 0.8, t.z + Math.sin(a) * r, [-Math.sin(a), 0, Math.cos(a)], 2.4, [Math.cos(a), 0, Math.sin(a)], 1.2, UP, 0.1,
        [39, 67, 230], 220, L.GROUND);
    }
  }
}

function fog(buf: SplatBuffer, t: UniverseTopic) {
  const R = towerSide(t.starLevel) * 1.2 + 20;
  for (let k = 0; k < 46; k++) {
    const a = hash(t.i, k, 1) * Math.PI * 2;
    const r = Math.sqrt(hash(t.i, k, 2)) * R;
    const y = 8 + hash(t.i, k, 3) * 70;
    const s = 12 + hash(t.i, k, 4) * 16;
    buf.ball(t.x + Math.cos(a) * r, y, t.z + Math.sin(a) * r, s, s * 0.7, s, [206, 203, 194], 58, FOG);
  }
}

function rail(buf: SplatBuffer, a: UniverseTopic, b: UniverseTopic, verified: boolean) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  if (len < 1) return;
  const u = [dx / len, 0, dz / len];
  const v = [-u[2], 0, u[0]];
  const ra = towerSide(a.starLevel) * 1.3 + 30;
  const rb = towerSide(b.starLevel) * 1.3 + 30;
  const col: [number, number, number] = verified ? [39, 67, 230] : [96, 94, 88];
  let k = 0;
  for (let s = ra; s < len - rb; s += 3, k++) {
    if (!verified && Math.floor(k / 4) % 2 === 1) continue; // dashed = inferred
    const x = a.x + u[0] * s;
    const z = a.z + u[2] * s;
    buf.disk(x, 1.2, z, u, 2.2, v, 1.6, UP, 0.1, col, 235, L.RAIL);
    // a soft arc above the line so the link reads at low camera angles
    const t = (s - ra) / Math.max(1, len - ra - rb);
    buf.ball(x, 2 + Math.sin(Math.PI * t) * 26, z, 1.4, 1.4, 1.4, col, 150, L.RAIL);
  }
}

export function buildUniverse(pack: CoursePack, topics: UniverseTopic[]) {
  const buf = new SplatBuffer(1 << 16);
  const byId = new Map(topics.map((t) => [t.blockId, t]));
  for (const t of topics) {
    plaza(buf, t);
    frame(buf, t);
    tower(buf, t);
    if (t.status === "unexplored" || t.status === "insufficient") fog(buf, t);
  }
  for (const b of pack.blocks) {
    const to = byId.get(b.id);
    if (!to) continue;
    for (const p of b.prerequisites) {
      const from = byId.get(p.blockId);
      if (from) rail(buf, from, to, p.status === "verified");
    }
  }
  return buf.finalize();
}
