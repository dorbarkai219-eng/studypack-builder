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
