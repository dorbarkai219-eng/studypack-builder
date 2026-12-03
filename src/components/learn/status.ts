import type { Confidence, TopicStatus } from "@/lib/learner/types";

/** One place that maps learner status → color + words. Colors are CSS tokens (dark-mode safe). */
export const STATUS: Record<TopicStatus, { he: string; en: string; fill: string; stroke: string }> = {
  mastered: { he: "שולט", en: "Mastered", fill: "var(--color-tip)", stroke: "var(--color-tip)" },
  developing: { he: "בתהליך", en: "Developing", fill: "var(--color-orange)", stroke: "var(--color-orange)" },
  weak: { he: "חלש", en: "Weak", fill: "var(--color-mistake)", stroke: "var(--color-mistake)" },
  fading: { he: "דורש רענון", en: "Needs review", fill: "var(--color-example)", stroke: "var(--color-example)" },
  insufficient: { he: "מעט נתונים", en: "Too little data", fill: "var(--color-lines)", stroke: "var(--color-muted)" },
  unexplored: { he: "טרם נחקר", en: "Unexplored", fill: "var(--color-paper)", stroke: "var(--color-muted)" },
};

export const CONFIDENCE: Record<Confidence, { he: string; en: string; opacity: number }> = {
  none: { he: "אין ודאות", en: "no confidence", opacity: 0.35 },
  low: { he: "ודאות נמוכה", en: "low confidence", opacity: 0.55 },
  medium: { he: "ודאות בינונית", en: "medium confidence", opacity: 0.8 },
  high: { he: "ודאות גבוהה", en: "high confidence", opacity: 1 },
};

export const pct = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`);

export function masteryColor(m: number | null): string {
  if (m === null) return "var(--color-lines)";
  if (m < 0.55) return "var(--color-mistake)";
  if (m < 0.8) return "var(--color-orange)";
  return "var(--color-tip)";
}

export const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Status → desk instrument. The same instrument always means the same
 * thing: green highlighter = mastered, yellow = developing, orange =
 * needs a refresh, red pen = weak, pencil dashes = not opened / too little.
 */
export const INSTRUMENT: Record<TopicStatus, { mark: string; tab: string; fill: string; he: string; en: string }> = {
  mastered: { mark: "hl-lime", tab: "var(--color-lime)", fill: "var(--color-lime)", he: "מסומן בירוק", en: "green highlighter" },
  developing: { mark: "hl", tab: "var(--color-hl)", fill: "var(--color-hl)", he: "בסימון צהוב", en: "yellow highlighter" },
  fading: { mark: "hl-orange", tab: "#ffb35c", fill: "#ffb35c", he: "דהה — לרענן", en: "fading" },
  weak: { mark: "pen-underline", tab: "var(--color-mistake)", fill: "var(--color-mistake)", he: "סימון אדום", en: "red pen" },
  insufficient: { mark: "", tab: "var(--color-paper)", fill: "var(--color-graphite)", he: "בעיפרון", en: "pencil" },
  unexplored: { mark: "", tab: "var(--color-paper)", fill: "var(--color-graphite)", he: "עוד לא נפתח", en: "not opened" },
};

/** Paper layers under a topic card = how much evidence we have. */
export const LAYERS: Record<Confidence, number> = { none: 0, low: 1, medium: 2, high: 3 };

/**
 * The one thing to do when a student taps a topic — straight to the
 * action, no intermediate panel. Mirrors the orchestrator's reasoning in
 * plain rules so the map stays predictable.
 */
export function topicAction(
  packId: string,
  t: { blockId: string; status: TopicStatus },
  hasQuestions: boolean,
): { href: string; he: string; en: string } {
  const study = `/study/${packId}/${t.blockId}`;
  const drill = `/quiz/${packId}?block=${t.blockId}`;
  switch (t.status) {
    case "unexplored":
      return { href: study, he: "לפתוח וללמוד", en: "Open and learn" };
    case "insufficient":
      return hasQuestions ? { href: drill, he: "עוד כמה שאלות", en: "A few more questions" } : { href: study, he: "להמשיך ללמוד", en: "Keep learning" };
    case "weak":
      return { href: study, he: "לחזור להסבר ולתרגל", en: "Re-learn, then practise" };
    case "fading":
      return hasQuestions ? { href: drill, he: "רענון קצר", en: "Quick refresh" } : { href: study, he: "רענון", en: "Refresh" };
    case "developing":
      return hasQuestions ? { href: drill, he: "לתרגל עוד", en: "Practise more" } : { href: study, he: "להעמיק", en: "Go deeper" };
    case "mastered":
      return hasQuestions ? { href: drill, he: "לשמור על חדות", en: "Keep it sharp" } : { href: study, he: "לעבור על החומר", en: "Review" };
  }
}
