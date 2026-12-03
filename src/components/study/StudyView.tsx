"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { computeLearnerView } from "@/lib/learner/view";
import { questionBlockId, sortedBlocks } from "@/lib/learner/topics";
import type { TopicStatus } from "@/lib/learner/types";
import { useLearner } from "@/components/learn/useLearner";
import { CONFIDENCE, INSTRUMENT, STATUS, pct } from "@/components/learn/status";
import { Ltr } from "@/components/cheatsheet/Ltr";
import { Icon, type IconName } from "@/components/ui/Icon";
import { QuestionCard, type AnswerResult } from "@/components/practice/QuestionCard";
import { TopicVisual, VISUAL_TITLE } from "@/components/study/Visuals";
import { UniverseMini } from "@/components/universe/UniverseMini";

/**
 * The study screen for one topic — the middle of the student's path:
 *   material map → THIS SHEET (see it, read it, check yourself) → feedback.
 * Laid out as a sheet on the desk with index tabs for every topic, a live
 * illustration built from the topic's own example, the ideas and formulas,
 * and the topic's questions inline. Every answer updates the learner log,
 * and the sheet shows what changed.
 */
export function StudyView({ pack, blockId }: { pack: CoursePack; blockId: string }) {
  const isHe = pack.course.outputLanguage === "he";
  const L = (he: string, en: string) => (isHe ? he : en);
  const id = pack.course.id;
  const blocks = useMemo(() => sortedBlocks(pack), [pack]);
  const idx = blocks.findIndex((b) => b.id === blockId);
  const block = blocks[idx];
  const snap = useLearner(id);
  const view = useMemo(() => (snap ? computeLearnerView(pack, snap.state, snap.now) : null), [pack, snap]);
  const topic = view?.topics.find((t) => t.blockId === blockId) ?? null;
  const status: TopicStatus = topic?.status ?? "unexplored";
  const questions = useMemo(() => pack.quiz.filter((q) => questionBlockId(pack, q) === blockId), [pack, blockId]);
  const prev = blocks[idx - 1];
  const next = blocks[idx + 1];

  // "What changed": remember the status when the sheet opened.
  const [opened, setOpened] = useState<TopicStatus | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (topic && opened === null) setOpened(topic.status);
  }, [topic, opened]);
  const changed = opened !== null && topic && opened !== topic.status ? { from: opened, to: topic.status } : null;

  const [qi, setQi] = useState(0);
  const [results, setResults] = useState<AnswerResult[]>([]);
  const [checking, setChecking] = useState(false);
  const checkDone = checking && qi >= questions.length;

  const sections: { id: string; he: string; en: string; icon: IconName; show: boolean }[] = [
    { id: "visual", he: "המחשה", en: "Illustration", icon: "spark", show: true },
    { id: "ideas", he: "מה צריך לדעת", en: "What to know", icon: "book", show: block.concepts.length > 0 },
    { id: "formulas", he: "נוסחאות", en: "Formulas", icon: "formula", show: block.formulas.length > 0 },
    { id: "examples", he: "דוגמה וטעויות", en: "Example & traps", icon: "pencil", show: block.examples.length + block.mistakes.length > 0 },
    { id: "check", he: "בדוק את עצמך", en: "Check yourself", icon: "target", show: questions.length > 0 },
  ];

  return (
    <div dir={pack.course.direction} lang={pack.course.language} className="desk min-h-dvh">
      {/* top: course + index tabs for every topic */}
      <header className="sticky top-0 z-20 border-b-[1.5px] border-ink bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-2">
          <Link href={`/learn/${id}`} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
            <Icon name="map" size={18} /> <span className="hidden sm:inline">{L("מפת החומר", "Material map")}</span>
          </Link>
          <p className="m-0 me-auto truncate text-xs font-bold text-muted">{pack.course.title}</p>
          {view && (
            <span className="shrink-0 text-xs font-bold text-muted">
              {view.daysLeft >= 0 ? L(`${view.daysLeft} ימים למבחן`, `${view.daysLeft} days to the exam`) : ""}
            </span>
          )}
        </div>
        <nav aria-label={L("נושאי הקורס", "Course topics")} className="mx-auto max-w-6xl overflow-x-auto px-4">
          <ol className="m-0 flex list-none items-end gap-1 p-0 pt-2">
            {blocks.map((b, i) => {
              const st = view?.topics.find((t) => t.blockId === b.id)?.status ?? "unexplored";
              const cur = b.id === blockId;
              return (
                <li key={b.id} className="shrink-0">
                  <Link
                    href={`/study/${id}/${b.id}`}
                    aria-current={cur ? "page" : undefined}
                    title={`${b.title} · ${STATUS[st].he}`}
                    className={`tab ${cur ? "translate-y-[1.5px] pb-2 text-[0.8rem]" : "opacity-80 hover:opacity-100"} ${st === "unexplored" || st === "insufficient" ? "pencil" : ""}`}
                    style={{ ["--tab" as string]: cur ? "var(--color-paper)" : INSTRUMENT[st].tab }}
                  >
                    <span className="font-mono">{i + 1}</span>
                    {cur && <span className="max-w-[14rem] truncate">{b.title}</span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_250px]">
        <article className="sheet sheet-in min-w-0 overflow-hidden" aria-labelledby="topic-h">
          {/* title block */}
          <div className="border-b-[1.5px] border-ink px-5 pb-5 pt-5 sm:px-8">
            <p className="m-0 flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
              <span>
                {L("נושא", "Topic")} {idx + 1} {L("מתוך", "of")} {blocks.length}
              </span>
              {block.starLevel > 0 && (
                <span className="nb-pill text-[10px]" title={L("משקל במבחן", "Exam weight")}>
                  {"★".repeat(block.starLevel)} {block.starLevel === 2 ? L("נושא כבד במבחן", "heavy exam topic") : L("חוזר במבחנים", "recurring")}
                </span>
              )}
              {block.examMapping && <span className="nb-pill text-[10px]">{block.examMapping}</span>}
            </p>
            <h1 id="topic-h" className="m-0 mt-2 text-3xl font-black leading-[1.1] text-ink sm:text-4xl">
              <span className={INSTRUMENT[status].mark}>{block.title}</span>
            </h1>
            {block.enTitle && (
              <p className="m-0 mt-1 text-sm text-muted">
                <Ltr>{block.enTitle}</Ltr>
              </p>
            )}
            <p className="margin-note m-0 mt-3 max-w-2xl -rotate-[0.6deg]">{block.framing}</p>

            {/* where you stand — straight from the event log */}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border-[1.5px] border-ink bg-canvas px-3 py-2 text-sm">
              <span className="inline-flex items-center gap-2 font-bold text-ink">
                <span aria-hidden className={`h-3.5 w-3.5 rounded-sm border border-ink ${status === "unexplored" || status === "insufficient" ? "border-dashed" : ""}`} style={{ background: INSTRUMENT[status].fill }} />
                {STATUS[status].he}
              </span>
              {topic && topic.mastery !== null && status !== "insufficient" ? (
                <span className="text-muted">
                  {L("שליטה משוערת", "Estimated mastery")} <bdi dir="ltr" className="font-mono font-bold text-ink">{pct(topic.mastery)}</bdi>{" "}
                  <bdi dir="ltr" className="font-mono text-xs">
                    ({pct(topic.low)}–{pct(topic.high)})
                  </bdi>{" "}
                  · {CONFIDENCE[topic.confidence].he} · {topic.attempts} {L("תשובות", "answers")}
                </span>
              ) : (
                <span className="text-muted">
                  {topic && topic.attempts > 0
                    ? L(`${topic.attempts} תשובות — עוד מעט מדי כדי להעריך שליטה.`, `${topic.attempts} answers — too few to estimate mastery.`)
                    : L("עוד לא ענית על שאלות בנושא הזה — אין עדיין הערכה.", "No answers on this topic yet — no estimate.")}
                </span>
              )}
              {changed && (
                <span role="status" className="sheet-in inline-flex items-center gap-1 rounded-md bg-ink px-2 py-0.5 text-xs font-bold text-canvas">
                  {L("עודכן:", "Updated:")} {STATUS[changed.from].he} <Icon name="arrow" size={12} /> {STATUS[changed.to].he}
                </span>
              )}
            </div>
          </div>

          {/* illustration */}
          <section id="visual" className="scroll-mt-32 px-5 py-6 sm:px-8" aria-labelledby="visual-h">
            <SectionTitle id="visual-h" icon="spark" title={VISUAL_TITLE[block.visual?.kind ?? "concept-web"]} />
            {block.visual?.note && <p className="m-0 mb-3 text-xs text-muted">{block.visual.note}</p>}
            <TopicVisual pack={pack} block={block} topics={view?.topics ?? null} />
          </section>

          {block.concepts.length > 0 && (
            <section id="ideas" className="scroll-mt-32 border-t border-lines px-5 py-6 sm:px-8" aria-labelledby="ideas-h">
              <SectionTitle id="ideas-h" icon="book" title={L("מה צריך לדעת", "What to know")} />
              <dl className="m-0 grid gap-4">
                {block.concepts.map((c) => (
                  <div key={c.term}>
                    <dt className="text-base font-black text-ink">
                      <span className="hl">{c.term}</span>
                      {c.enTerm && (
                        <span className="ms-2 text-xs font-bold text-muted">
                          <Ltr>{c.enTerm}</Ltr>
                        </span>
                      )}
                    </dt>
                    <dd className="m-0 mt-1 max-w-[68ch] text-[0.95rem] leading-relaxed text-ink">
                      {c.explanation}
                      {c.sourceRef && <span className="ms-2 whitespace-nowrap text-[11px] text-muted">[{c.sourceRef}]</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {block.formulas.length > 0 && (
            <section id="formulas" className="scroll-mt-32 border-t border-lines px-5 py-6 sm:px-8" aria-labelledby="formulas-h">
              <SectionTitle id="formulas-h" icon="formula" title={L("נוסחאות", "Formulas")} />
              <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
                {block.formulas.map((f) => (
                  <li key={f.latexOrText} className="overflow-hidden rounded-lg border-[1.5px] border-ink">
                    <div className="overflow-x-auto bg-formula-bg px-4 py-3 text-formula-ink">
                      <Ltr className="font-mono text-[0.95rem] font-bold whitespace-nowrap">{f.latexOrText}</Ltr>
                    </div>
                    <div className="bg-paper px-4 py-2.5">
                      <p className="m-0 text-sm text-ink">{f.intuition}</p>
                      {f.termKey.length > 0 && (
                        <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0 text-xs text-muted">
                          {f.termKey.map((k) => (
                            <li key={k.symbol}>
                              <Ltr className="font-mono font-bold text-ink">{k.symbol}</Ltr> {k.meaning}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {block.examples.length + block.mistakes.length + block.tips.length > 0 && (
            <section id="examples" className="scroll-mt-32 border-t border-lines px-5 py-6 sm:px-8" aria-labelledby="ex-h">
              <SectionTitle id="ex-h" icon="pencil" title={L("דוגמה, טעויות וטיפ", "Example, traps & a tip")} />
              <div className="grid gap-4 md:grid-cols-[1fr_auto]">
                <div className="min-w-0">
                  {block.examples.map((e, i) => (
                    <div key={i} className="ruled mb-3 rounded-lg border border-lines ps-6 pe-4 py-2 text-[0.95rem] leading-[1.62rem] text-ink sm:ps-14">
                      {e.text}
                    </div>
                  ))}
                  {block.mistakes.length > 0 && (
                    <ul className="m-0 grid list-none gap-1.5 p-0">
                      {block.mistakes.map((m) => (
                        <li key={m} className="flex gap-2 text-sm text-ink">
                          <Icon name="cross" size={16} className="mt-0.5 text-mistake" strokeWidth={2.4} />
                          <span className="pen-underline">{m}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {block.tips[0] && (
                  <aside className="sticky-note h-fit max-w-[16rem] p-3.5 text-sm leading-snug md:mt-2">
                    <span className="block text-[11px] font-black text-[#5a574b]">{L("טיפ", "Tip")}</span>
                    {block.tips[0]}
                  </aside>
                )}
              </div>
            </section>
          )}

          {questions.length > 0 && (
            <section id="check" className="scroll-mt-32 border-t-[1.5px] border-ink bg-canvas/60 px-5 py-6 sm:px-8" aria-labelledby="check-h">
              <SectionTitle id="check-h" icon="target" title={L("בדוק את עצמך", "Check yourself")} />
              {!checking ? (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => setChecking(true)} className="nb-btn nb-btn-primary px-5 py-2.5 text-sm">
                    {L(`${questions.length} שאלות על הנושא`, `${questions.length} questions on this topic`)} <Icon name="arrow" size={16} />
                  </button>
                  <span className="text-xs text-muted">{L("כל תשובה מעדכנת את המפה שלך.", "Every answer updates your map.")}</span>
                </div>
              ) : !checkDone ? (
                <QuestionCard
                  key={questions[qi].id}
                  pack={pack}
                  q={questions[qi]}
                  index={qi}
                  total={questions.length}
                  onAnswered={(r) => setResults((rs) => [...rs, r])}
                  onNext={() => setQi((n) => n + 1)}
                  showStudyLink={false}
                  nextLabel={qi + 1 >= questions.length ? L("סיום", "Finish") : undefined}
                />
              ) : (
                <CheckResult
                  isHe={isHe}
                  right={results.filter((r) => r.correct).length}
                  total={results.length}
                  drillHref={`/quiz/${id}?block=${blockId}`}
                  next={view?.actions[0] ? { href: view.actions[0].href, title: L(view.actions[0].title.he, view.actions[0].title.en) } : null}
                  nextTopic={next ? { href: `/study/${id}/${next.id}`, title: next.title } : null}
                  onAgain={() => {
                    setQi(0);
                    setResults([]);
                  }}
                />
              )}
            </section>
          )}

          {/* sheet footer: previous / next topic */}
          <nav className="flex items-center justify-between gap-3 border-t-[1.5px] border-ink px-5 py-3 text-sm sm:px-8" aria-label={L("מעבר בין נושאים", "Topic navigation")}>
            {prev ? (
              <Link href={`/study/${id}/${prev.id}`} className="inline-flex min-w-0 items-center gap-1.5 font-bold text-muted hover:text-ink">
                <Icon name="arrow" size={15} className="ltr:scale-x-100 rtl:-scale-x-100" /> <span className="truncate">{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`/study/${id}/${next.id}`} className="inline-flex min-w-0 items-center gap-1.5 font-bold text-ink hover:text-navy">
                <span className="truncate">{next.title}</span> <Icon name="arrow" size={15} />
              </Link>
            )}
          </nav>
        </article>

        {/* side: contents + what this topic leans on */}
        <aside className="hidden lg:block">
          <div className="sticky top-32 grid gap-4">
            <div>
              <UniverseMini pack={pack} source="real" focusBlockId={blockId} labels="all" caption={false} className="aspect-square" />
              <p className="m-0 mt-1.5 text-[11px] text-muted">{L("איפה הנושא הזה בעולם של הקורס. לחיצה על לשונית — מעבר לנושא.", "Where this topic sits in the course world. Tap a tab to jump.")}</p>
            </div>
            <nav aria-label={L("בעמוד הזה", "On this page")} className="nb-card-sm p-3">
              <p className="m-0 mb-2 text-[11px] font-black text-muted">{L("בעמוד הזה", "On this page")}</p>
              <ul className="m-0 grid list-none gap-1 p-0">
                {sections
                  .filter((s) => s.show)
                  .map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm font-bold text-ink hover:bg-canvas">
                        <Icon name={s.icon} size={15} className="text-muted" /> {L(s.he, s.en)}
                      </a>
                    </li>
                  ))}
              </ul>
            </nav>
            {block.prerequisites.length > 0 && (
              <div className="nb-card-sm p-3">
                <p className="m-0 mb-2 text-[11px] font-black text-muted">{L("הנושא נשען על", "Builds on")}</p>
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {block.prerequisites.map((p) => {
                    const b = pack.blocks.find((x) => x.id === p.blockId);
                    const st = view?.topics.find((t) => t.blockId === p.blockId)?.status ?? "unexplored";
                    if (!b) return null;
                    return (
                      <li key={p.blockId}>
                        <Link href={`/study/${id}/${b.id}`} className="flex items-center gap-2 text-sm text-ink hover:text-navy">
                          <span aria-hidden className="h-3 w-3 flex-none rounded-sm border border-ink" style={{ background: INSTRUMENT[st].fill }} />
                          <span className="min-w-0 flex-1 truncate">{b.title}</span>
                          <span className="text-[10px] text-muted">{STATUS[st].he}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <p className="m-0 mt-2 text-[10px] text-muted">{L("[מוסק] לפי סדר הקורס, לא נאמר במפורש בחומר.", "[inferred] from course order, not stated in the material.")}</p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function SectionTitle({ id, icon, title }: { id: string; icon: IconName; title: string }) {
  return (
    <h2 id={id} className="m-0 mb-4 flex items-center gap-2 text-xl font-black text-ink">
      <span className="grid h-8 w-8 place-items-center rounded-md border-[1.5px] border-ink bg-paper">
        <Icon name={icon} size={17} />
      </span>
      {title}
    </h2>
  );
}

function CheckResult({
  isHe,
  right,
  total,
  drillHref,
  next,
  nextTopic,
  onAgain,
}: {
  isHe: boolean;
  right: number;
  total: number;
  drillHref: string;
  next: { href: string; title: string } | null;
  nextTopic: { href: string; title: string } | null;
  onAgain: () => void;
}) {
  const L = (he: string, en: string) => (isHe ? he : en);
  const good = total > 0 && right / total >= 0.75;
  return (
    <div className="sheet sheet-in p-5" role="status">
      <p className="m-0 font-display text-2xl font-black text-ink">
        <bdi dir="ltr">
          {right}/{total}
        </bdi>{" "}
        <span className={good ? "hl-lime" : "pen-underline"}>{good ? L("הנושא יושב טוב", "This topic is sitting well") : L("הנושא עוד לא סגור", "Not closed yet")}</span>
      </p>
      <p className="m-0 mt-1 text-sm text-muted">{L("התשובות נשמרו ומפת החומר כבר התעדכנה.", "Answers saved — your material map is already updated.")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {good && nextTopic ? (
          <Link href={nextTopic.href} className="nb-btn nb-btn-primary px-4 py-2 text-sm">
            {L("לנושא הבא:", "Next topic:")} {nextTopic.title} <Icon name="arrow" size={15} />
          </Link>
        ) : (
          <Link href={drillHref} className="nb-btn nb-btn-primary px-4 py-2 text-sm">
            <Icon name="pencil" size={15} /> {L("עוד תרגול על הנושא", "More practice on this topic")}
          </Link>
        )}
        <a href="#visual" className="nb-btn px-4 py-2 text-sm">
          <Icon name="spark" size={15} /> {L("להמחשה", "Back to the illustration")}
        </a>
        <button type="button" onClick={onAgain} className="nb-btn px-4 py-2 text-sm">
          <Icon name="redo" size={15} /> {L("שוב", "Again")}
        </button>
      </div>
      {next && (
        <p className="m-0 mt-4 text-sm text-ink">
          <span className="font-bold">{L("המערכת ממליצה עכשיו: ", "Recommended now: ")}</span>
          <Link href={next.href} className="font-bold text-navy underline underline-offset-2">
            {next.title}
          </Link>
        </p>
      )}
    </div>
  );
}
