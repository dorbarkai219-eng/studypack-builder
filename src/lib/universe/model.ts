import type { CoursePack } from "@/lib/coursepack/schema";
import { depths, sortedBlocks } from "@/lib/learner/topics";
import type { LearnerView } from "@/lib/learner/view";
import type { TopicMastery, TopicStatus } from "@/lib/learner/types";

/**
 * Knowledge Universe — the pure model behind the 3D scene (PRISM engine).
 *
 * The PRISM idea carried over: candidates are scored by a weighted mean of
 * transparent 0–100 criteria, and the student moves the weights. Here the
 * candidates are TOPICS and the question is "what should I study next?".
 * Every criterion is derived from the learner model; where a value is
 * unknown it is marked, never invented.
 */

export const MAX_TOPICS = 24; // shader uniform array size (uCandH[24])

export type CriterionId = "gap" | "exam" | "forget" | "unlock" | "unknown";

export interface Criterion {
  id: CriterionId;
  he: string;
  en: string;
  hintHe: string;
  hintEn: string;
  /** Default weight (0–60 slider, like PRISM). */
  w: number;
}

export const CRITERIA: Criterion[] = [
  { id: "gap", he: "פער שליטה", en: "Mastery gap", hintHe: "100 = לא שולט בכלל, לפי הערכת המודל", hintEn: "100 = no mastery, per the model", w: 35 },
  { id: "exam", he: "משקל במבחן", en: "Exam weight", hintHe: "כוכבים בחומר הקורס + נושא שסימנת כחלש", hintEn: "Stars in the course pack + your weak topics", w: 25 },
  { id: "forget", he: "סיכון שכחה", en: "Forgetting risk", hintHe: "הערכה ממודל שכחה, לא מדידה", hintEn: "Forgetting-model estimate", w: 15 },
  { id: "unlock", he: "פותח נושאים אחרים", en: "Unlocks others", hintHe: "כמה נושאים נשענים עליו", hintEn: "How many topics build on it", w: 15 },
  { id: "unknown", he: "חוסר ודאות", en: "Uncertainty", hintHe: "כמה מעט יודעים עליו — שווה לבדוק", hintEn: "How little we know — worth checking", w: 10 },
];

export type Weights = Record<CriterionId, number>;
export const DEFAULT_WEIGHTS: Weights = Object.fromEntries(CRITERIA.map((c) => [c.id, c.w])) as Weights;

export interface UniverseTopic {
  blockId: string;
  /** Index into the shader's per-topic arrays. */
  i: number;
  title: string;
  short: string;
  starLevel: number;
  status: TopicStatus;
  mastery: number | null;
  x: number;
  z: number;
  crit: Record<CriterionId, number>;
  /** gap is an assumption (50) because the topic was never measured. */
  gapAssumed: boolean;
}

const pct100 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100);

/** Transitive dependents count per block (how much a topic unlocks). */
export function dependents(pack: CoursePack): Map<string, number> {
  const kids = new Map<string, string[]>();
  for (const b of pack.blocks)
    for (const p of b.prerequisites) kids.set(p.blockId, [...(kids.get(p.blockId) ?? []), b.id]);
  const out = new Map<string, number>();
  for (const b of pack.blocks) {
    const seen = new Set<string>();
    const stack = [...(kids.get(b.id) ?? [])];
    while (stack.length) {
      const k = stack.pop()!;
      if (seen.has(k) || k === b.id) continue;
      seen.add(k);
      stack.push(...(kids.get(k) ?? []));
    }
    out.set(b.id, seen.size);
  }
  return out;
}

export function criteriaFor(pack: CoursePack, t: TopicMastery, deps: Map<string, number>): { crit: Record<CriterionId, number>; gapAssumed: boolean } {
  const weak = pack.course.weakTopics.some((w) => w && t.title.toLowerCase().includes(w.toLowerCase()));
  const judged = t.status !== "unexplored" && t.status !== "insufficient";
  const maxDeps = Math.max(1, pack.blocks.length - 1);
  return {
    gapAssumed: !judged,
    crit: {
      gap: judged ? pct100(1 - (t.mastery ?? 0)) : 50,
      exam: Math.min(100, Math.round((t.starLevel / 2) * 80 + (weak ? 20 : 0))),
      forget: t.predictedRecall === null ? 0 : pct100(1 - t.predictedRecall),
      unlock: pct100((deps.get(t.blockId) ?? 0) / maxDeps),
      unknown: pct100(1 - Math.min(1, t.evidence / 12)),
    },
  };
}

/** PRISM's live score: weighted mean of 0–100 criteria. */
export function score(crit: Record<CriterionId, number>, w: Weights): number {
  let sum = 0;
  let ws = 0;
  for (const c of CRITERIA) {
    const k = w[c.id] ?? 0;
    sum += k * crit[c.id];
    ws += k;
  }
  return ws ? sum / ws : 0;
}

export function rank(topics: UniverseTopic[], w: Weights) {
  return topics.map((t) => ({ t, score: score(t.crit, w) })).sort((a, b) => b.score - a.score);
}

/** Ground layout: prerequisite depth along x (reading direction), siblings spread along z. */
export function layout(pack: CoursePack, rtl: boolean): { pos: Map<string, { x: number; z: number }>; radius: number } {
  const d = depths(pack);
  const cols = new Map<number, string[]>();
  for (const b of sortedBlocks(pack)) {
    const k = d.get(b.id) ?? 0;
    cols.set(k, [...(cols.get(k) ?? []), b.id]);
  }
  // A pack without edges is one long column — fold it into a grid instead.
  if (cols.size === 1) {
    const ids = cols.get(0)!;
    cols.clear();
    const per = Math.ceil(Math.sqrt(ids.length));
    ids.forEach((id, i) => {
      const c = Math.floor(i / per);
      cols.set(c, [...(cols.get(c) ?? []), id]);
    });
  }
  const STEP_X = 260;
  const STEP_Z = 230;
  const n = cols.size;
  const pos = new Map<string, { x: number; z: number }>();
  let radius = 300;
  for (const [c, ids] of cols) {
    const x0 = (c - (n - 1) / 2) * STEP_X;
    const x = rtl ? -x0 : x0; // RTL: foundations on the east (right on screen from the default view)
    ids.forEach((id, j) => {
      const z = (j - (ids.length - 1) / 2) * STEP_Z + (c % 2 ? STEP_Z / 4 : 0);
      pos.set(id, { x, z });
      radius = Math.max(radius, Math.hypot(x, z) + 140);
    });
  }
  return { pos, radius };
}

export function universeTopics(pack: CoursePack, view: LearnerView, rtl: boolean): { topics: UniverseTopic[]; radius: number } {
  const { pos, radius } = layout(pack, rtl);
  const deps = dependents(pack);
  const topics = view.topics.slice(0, MAX_TOPICS).map((t, i) => {
    const p = pos.get(t.blockId) ?? { x: 0, z: 0 };
    const { crit, gapAssumed } = criteriaFor(pack, t, deps);
    return {
      blockId: t.blockId,
      i,
      title: t.title,
      short: t.title.split(/[:—(]/)[0].trim(),
      starLevel: t.starLevel,
      status: t.status,
      mastery: t.mastery,
      x: p.x,
      z: p.z,
      crit,
      gapAssumed,
    };
  });
  return { topics, radius };
}

// ── Story (PRISM's director pattern: chapters = state, titles = conclusions) ──

export type ChapterId = "intro" | "strong" | "gaps" | "links" | "next";
export type HeightMode = "mastery" | "priority";

export interface Chapter {
  id: ChapterId;
  nav: { he: string; en: string };
  kicker: { he: string; en: string };
  title: { he: string; en: string };
  body: { he: string; en: string }[];
  note?: { he: string; en: string };
  cam: { t: [number, number, number]; yaw: number; pitch: number; dist: number };
  heights: HeightMode;
  /** Layer visibility: towers, plazas, rails, fog, frames. */
  layers: { towers: number; rails: number; fog: number; frames: number };
  focus: string | null;
  orbit: boolean;
  ui: "stats" | "strong" | "gaps" | "links" | "ranking";
}

const centroid = (ts: UniverseTopic[]) =>
  ts.length ? [ts.reduce((s, t) => s + t.x, 0) / ts.length, 0, ts.reduce((s, t) => s + t.z, 0) / ts.length] as [number, number, number] : ([0, 0, 0] as [number, number, number]);

export function buildStory(
  pack: CoursePack,
  view: LearnerView,
  topics: UniverseTopic[],
  radius: number,
  w: Weights,
): Chapter[] {
  const n = topics.length;
  const judged = topics.filter((t) => t.status !== "unexplored" && t.status !== "insufficient");
  const strong = topics.filter((t) => t.status === "mastered");
  const weak = topics
    .filter((t) => t.status === "weak" || t.status === "fading")
    .sort((a, b) => (a.mastery ?? 0) - (b.mastery ?? 0));
  const fog = topics.filter((t) => t.status === "unexplored" || t.status === "insufficient");
  const top = rank(topics, w)[0]?.t;
  const edges = pack.blocks.reduce((s, b) => s + b.prerequisites.length, 0);
  const inferred = pack.blocks.reduce((s, b) => s + b.prerequisites.filter((p) => p.status !== "verified").length, 0);
  const far = Math.max(1400, radius * 2.6);
  const list = (ts: UniverseTopic[], k = 3) => ts.slice(0, k).map((t) => t.short).join(", ");
  const allLayers = { towers: 1, rails: 1, fog: 1, frames: 1 };

  return [
    {
      id: "intro",
      nav: { he: "פתיחה", en: "Intro" },
      kicker: { he: "עולם הידע", en: "Knowledge universe" },
      title: {
        he: judged.length ? `${judged.length} מתוך ${n} נושאים כבר נמדדו` : `${n} נושאים, עוד אף אחד לא נמדד`,
        en: judged.length ? `${judged.length} of ${n} topics measured` : `${n} topics, none measured yet`,
      },
      body: [
        {
          he: `כל מגדל הוא נושא בקורס "${pack.course.title}". הגובה הוא רמת השליטה המשוערת שלך: מסגרת דקה מסמנת 100%. ערפל אומר שעוד אין מספיק נתונים — לא שאתה חלש.`,
          en: "Each tower is a course topic. Height = your estimated mastery; the thin frame marks 100%. Fog means not enough data — not weakness.",
        },
        { he: "גררו לסיבוב, גלילה לזום. החצים במקלדת מעבירים פרק.", en: "Drag to orbit, scroll to zoom. Arrow keys change chapter." },
      ],
      cam: { t: [0, 40, 0], yaw: 228, pitch: 32, dist: far },
      heights: "mastery",
      layers: allLayers,
      focus: null,
      orbit: true,
      ui: "stats",
    },
    {
      id: "strong",
      nav: { he: "חוזקות", en: "Strengths" },
      kicker: { he: "שכבה 1 · מה כבר יציב", en: "Layer 1 · What's solid" },
      title: strong.length
        ? { he: `${strong.length} נושאים כבר עומדים יציב`, en: `${strong.length} topics are solid` }
        : { he: "עוד אין נושא שאפשר לקרוא לו יציב", en: "No topic is solid yet" },
      body: [
        strong.length
          ? { he: `${list(strong)}${strong.length > 3 ? " ועוד" : ""}. "יציב" כאן אומר שגם הגבול התחתון של ההערכה גבוה — לא רק הממוצע.`, en: `${list(strong)}. "Solid" means even the lower bound is high.` }
          : { he: "נושא נחשב יציב רק כשגם הגבול התחתון של ההערכה מעל 60% והממוצע מעל 80%. זה דורש כמה תשובות נכונות, לא אחת.", en: "A topic is solid only when the lower bound is above 60% and the mean above 80%." },
      ],
      cam: strong.length
        ? { t: [centroid(strong)[0], 60, centroid(strong)[2]], yaw: 214, pitch: 26, dist: Math.max(900, radius * 1.4) }
        : { t: [0, 40, 0], yaw: 214, pitch: 30, dist: far * 0.8 },
      heights: "mastery",
      layers: allLayers,
      focus: strong[0]?.blockId ?? null,
      orbit: false,
      ui: "strong",
    },
    {
      id: "gaps",
      nav: { he: "פערים", en: "Gaps" },
      kicker: { he: "שכבה 2 · פערים וערפל", en: "Layer 2 · Gaps and fog" },
      title: weak.length
        ? { he: `הפער הגדול: ${weak[0].short}`, en: `Biggest gap: ${weak[0].short}` }
        : fog.length
          ? { he: `${fog.length} נושאים עדיין בערפל`, en: `${fog.length} topics still in fog` }
          : { he: "לא נמדדו פערים", en: "No gaps measured" },
      body: [
        weak.length
          ? { he: `מגדלים נמוכים באדום ובכתום: ${list(weak)}. אלה נושאים שנמדדו — יש בסיס להגיד שהם חלשים.`, en: `Low red/orange towers: ${list(weak)}. These were measured.` }
          : { he: "אין עדיין נושא שנמדד כחלש.", en: "No topic has been measured as weak yet." },
        fog.length
          ? { he: `בערפל: ${list(fog)}${fog.length > 3 ? " ועוד" : ""}. לא יודעים אם זה פער עד שבודקים — לכן הערפל, ולא מגדל נמוך.`, en: `In fog: ${list(fog)}. Unknown until checked.` }
          : { he: "כל הנושאים נבדקו לפחות פעם אחת.", en: "Every topic has been checked." },
      ],
      cam: weak.length
        ? { t: [weak[0].x, 50, weak[0].z], yaw: 238, pitch: 24, dist: 820 }
        : { t: [centroid(fog)[0], 40, centroid(fog)[2]], yaw: 238, pitch: 30, dist: Math.max(1000, radius * 1.5) },
      heights: "mastery",
      layers: allLayers,
      focus: weak[0]?.blockId ?? null,
      orbit: false,
      ui: "gaps",
    },
    {
      id: "links",
      nav: { he: "קשרים", en: "Links" },
      kicker: { he: "שכבה 3 · מה נשען על מה", en: "Layer 3 · What builds on what" },
      title: edges
        ? { he: `${edges} קשרים: היסודות מחזיקים את השאר`, en: `${edges} links: foundations carry the rest` }
        : { he: "לקורס הזה עוד לא הוגדרו קשרים", en: "No links defined for this course yet" },
      body: [
        edges
          ? { he: "המסילות מחברות נושא לנושאים שהוא נשען עליהם. כשנושא מתקדם חלש והיסוד שלו בערפל, הצעד הנכון הוא היסוד.", en: "Rails connect a topic to what it builds on. If an advanced topic is weak and its foundation is foggy, go to the foundation." }
          : { he: "בלי קשרים המערכת לא יכולה לנתב לידע מקדים. חילוץ קשרים אוטומטי מהחומר נמצא במפת הדרכים.", en: "Without links the system can't reroute to prerequisites." },
      ],
      note: inferred ? { he: `${inferred} מתוך ${edges} קשרים מוסקים מסדר ההרצאות (קו מקווקו), לא מאומתים בחומר.`, en: `${inferred} of ${edges} links are inferred (dashed), not verified.` } : undefined,
      cam: { t: [0, 0, 0], yaw: 200, pitch: 72, dist: far * 0.95 },
      heights: "mastery",
      layers: { towers: 0.35, rails: 1, fog: 0.4, frames: 0 },
      focus: null,
      orbit: false,
      ui: "links",
    },
    {
      id: "next",
      nav: { he: "הצעד הבא", en: "Next" },
      kicker: { he: "שכבה 4 · החלטה, ציון חי", en: "Layer 4 · Decision, live score" },
      title: top ? { he: `עכשיו: ${top.short}`, en: `Now: ${top.short}` } : { he: "אין נושאים", en: "No topics" },
      body: [
        {
          he: "בפרק הזה גובה המגדל הוא ציון העדיפות, לא השליטה. הזיזו את המשקלים לפי מה שחשוב לכם — הדירוג והמגדלים מתעדכנים מיד.",
          en: "Here tower height is the priority score, not mastery. Move the weights — ranking and towers update live.",
        },
      ],
      note: {
        he: "הציון הוא ממוצע משוקלל שקוף של 5 קריטריונים מתוך מודל הלומד. בנושא שלא נמדד, הפער נלקח כ-50 (לא ידוע) ומסומן.",
        en: "A transparent weighted mean of 5 criteria from the learner model. Unmeasured gap = 50 (unknown), marked.",
      },
      cam: top ? { t: [top.x, 60, top.z], yaw: 228, pitch: 28, dist: 1000 } : { t: [0, 0, 0], yaw: 228, pitch: 30, dist: far },
      heights: "priority",
      layers: { towers: 1, rails: 0.6, fog: 0.5, frames: 0 },
      focus: top?.blockId ?? null,
      orbit: false,
      ui: "ranking",
    },
  ];
}
