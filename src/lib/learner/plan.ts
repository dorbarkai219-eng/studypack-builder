import type { CoursePack } from "@/lib/coursepack/schema";
import { daysUntil } from "@/lib/date";
import { questionBlockId, topoOrder } from "@/lib/learner/topics";
import type { LearnerSettings, LearningEvent, TopicMastery, TopicStatus } from "@/lib/learner/types";

/**
 * The Learning Orchestrator's decision layer — deterministic and
 * explainable. It answers the one question the home screen asks every
 * day: "what is the single best thing for me to study now, and why?"
 *
 * Design decision (see docs/LEARNING-OS.md): this is a rules engine over
 * the learner model, not an LLM agent. Choosing the next action needs no
 * language generation; a deterministic policy is free, instant, testable
 * and gives the same answer twice. LLM roles (tutor / solver / examiner)
 * are invoked only where language or reasoning is the product.
 */

export type ActionKind = "diagnose" | "prerequisite" | "practice" | "review" | "learn" | "exam";

export interface NextAction {
  kind: ActionKind;
  blockId: string | null;
  title: { he: string; en: string };
  why: { he: string; en: string };
  minutes: number;
  href: string;
  priority: number;
}

export interface PlanContext {
  pack: CoursePack;
  topics: TopicMastery[];
  events: LearningEvent[];
  settings: LearnerSettings;
  now: number;
}

export function examDateOf(ctx: Pick<PlanContext, "pack" | "settings">): string {
  return ctx.settings.examDate ?? ctx.pack.course.examDate;
}

export function daysLeft(ctx: Pick<PlanContext, "pack" | "settings" | "now">): number {
  return daysUntil(examDateOf(ctx), new Date(ctx.now));
}

function questionsPerBlock(pack: CoursePack): Map<string, number> {
  const m = new Map<string, number>();
  for (const q of pack.quiz) {
    const b = questionBlockId(pack, q);
    if (b) m.set(b, (m.get(b) ?? 0) + 1);
  }
  return m;
}

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const isGap = (s: TopicStatus) => s === "weak" || s === "unexplored" || s === "insufficient";

export function rankActions(ctx: PlanContext): NextAction[] {
  const { pack, topics, events, now } = ctx;
  const id = pack.course.id;
  const left = daysLeft(ctx);
  const urgency = left >= 0 && left <= 7 ? 1.4 : 1;
  const qCount = questionsPerBlock(pack);
  const byId = new Map(topics.map((t) => [t.blockId, t]));
  const blocks = new Map(pack.blocks.map((b) => [b.id, b]));
  const weak = new Set(pack.course.weakTopics.map((w) => w.toLowerCase()));
  const importance = (t: TopicMastery) =>
    1 + t.starLevel + ([...weak].some((w) => t.title.toLowerCase().includes(w)) ? 0.5 : 0);
  const realAnswers = events.filter((e) => !(e.kind === "flashcard" && e.selfRated)).length;
  const out: NextAction[] = [];

  // 0. Cold start — a short interleaved diagnostic beats guessing.
  if (realAnswers < 8 && pack.quiz.length > 0) {
    out.push({
      kind: "diagnose",
      blockId: null,
      title: { he: "אבחון פתיחה: 8 שאלות מעורבות", en: "Opening diagnostic: 8 mixed questions" },
      why: {
        he: "עוד אין מספיק נתונים כדי לדעת מה את/ה כבר יודע/ת. 8 שאלות מנושאים שונים יבנו תמונה ראשונה — בלי ניחושים.",
        en: "There isn't enough data yet to know what you already know. Eight questions across topics build a first picture — no guessing.",
      },
      minutes: 12,
      href: `/quiz/${id}?mode=diagnostic`,
      // Above any single-topic score: with < 8 answers, per-topic priorities
      // are driven by stars, not evidence, so the mixed diagnostic must lead.
      priority: 10_000,
    });
  }

  for (const t of topics) {
    const imp = importance(t);
    const hasQ = (qCount.get(t.blockId) ?? 0) > 0;
    const block = blocks.get(t.blockId);

    // 1. Weak topic whose prerequisite is also a gap → reroute to the prerequisite.
    if (t.status === "weak" && block) {
      const gapPre = block.prerequisites
        .map((p) => byId.get(p.blockId))
        .find((p): p is TopicMastery => !!p && isGap(p.status));
      if (gapPre) {
        out.push({
          kind: "prerequisite",
          blockId: gapPre.blockId,
          title: { he: `קודם יסודות: ${gapPre.title}`, en: `Foundations first: ${gapPre.title}` },
          why: {
            he: `הקושי ב"${t.title}" (${pct(t.mastery)}) נשען על "${gapPre.title}", שעדיין לא מבוסס. סגירת היסוד תחסוך זמן בנושא המתקדם. (קשר תלות: ${block.prerequisites.find((p) => p.blockId === gapPre.blockId)?.status === "verified" ? "מאומת" : "מוסק"})`,
            en: `Your difficulty with "${t.title}" (${pct(t.mastery)}) rests on "${gapPre.title}", which isn't solid yet. Fixing the foundation saves time on the advanced topic.`,
          },
          minutes: 20,
          href: (qCount.get(gapPre.blockId) ?? 0) > 0 ? `/quiz/${id}?block=${gapPre.blockId}` : `/deck/${id}`,
          priority: 60 * imp * urgency,
        });
        continue;
      }
    }

    if (t.status === "fading") {
      out.push({
        kind: "review",
        blockId: t.blockId,
        title: { he: `רענון: ${t.title}`, en: `Refresh: ${t.title}` },
        why: {
          he: `שלטת בנושא, אבל לפי מודל השכחה הזכירה ירדה לכ-${pct(t.predictedRecall)}. חזרה קצרה עכשיו זולה יותר מלמידה מחדש. (הערכה, לא מדידה)`,
          en: `You knew this, but the forgetting model puts recall near ${pct(t.predictedRecall)}. A short review now is cheaper than relearning. (Estimate, not a measurement)`,
        },
        minutes: 10,
        href: `/flashcards/${id}?block=${t.blockId}`,
        priority: 45 * imp * (1 - (t.predictedRecall ?? 0.5)) * 2 * urgency,
      });
    } else if (t.status === "weak") {
      const topErr = Object.entries(t.errorCounts).sort((a, b) => b[1] - a[1])[0];
      out.push({
        kind: hasQ ? "practice" : "learn",
        blockId: t.blockId,
        title: { he: `תרגול ממוקד: ${t.title}`, en: `Targeted practice: ${t.title}` },
        why: {
          he: `הצלחה של ${pct(t.mastery)} על ${t.attempts} ניסיונות (טווח סביר \u2066${pct(t.low)}–${pct(t.high)}\u2069)${topErr ? `; הטעות החוזרת: ${ERROR_HE[topErr[0]] ?? topErr[0]}` : ""}. ${t.starLevel === 2 ? "נושא כבד במבחן." : ""}`.trim(),
          en: `${pct(t.mastery)} success over ${t.attempts} attempts (plausible range ${pct(t.low)}–${pct(t.high)}).${t.starLevel === 2 ? " Heavy exam topic." : ""}`,
        },
        minutes: 20,
        href: hasQ ? `/quiz/${id}?block=${t.blockId}` : `/deck/${id}`,
        priority: 50 * imp * (1 - (t.mastery ?? 0.5)) * urgency,
      });
    } else if (t.status === "unexplored" || t.status === "insufficient") {
      out.push({
        kind: hasQ ? "diagnose" : "learn",
        blockId: t.blockId,
        title: hasQ
          ? { he: `בדיקת מצב: ${t.title}`, en: `Check: ${t.title}` }
          : { he: `ללמוד: ${t.title}`, en: `Learn: ${t.title}` },
        why: {
          he: t.status === "unexplored"
            ? `עוד לא נאסף שום מידע על הנושא הזה${t.starLevel ? ` — והוא מסומן כחשוב במבחן (${"★".repeat(t.starLevel)})` : ""}. אי אפשר לדעת אם זה פער עד שבודקים.`
            : `יש רק ${t.attempts} תשובות בנושא — מעט מדי כדי לקבוע רמת שליטה.`,
          en: t.status === "unexplored"
            ? "No evidence on this topic yet — you can't know if it's a gap until you check."
            : `Only ${t.attempts} answers here — too few to judge.`,
        },
        minutes: 15,
        href: hasQ ? `/quiz/${id}?block=${t.blockId}` : `/deck/${id}`,
        priority: 40 * imp * urgency * (hasQ ? 1 : 0.8),
      });
    } else if (t.status === "developing") {
      out.push({
        kind: hasQ ? "practice" : "review",
        blockId: t.blockId,
        title: { he: `לחזק: ${t.title}`, en: `Strengthen: ${t.title}` },
        why: {
          he: `${pct(t.mastery)} הצלחה — קרוב, אבל עוד לא יציב. שאלות חדשות יבדקו אם זו הבנה או זיכרון של השאלות.`,
          en: `${pct(t.mastery)} success — close, not yet stable. New questions will test understanding vs. memory of items.`,
        },
        minutes: 15,
        href: hasQ ? `/quiz/${id}?block=${t.blockId}` : `/flashcards/${id}?block=${t.blockId}`,
        priority: 30 * imp * (1 - (t.mastery ?? 0.5)) * urgency,
      });
    }
  }

  // Exam simulation once most material is tested, or close to the exam.
  const judgedShare = topics.length
    ? topics.filter((t) => !["unexplored", "insufficient"].includes(t.status)).length / topics.length
    : 0;
  const lastExam = Math.max(0, ...events.filter((e) => e.timed).map((e) => e.ts));
  const daysSinceExam = lastExam ? (now - lastExam) / 86_400_000 : Infinity;
  if (pack.quiz.length >= 5 && (judgedShare >= 0.6 || (left >= 0 && left <= 5)) && daysSinceExam > 2) {
    out.push({
      kind: "exam",
      blockId: null,
      title: { he: "סימולציית מבחן בתנאי אמת", en: "Real-conditions exam simulation" },
      why: {
        he: `${Math.round(judgedShare * 100)}% מהנושאים כבר נבדקו${left >= 0 ? ` ונשארו ${left} ימים` : ""}. הגיע הזמן לבדוק ביצוע תחת שעון ובלי רמזים — שם מתגלים פערים שתרגול רגיל מסתיר.`,
        en: `${Math.round(judgedShare * 100)}% of topics are tested. Time to perform under a clock without hints — that's where gaps hidden by practice show up.`,
      },
      minutes: 45,
      href: `/arena/${id}`,
      priority: 55 * urgency * (left >= 0 && left <= 5 ? 1.5 : 1),
    });
  }

  // One card per (kind, topic): a shared prerequisite of several weak topics
  // keeps only its strongest reason instead of repeating.
  const best = new Map<string, NextAction>();
  for (const a of out) {
    const k = `${a.kind}:${a.blockId ?? "-"}`;
    const prev = best.get(k);
    if (!prev || a.priority > prev.priority) best.set(k, a);
  }
  return [...best.values()].sort((a, b) => b.priority - a.priority);
}

export const ERROR_HE: Record<string, string> = {
  concept: "אי-הבנה של המושג",
  formula: "בחירת נוסחה/מודל שגוי",
  calculation: "טעות חישוב",
  substitution: "הצבת נתונים שגויה",
  sign: "טעות בסימן",
  misread: "קריאה שגויה של השאלה",
  prerequisite: "חוסר בידע מקדים",
  time: "לחץ זמן",
  guess: "ניחוש",
};
export const ERROR_EN: Record<string, string> = {
  concept: "Concept not understood",
  formula: "Wrong formula / model",
  calculation: "Calculation slip",
  substitution: "Wrong substitution",
  sign: "Sign error",
  misread: "Misread the question",
  prerequisite: "Missing prerequisite",
  time: "Time pressure",
  guess: "Guess",
};

// ── Learning Tunnel ─────────────────────────────────────────────────────────

export interface TunnelStation {
  kind: "topic" | "checkpoint" | "exam";
  blockId?: string;
  title: string;
  status?: TopicStatus;
  mastery?: number | null;
  starLevel?: number;
  /** Station lies on a detour (prerequisite of a weak topic). */
  detour?: boolean;
}

export interface Feasibility {
  state: "realistic" | "tight" | "unrealistic" | "past" | "unknown";
  neededMinutes: number;
  availableMinutes: number;
  daysLeft: number;
}

const NEED_FACTOR: Record<TopicStatus, number> = {
  unexplored: 1,
  insufficient: 0.9,
  weak: 1,
  developing: 0.5,
  fading: 0.25,
  mastered: 0.1,
};

/** Rough study-time model (documented assumption): 40 min per topic + 20 per star. */
export function feasibility(ctx: PlanContext): Feasibility {
  const left = daysLeft(ctx);
  const needed = Math.round(
    ctx.topics.reduce((s, t) => s + (40 + 20 * t.starLevel) * NEED_FACTOR[t.status], 0) +
      (ctx.pack.quiz.length ? 90 : 0), // one full simulation + review
  );
  if (left < 0) return { state: "past", neededMinutes: needed, availableMinutes: 0, daysLeft: left };
  const available = Math.max(0, left) * ctx.settings.dailyMinutes + ctx.settings.dailyMinutes; // today counts
  const r = available > 0 ? needed / available : Infinity;
  const state = r <= 0.8 ? "realistic" : r <= 1.1 ? "tight" : "unrealistic";
  return { state, neededMinutes: needed, availableMinutes: available, daysLeft: left };
}

export function buildTunnel(ctx: PlanContext): TunnelStation[] {
  const order = topoOrder(ctx.pack);
  const byId = new Map(ctx.topics.map((t) => [t.blockId, t]));
  const detours = new Set<string>();
  for (const b of ctx.pack.blocks) {
    if (byId.get(b.id)?.status !== "weak") continue;
    for (const p of b.prerequisites) if (isGap(byId.get(p.blockId)?.status ?? "unexplored")) detours.add(p.blockId);
  }
  const out: TunnelStation[] = [];
  const third = Math.max(1, Math.ceil(order.length / 3));
  order.forEach((b, i) => {
    const t = byId.get(b.id);
    out.push({
      kind: "topic",
      blockId: b.id,
      title: b.title,
      status: t?.status ?? "unexplored",
      mastery: t?.mastery ?? null,
      starLevel: b.starLevel,
      detour: detours.has(b.id),
    });
    if ((i + 1) % third === 0 && i < order.length - 1) {
      out.push({ kind: "checkpoint", title: `מבחן ביניים ${(i + 1) / third}` });
    }
  });
  out.push({ kind: "exam", title: "המבחן" });
  return out;
}
