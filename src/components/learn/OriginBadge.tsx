import type { QuizQuestion } from "@/lib/coursepack/schema";

/**
 * Provenance chip for a question (spec §10/§18): an AI-generated or
 * undocumented question is never shown as if it came from a real exam.
 */
const LABEL: Record<QuizQuestion["origin"], { he: string; en: string; cls: string }> = {
  "past-exam": { he: "מבחן עבר", en: "Past exam", cls: "nb-pill-lime" },
  "sample-exam": { he: "מבחן לדוגמה", en: "Sample exam", cls: "nb-pill-lime" },
  "course-material": { he: "מחומר הקורס", en: "Course material", cls: "" },
  "ai-generated": { he: "נוצרה ע״י AI", en: "AI-generated", cls: "" },
  unknown: { he: "מקור לא מתועד", en: "Source not documented", cls: "" },
};

export function OriginBadge({ origin, isHe }: { origin: QuizQuestion["origin"]; isHe: boolean }) {
  const l = LABEL[origin];
  return (
    <span className={`nb-pill text-[11px] ${l.cls}`} title={isHe ? "מקור השאלה" : "Question source"}>
      {isHe ? l.he : l.en}
    </span>
  );
}
