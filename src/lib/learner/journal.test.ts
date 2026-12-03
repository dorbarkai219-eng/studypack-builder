import { describe, expect, it } from "vitest";
import { bondPricingPack as pack } from "@/lib/coursepack/mocks/bond-pricing";
import { COURSE_KEYS, memoryStorage, openJournal, readCurrent } from "@/lib/learner/journal";

/**
 * The learner journal, tested only through its interface against the
 * in-memory storage adapter — no React, no browser.
 */

const id = pack.course.id;
const q = (qid: string) => pack.quiz.find((x) => x.id === qid)!;
const setup = (t0 = 1_800_000_000_000) => {
  const storage = memoryStorage();
  let t = t0;
  let n = 0;
  const notified: string[] = [];
  const j = openJournal(pack, { storage, now: () => t, newId: () => `e${n++}`, notify: (p) => notified.push(p) });
  return { j, storage, notified, tick: (ms: number) => (t += ms) };
};

describe("learner journal — recording", () => {
  it("a quiz answer becomes one event on the right topic, with its duration", () => {
    const { j, notified } = setup();
    const eid = j.quizAnswered(q("q22"), { score: 1, selfRated: false, shownAt: 1_800_000_000_000 - 4000 });
    const [e] = j.own().events;
    expect(e).toMatchObject({ id: eid, kind: "quiz", itemId: "q22", blockId: "I", score: 1, novel: true, durationMs: 4000 });
    expect(notified).toEqual([id]);
  });

  it("an item is novel only the first time it is really answered — across kinds", () => {
    const { j } = setup();
    j.quizAnswered(q("q22"), { score: 0, selfRated: false });
    j.examSubmitted("s1", [{ q: q("q22"), choice: 0 }]);
    const evs = j.own().events;
    expect(evs.map((e) => e.novel)).toEqual([true, false]);
  });

  it("flashcards are novel on first rating too (they used to be always 'not novel')", () => {
    const { j } = setup();
    j.cardRated("f:F:1", "good");
    j.cardRated("f:F:1", "again");
    const evs = j.own().events;
    expect(evs.map((e) => [e.blockId, e.score, e.novel, e.selfRated])).toEqual([
      ["F", 1, true, true],
      ["F", 0, false, true],
    ]);
  });

  it("a rubric grade becomes a 0–1 score; low confidence is recorded as assisted", () => {
    const { j } = setup();
    j.practiceGraded("I-1", "I", { scores: { approach: 10, execution: 8, interpretation: 6 }, confidence: 0.4 });
    expect(j.own().events[0]).toMatchObject({ kind: "practice", score: 0.8, assisted: true });
  });

  it("an exam submission writes one event per question, unique ids, one session", () => {
    const { j } = setup();
    const ids = j.examSubmitted("sess-1", [
      { q: q("q22"), choice: q("q22").kind === "choice" ? (q("q22") as { correct: number }).correct : undefined, timeMs: 30_000 },
      { q: q("q25"), selfScore: 0.5, timeMs: 90_000 },
    ]);
    const evs = j.own().events;
    expect(new Set(ids).size).toBe(2);
    expect(evs.every((e) => e.kind === "exam" && e.timed && e.sessionId === "sess-1")).toBe(true);
    expect(evs.map((e) => e.score)).toEqual([1, 0.5]);
    expect(evs[1].selfRated).toBe(true);
  });

  it("a mistake cause can be set and cleared", () => {
    const { j } = setup();
    const eid = j.quizAnswered(q("q23"), { score: 0, selfRated: false });
    j.tagCause(eid, "misread");
    expect(j.own().events[0].errorType).toBe("misread");
    j.tagCause(eid, null);
    expect(j.own().events[0].errorType).toBeUndefined();
  });
});

describe("learner journal — the demo student", () => {
  it("lives in its own slot: own events and exam date are untouched", () => {
    const { j, storage } = setup();
    j.updateSettings({ examDate: "2026-01-01" }); // a date already in the past
    j.quizAnswered(q("q1"), { score: 1, selfRated: false });
    j.startDemo();
    expect(j.own().events).toHaveLength(1);
    expect(j.own().settings.examDate).toBe("2026-01-01");
    const demo = j.demo()!;
    expect(demo.events.length).toBeGreaterThan(10);
    expect(demo.events.every((e) => e.synthetic)).toBe(true);
    expect(demo.settings.examDate > "2026-01-01").toBe(true);
    // screens show the demo while it is on
    expect(readCurrent(id, storage).events.every((e) => e.synthetic)).toBe(true);
  });

  it("a real answer ends the demo and keeps the student's own date", () => {
    const { j, storage } = setup();
    j.updateSettings({ examDate: "2026-01-01" });
    j.startDemo();
    j.quizAnswered(q("q2"), { score: 1, selfRated: false });
    expect(j.demo()).toBeNull();
    const cur = readCurrent(id, storage);
    expect(cur.events).toHaveLength(1);
    expect(cur.settings.examDate).toBe("2026-01-01");
  });

  it("demo answers never count as 'seen'", () => {
    const { j } = setup();
    j.startDemo();
    expect(j.seenItems().size).toBe(0);
    j.quizAnswered(q("q3"), { score: 1, selfRated: false });
    expect(j.own().events[0].novel).toBe(true);
  });

  it("ending the demo returns the screens to the student's own journal", () => {
    const { j, storage } = setup();
    j.startDemo();
    j.endDemo();
    expect(readCurrent(id, storage).events).toHaveLength(0);
  });

  it("old demo events found inside a student's own journal are dropped on read", () => {
    const { storage } = setup();
    storage.setItem(
      COURSE_KEYS.journal(id),
      JSON.stringify({
        version: 1,
        settings: {},
        events: [
          { id: "x", packId: id, ts: 1, kind: "quiz", itemId: "q1", blockId: "A", score: 1, assisted: false, selfRated: false, novel: true, timed: false, synthetic: true },
          { id: "y", packId: id, ts: 2, kind: "quiz", itemId: "q2", blockId: "A", score: 0, assisted: false, selfRated: false, novel: true, timed: false },
        ],
      }),
    );
    expect(readCurrent(id, storage).events.map((e) => e.id)).toEqual(["y"]);
  });
});

describe("learner journal — erase and storage", () => {
  it("erase removes everything stored for the course, settings included", () => {
    const { j, storage } = setup();
    j.updateSettings({ examDate: "2027-03-01" });
    j.quizAnswered(q("q1"), { score: 1, selfRated: false });
    j.startDemo();
    storage.setItem(COURSE_KEYS.cards(id), "{}");
    storage.setItem(COURSE_KEYS.plan(id), "[]");
    storage.setItem(COURSE_KEYS.planSummary(id), "{}");
    storage.setItem(COURSE_KEYS.deckPosition(id), "3");
    storage.setItem("studypack:theme", "dark"); // not course data — must survive
    j.erase();
    expect(storage.dump()).toEqual({ "studypack:theme": "dark" });
  });

  it("survives corrupt storage and works with no storage at all (SSR)", () => {
    const { storage } = setup();
    storage.setItem(COURSE_KEYS.journal(id), "{not json");
    expect(readCurrent(id, storage).events).toEqual([]);
    const ssr = openJournal(pack, { storage: null });
    expect(() => ssr.quizAnswered(q("q1"), { score: 1, selfRated: false })).not.toThrow();
    expect(ssr.own().events).toEqual([]);
    expect(readCurrent(id, null).events).toEqual([]);
  });
});
