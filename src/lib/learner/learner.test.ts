import { describe, it, expect, beforeEach } from "vitest";
import { businessStrategyPack } from "@/lib/coursepack/mocks/business-strategy";
import { hebrewFinancePack } from "@/lib/coursepack/mocks/hebrew-finance";
import { parseCoursePack, type CoursePack } from "@/lib/coursepack/schema";
import { betaEstimate, confidenceFor, predictedRecall, topicMastery } from "@/lib/learner/mastery";
import { computeReadiness } from "@/lib/learner/readiness";
import { feasibility, rankActions, buildTunnel } from "@/lib/learner/plan";
import { questionBlockId, topoOrder, cardBlockId } from "@/lib/learner/topics";
import { syntheticEvents } from "@/lib/learner/synthetic";
import { buildMountain } from "@/lib/learner/mountain";
import { computeLearnerView } from "@/lib/learner/view";
import { loadLearner, recordEvents, resetLearner, tagError } from "@/lib/learner/store";
import { DEFAULT_SETTINGS, type LearningEvent } from "@/lib/learner/types";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1, 12);
let n = 0;
function ev(p: Partial<LearningEvent> & { blockId: string | null; score: number }): LearningEvent {
  return {
    id: `t${n++}`,
    packId: businessStrategyPack.course.id,
    ts: NOW - DAY,
    kind: "quiz",
    itemId: `i${n}`,
    assisted: false,
    selfRated: false,
    novel: true,
    timed: false,
    ...p,
  };
}
const repeat = (k: number, f: (i: number) => LearningEvent) => Array.from({ length: k }, (_, i) => f(i));

describe("mastery model", () => {
  it("returns null with no evidence and never invents a value", () => {
    expect(betaEstimate([], NOW)).toBeNull();
    const t = topicMastery(businessStrategyPack, [], NOW);
    expect(t.every((x) => x.status === "unexplored" && x.mastery === null)).toBe(true);
  });

  it("refuses to judge on one answer (insufficient), judges on many", () => {
    const one = topicMastery(businessStrategyPack, [ev({ blockId: "C", score: 0 })], NOW);
    expect(one.find((t) => t.blockId === "C")!.status).toBe("insufficient");
    const many = topicMastery(businessStrategyPack, repeat(8, () => ev({ blockId: "C", score: 0 })), NOW);
    expect(many.find((t) => t.blockId === "C")!.status).toBe("weak");
  });

  it("marks mastery only when the lower bound is high, and narrows with evidence", () => {
    const few = betaEstimate(repeat(4, () => ev({ blockId: "C", score: 1 })), NOW)!;
    const lots = betaEstimate(repeat(20, () => ev({ blockId: "C", score: 1 })), NOW)!;
    expect(lots.high - lots.low).toBeLessThan(few.high - few.low);
    const t = topicMastery(businessStrategyPack, repeat(20, () => ev({ blockId: "C", score: 1, ts: NOW - 3600_000 })), NOW);
    expect(t.find((x) => x.blockId === "C")!.status).toBe("mastered");
  });

  it("weights self-rated and assisted evidence less than clean answers", () => {
    const clean = betaEstimate([ev({ blockId: "C", score: 1 })], NOW)!;
    const self = betaEstimate([ev({ blockId: "C", score: 1, selfRated: true })], NOW)!;
    const assisted = betaEstimate([ev({ blockId: "C", score: 1, assisted: true })], NOW)!;
    expect(self.evidence).toBeLessThan(clean.evidence);
    expect(assisted.evidence).toBeLessThan(clean.evidence);
  });

  it("forgetting: recall decays with time and spaced success grows stability", () => {
    const crammed = repeat(4, (i) => ev({ blockId: "C", score: 1, ts: NOW - 20 * DAY + i * 60_000 }));
    const spaced = repeat(4, (i) => ev({ blockId: "C", score: 1, ts: NOW - 20 * DAY + i * 4 * DAY }));
    expect(predictedRecall(spaced, NOW)!).toBeGreaterThan(predictedRecall(crammed, NOW)!);
    expect(predictedRecall([ev({ blockId: "C", score: 0 })], NOW)).toBeNull();
  });

  it("flags a once-solid topic as fading after a long gap", () => {
    const old = repeat(12, (i) => ev({ blockId: "E", score: 1, ts: NOW - 40 * DAY + i * 60_000 }));
    expect(topicMastery(businessStrategyPack, old, NOW).find((t) => t.blockId === "E")!.status).toBe("fading");
  });

  it("confidence bands", () => {
    expect(confidenceFor(1)).toBe("none");
    expect(confidenceFor(3)).toBe("low");
    expect(confidenceFor(8)).toBe("medium");
    expect(confidenceFor(30)).toBe("high");
  });
});

describe("topic graph", () => {
  it("maps every business-strategy quiz question to a real block", () => {
    const ids = new Set(businessStrategyPack.blocks.map((b) => b.id));
    for (const q of businessStrategyPack.quiz) {
      const b = questionBlockId(businessStrategyPack, q);
      expect(b, q.id).not.toBeNull();
      expect(ids.has(b!)).toBe(true);
    }
  });

  it("returns null instead of guessing an unmappable topic", () => {
    const q = { ...businessStrategyPack.quiz[0], blockId: undefined, topic: "נושא שלא קיים בכלל" };
    expect(questionBlockId(businessStrategyPack, q)).toBeNull();
  });

  it("topological order puts prerequisites first and survives cycles", () => {
    const order = topoOrder(businessStrategyPack).map((b) => b.id);
    for (const b of businessStrategyPack.blocks)
      for (const p of b.prerequisites) expect(order.indexOf(p.blockId)).toBeLessThan(order.indexOf(b.id));
    const cyc: CoursePack = parseCoursePack({
      ...hebrewFinancePack,
      blocks: hebrewFinancePack.blocks.map((b, i, arr) => ({
        ...b,
        prerequisites: [{ blockId: arr[(i + 1) % arr.length].id }],
      })),
    });
    expect(topoOrder(cyc)).toHaveLength(cyc.blocks.length);
  });

  it("parses card ids", () => {
    expect(cardBlockId("c:C:2")).toBe("C");
    expect(cardBlockId("f:A:0")).toBe("A");
    expect(cardBlockId("p:3")).toBeNull();
  });

  it("past-exam pack is labelled as such; authored pack is not", () => {
    expect(businessStrategyPack.quiz.every((q) => q.origin !== "past-exam")).toBe(true);
  });
});

describe("readiness index", () => {
  it("shows no number with too little data", () => {
    const evs = repeat(5, () => ev({ blockId: "C", score: 1 }));
    const r = computeReadiness(topicMastery(businessStrategyPack, evs, NOW), evs, NOW);
    expect(r.state).toBe("insufficient");
    expect(r.index).toBeNull();
    expect(r.answersNeeded).toBeGreaterThan(0);
  });

  it("computes a bounded index and lists missing components instead of imputing", () => {
    const evs = syntheticEvents(businessStrategyPack, NOW);
    const r = computeReadiness(topicMastery(businessStrategyPack, evs, NOW), evs, NOW);
    expect(r.index).not.toBeNull();
    expect(r.index!).toBeGreaterThan(0);
    expect(r.index!).toBeLessThanOrEqual(1);
    const exam = r.components.find((c) => c.key === "examConditions")!;
    expect(exam.value).toBeNull(); // synthetic student never took a timed exam
    expect(r.state).toBe("preliminary");
  });

  it("coverage penalises untested heavy topics", () => {
    const onlyC = repeat(14, () => ev({ blockId: "C", score: 1 }));
    const r = computeReadiness(topicMastery(businessStrategyPack, onlyC, NOW), onlyC, NOW);
    expect(r.components.find((c) => c.key === "coverage")!.value!).toBeLessThan(0.2);
  });
});

describe("orchestrator: next best action", () => {
  const ctx = (events: LearningEvent[], examDate?: string) => ({
    pack: businessStrategyPack,
    topics: topicMastery(businessStrategyPack, events, NOW),
    events,
    settings: { ...DEFAULT_SETTINGS, examDate },
    now: NOW,
  });

  it("cold start → diagnostic first", () => {
    const first = rankActions(ctx([]))[0];
    expect(first.kind).toBe("diagnose");
    expect(first.blockId).toBeNull(); // the mixed diagnostic, not a single heavy topic
    expect(first.href).toContain("mode=diagnostic");
  });

  it("reroutes a weak topic to its weak prerequisite", () => {
    // F depends on C and E. Make F weak and C weak → expect a prerequisite action on C.
    const evs = [
      ...repeat(10, () => ev({ blockId: "F", score: 0 })),
      ...repeat(10, () => ev({ blockId: "C", score: 0 })),
      ...repeat(10, () => ev({ blockId: "E", score: 1 })),
    ];
    const acts = rankActions(ctx(evs));
    expect(acts.some((a) => a.kind === "prerequisite" && a.blockId === "C")).toBe(true);
    expect(acts.every((a) => a.why.he.length > 10)).toBe(true);
  });

  it("every action carries a reason and a link", () => {
    for (const a of rankActions(ctx(syntheticEvents(businessStrategyPack, NOW)))) {
      expect(a.href.startsWith("/")).toBe(true);
      expect(a.why.he).toBeTruthy();
      expect(Number.isFinite(a.priority)).toBe(true);
    }
  });

  it("feasibility reacts to the time left", () => {
    expect(feasibility(ctx([], "2026-11-01")).state).toBe("past");
    expect(feasibility(ctx([], "2027-03-01")).state).toBe("realistic");
    expect(feasibility(ctx([], "2026-12-02")).state).toBe("unrealistic");
  });

  it("tunnel ends at the exam and marks detours", () => {
    const evs = [...repeat(10, () => ev({ blockId: "F", score: 0 })), ...repeat(10, () => ev({ blockId: "C", score: 0 }))];
    const t = buildTunnel(ctx(evs));
    expect(t[t.length - 1].kind).toBe("exam");
    expect(t.find((s) => s.blockId === "C")!.detour).toBe(true);
  });
});

describe("mountain + view + synthetic", () => {
  it("cells without evidence are null (unknown), not zero", () => {
    const cells = buildMountain(businessStrategyPack, [ev({ blockId: "C", score: 1 })], NOW);
    expect(cells.find((c) => c.blockId === "A" && c.level === "apply")!.mastery).toBeNull();
    expect(cells.find((c) => c.blockId === "C" && c.level === "apply")!.mastery).not.toBeNull();
  });

  it("synthetic data is deterministic and always flagged", () => {
    const a = syntheticEvents(businessStrategyPack, NOW);
    const b = syntheticEvents(businessStrategyPack, NOW);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(30);
    expect(a.every((e) => e.synthetic)).toBe(true);
    const v = computeLearnerView(businessStrategyPack, { version: 1, events: a, settings: DEFAULT_SETTINGS }, NOW);
    expect(v.synthetic).toBe(true);
    expect(v.topics).toHaveLength(businessStrategyPack.blocks.length);
  });

  it("two students on the same pack get different paths (personalisation)", () => {
    const s1 = repeat(15, () => ev({ blockId: "C", score: 0 }));
    const s2 = repeat(15, () => ev({ blockId: "K", score: 0 }));
    const v1 = computeLearnerView(businessStrategyPack, { version: 1, events: s1, settings: DEFAULT_SETTINGS }, NOW);
    const v2 = computeLearnerView(businessStrategyPack, { version: 1, events: s2, settings: DEFAULT_SETTINGS }, NOW);
    expect(v1.actions[0].blockId).not.toEqual(v2.actions[0].blockId);
  });
});

describe("client store", () => {
  const id = businessStrategyPack.course.id;
  beforeEach(() => localStorage.clear());

  it("records, tags and resets", () => {
    const e = ev({ blockId: "C", score: 0 });
    recordEvents(id, [e]);
    tagError(id, e.id, "misread");
    expect(loadLearner(id).events[0].errorType).toBe("misread");
    resetLearner(id);
    expect(loadLearner(id).events).toHaveLength(0);
  });

  it("real practice replaces synthetic demo data (never mixed)", () => {
    recordEvents(id, syntheticEvents(businessStrategyPack, NOW));
    expect(loadLearner(id).events.every((e) => e.synthetic)).toBe(true);
    recordEvents(id, [ev({ blockId: "C", score: 1 })]);
    const evs = loadLearner(id).events;
    expect(evs).toHaveLength(1);
    expect(evs[0].synthetic).toBeUndefined();
  });

  it("survives corrupt storage", () => {
    localStorage.setItem(`studypack:learner:v1:${id}`, "{not json");
    expect(loadLearner(id).events).toEqual([]);
  });
});
