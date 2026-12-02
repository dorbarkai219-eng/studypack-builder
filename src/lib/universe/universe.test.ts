import { describe, it, expect } from "vitest";
import { businessStrategyPack } from "@/lib/coursepack/mocks/business-strategy";
import { hebrewFinancePack } from "@/lib/coursepack/mocks/hebrew-finance";
import { computeLearnerView } from "@/lib/learner/view";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { DEFAULT_SETTINGS, type LearnerState } from "@/lib/learner/types";
import {
  CRITERIA,
  DEFAULT_WEIGHTS,
  buildStory,
  dependents,
  layout,
  rank,
  score,
  universeTopics,
} from "@/lib/universe/model";
import { FOG, buildUniverse } from "@/lib/universe/scene";
import { L } from "@/lib/prism/splatbuf";

const NOW = Date.UTC(2026, 11, 1, 12);
const state = (events = syntheticEvents(businessStrategyPack, NOW)): LearnerState => ({ version: 1, events, settings: DEFAULT_SETTINGS });

describe("knowledge universe model", () => {
  it("every topic gets a distinct ground position", () => {
    const { pos } = layout(businessStrategyPack, true);
    const keys = new Set([...pos.values()].map((p) => `${p.x},${p.z}`));
    expect(keys.size).toBe(businessStrategyPack.blocks.length);
  });

  it("a pack with no edges is folded into a grid, not one long line", () => {
    const { pos } = layout(hebrewFinancePack, true);
    const xs = new Set([...pos.values()].map((p) => p.x));
    expect(xs.size).toBeGreaterThan(1);
  });

  it("foundations unlock more than leaves", () => {
    const d = dependents(businessStrategyPack);
    expect(d.get("A")!).toBeGreaterThan(d.get("L")!);
    expect(d.get("L")).toBe(0);
  });

  it("criteria stay in 0..100 and unmeasured gap is marked as assumed", () => {
    const view = computeLearnerView(businessStrategyPack, state([]), NOW);
    const { topics } = universeTopics(businessStrategyPack, view, true);
    for (const t of topics) {
      for (const c of CRITERIA) {
        expect(t.crit[c.id]).toBeGreaterThanOrEqual(0);
        expect(t.crit[c.id]).toBeLessThanOrEqual(100);
      }
      expect(t.gapAssumed).toBe(true);
      expect(t.crit.gap).toBe(50);
    }
  });

  it("the live score is a weighted mean and weights change the ranking", () => {
    expect(score({ gap: 100, exam: 0, forget: 0, unlock: 0, unknown: 0 }, { gap: 1, exam: 1, forget: 0, unlock: 0, unknown: 0 })).toBe(50);
    const view = computeLearnerView(businessStrategyPack, state(), NOW);
    const { topics } = universeTopics(businessStrategyPack, view, true);
    const byUnlock = rank(topics, { gap: 0, exam: 0, forget: 0, unlock: 60, unknown: 0 })[0].t.blockId;
    expect(byUnlock).toBe("A"); // the root foundation
    const byGap = rank(topics, { gap: 60, exam: 0, forget: 0, unlock: 0, unknown: 0 })[0].t;
    expect(byGap.status === "weak" || byGap.gapAssumed).toBe(true);
  });

  it("story has five chapters whose titles are conclusions with numbers", () => {
    const view = computeLearnerView(businessStrategyPack, state(), NOW);
    const { topics, radius } = universeTopics(businessStrategyPack, view, true);
    const story = buildStory(businessStrategyPack, view, topics, radius, DEFAULT_WEIGHTS);
    expect(story.map((c) => c.id)).toEqual(["intro", "strong", "gaps", "links", "next"]);
    expect(story[0].title.he).toMatch(/\d+/);
    expect(story[4].heights).toBe("priority");
    expect(story[3].note?.he).toMatch(/מוסקים/);
    expect(story[4].focus).toBe(rank(topics, DEFAULT_WEIGHTS)[0].t.blockId);
  });
});

describe("knowledge universe scene (PRISM splats)", () => {
  it("stays inside PRISM's budget and tags towers per topic", () => {
    const view = computeLearnerView(businessStrategyPack, state(), NOW);
    const { topics } = universeTopics(businessStrategyPack, view, true);
    const packed = buildUniverse(businessStrategyPack, topics);
    expect(packed.n).toBeGreaterThan(10_000);
    expect(packed.n).toBeLessThan(300_000); // PRISM budget is 1.2M
    const layers = new Set(packed.layer);
    expect(layers.has(L.CAND)).toBe(true);
    expect(layers.has(L.RAIL)).toBe(true);
    // the synthetic student leaves two topics untouched → fog exists
    expect(layers.has(FOG)).toBe(true);
    // every tower splat carries a valid topic index in aux bits 8–15
    const A = packed.A;
    let maxIdx = -1;
    for (let i = 0; i < packed.n; i++) {
      const aux = A[i * 4 + 3];
      if ((aux & 15) === L.CAND) maxIdx = Math.max(maxIdx, (aux >> 8) & 255);
    }
    expect(maxIdx).toBe(topics.length - 1);
  });
});
