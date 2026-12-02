import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { buildCards } from "@/lib/flashcards/buildCards";
import { buildPlan } from "@/lib/plan/buildPlan";
import { daysUntil } from "@/lib/date";
import { Reveal } from "@/components/ui/Reveal";
import { LandingDemo, type DemoData } from "@/components/home/LandingDemo";

/**
 * Landing — what a first-time visitor sees.
 *
 * Deliberately separate from the dashboard: a visitor with no packs of
 * their own used to land on an empty shelf, which answers none of the
 * three questions they actually have (what is this / what do I get /
 * can I see it). One promise, one live demo, one CTA.
 */

/** Prefer an RTL pack with formulas — the demo has to show the hard case. */
function pickDemoPack(packs: CoursePack[]): CoursePack | undefined {
  return packs
    .slice()
    .sort((a, b) => score(b) - score(a))
    .at(0);

  function score(p: CoursePack) {
    const formulas = p.blocks.reduce((n, b) => n + b.formulas.length, 0);
    return (
      (p.course.direction === "rtl" ? 100 : 0) +
      (formulas > 0 ? 50 : 0) +
      p.blocks.length
    );
  }
}

function toDemoData(pack: CoursePack): DemoData {
  const blocks = pack.blocks.slice().sort((a, b) => a.order - b.order);
  const starred = blocks.find((b) => b.starLevel > 0) ?? blocks[0];

  const formulaBlock = blocks.find((b) => b.formulas.length > 0);
  const f = formulaBlock?.formulas[0];

  const cards = buildCards(pack);
  const card = cards.find((c) => c.kind === "concept") ?? cards[0];

  const plan = buildPlan(pack, Math.min(14, Math.max(3, daysUntil(pack.course.examDate))));
  const day = plan[0];

  return {
    packId: pack.course.id,
    courseTitle: pack.course.title,
    formula: f
      ? { text: f.latexOrText, intuition: f.intuition, termKey: f.termKey }
      : null,
    card: card
      ? {
          front: card.front,
          back: card.back,
          ltrBack: Boolean(card.ltrBack),
          blockTitle: card.blockTitle,
        }
      : null,
    day: day
      ? {
          day: day.day,
          phase: day.phase,
          goal: day.goal,
          learn: day.learn.map((t) => t.task),
          practice: day.practice.map((t) => t.task),
          slideRefs: day.slideRefs,
        }
      : null,
    slide: starred
      ? {
          title: starred.title,
          framing: starred.framing,
          concepts: starred.concepts.map((c) => ({
            term: c.term,
            explanation: c.explanation,
          })),
        }
      : null,
  };
}

const TICKER = [
  "דף נוסחאות להדפסה",
  "מצגת לימוד",
  "תכנית יומית עד המבחן",
  "כרטיסיות עם חזרה מרווחת",
  "בוחן אינטראקטיבי",
  "תרגול עם משוב",
  "ייצוא ל־PowerPoint",
  "בדיקת מקורות",
];

const STEPS = [
  {
    n: "1",
    title: "מעלים את החומר",
    body: "מצגות הרצאה, תרגילים, מבחנים ישנים, דף נוסחאות של המרצה. PDF, PPTX, DOCX או טקסט מודבק.",
  },
  {
    n: "2",
    title: "בוחרים תאריך מבחן",
    body: "זה מה שהופך ערימת קבצים לתכנית: כמה ימים נשארו, ומה בדיוק לעשות בכל אחד מהם.",
  },
  {
    n: "3",
    title: "מקבלים ערכה שלמה",
    body: "ארבעה ארטיפקטים שנבנים מאותו מודל — תקן טעות במקום אחד והיא מתוקנת בכולם.",
  },
];

const PILLARS = [
  {
    icon: "Σ",
    title: "דף נוסחאות שנדפס נכון",
    body: "שתי עמודות, A4, מפתח סימנים בכל קופסה, ונוסחאות מבלבלות זו לצד זו. הדבר היחיד שתיקח איתך למבחן.",
  },
  {
    icon: "📅",
    title: "תכנית שמצביעה על שקופית",
    body: "כל יום מפנה לשקופיות ספציפיות ולתרגיל ספציפי. הימים האחרונים שמורים לסימולציות, בלי חומר חדש.",
  },
  {
    icon: "🃏",
    title: "כרטיסיות שזוכרות מה שכחת",
    body: "חזרה מרווחת אמיתית: מה שטעית בו חוזר מחר, מה שידעת חוזר בעוד שבוע.",
  },
  {
    icon: "🎯",
    title: "משוב שמאבחן, לא פותר",
    body: "התרגול מסמן איפה נשברת ולמה, מפנה חזרה לשקופית ולסעיף בדף הנוסחאות, ונותן ציון בשלושה צירים.",
  },
];

export function Landing({ demoPacks }: { demoPacks: CoursePack[] }) {
  const demoPack = pickDemoPack(demoPacks);
  const demo = demoPack ? toDemoData(demoPack) : null;

  return (
    <Reveal>
      <main className="pb-0">
        {/* ── Hero ───────────────────────────────────────────────────── */}
        <section className="nb-paper-grid border-b-2 border-ink">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
            <div className="animate-fade-in-up">
              <span className="nb-sticker">
                <span aria-hidden>✦</span> בנוי לעברית — נוסחאות שלא נשברות
              </span>

              <h1 className="m-0 mt-5 text-4xl font-black leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-6xl">
                החומר של הקורס נכנס.
                <br />
                <span className="text-navy">ערכת מבחן שלמה</span> יוצאת.
              </h1>

              <p className="m-0 mt-5 max-w-lg text-base leading-relaxed text-ink sm:text-lg">
                מעלים את המצגות, התרגילים והמבחנים הישנים — ומקבלים דף נוסחאות
                להדפסה, מצגת לימוד, תכנית יומית עד יום המבחן וכרטיסיות. הכל
                נבנה <strong>מהחומר שלך בלבד</strong>, עם הפניה למקור בכל שורה.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  href="/ingest"
                  className="nb-btn nb-btn-primary nb-btn-xl"
                >
                  בנה ערכה מהחומר שלי ←
                </Link>
                <a href="#demo" className="nb-btn nb-btn-xl">
                  או תסתכל על דוגמה חיה ↓
                </a>
              </div>

              <p className="m-0 mt-4 text-xs font-bold text-muted">
                PDF · PPTX · DOCX · טקסט מודבק · עד 8 קבצים · הדוגמאות פתוחות
                בלי הרשמה
              </p>
            </div>

            {/* Live demo — the whole point of the page. */}
            <div id="demo" className="scroll-mt-20 animate-fade-in-up [animation-delay:120ms]">
              {demo ? (
                <div className="animate-float">
                  <LandingDemo demo={demo} />
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {/* ── Ticker ─────────────────────────────────────────────────── */}
        <div className="nb-ticker" aria-hidden>
          <div className="nb-ticker-track">
            {[0, 1].map((copy) => (
              <ul key={copy} className="m-0 flex list-none gap-8 p-0 py-2.5 pe-8">
                {TICKER.map((t) => (
                  <li key={t} className="flex items-center gap-2 text-sm font-black whitespace-nowrap">
                    <span className="text-lime">◆</span>
                    {t}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        {/* ── How it works ───────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <h2 className="reveal m-0 text-center text-2xl font-black tracking-tight text-ink sm:text-3xl">
            שלושה צעדים, פעם אחת בקורס
          </h2>
          <ul className="m-0 mt-8 grid list-none gap-5 p-0 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li
                key={s.n}
                className="reveal nb-card p-6"
                style={{ transitionDelay: `${i * 90}ms` }}
              >
                <span className="nb-numeral text-5xl text-orange">{s.n}</span>
                <h3 className="m-0 mt-3 text-lg font-black text-ink">{s.title}</h3>
                <p className="m-0 mt-2 text-sm leading-relaxed text-muted">
                  {s.body}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Pillars ────────────────────────────────────────────────── */}
        <section className="border-y-2 border-ink bg-canvas">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="reveal m-0 text-2xl font-black tracking-tight text-ink sm:text-3xl">
              לא עוד סיכום שנוצר ב-AI
            </h2>
            <p className="reveal m-0 mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              ארבעת החלקים נבנים מאותו מודל אחד, ולכן הם לא יכולים לסתור אחד את
              השני. זו המערכת, לא הסיכום.
            </p>

            <ul className="m-0 mt-8 grid list-none gap-5 p-0 sm:grid-cols-2">
              {PILLARS.map((p, i) => (
                <li
                  key={p.title}
                  className="reveal nb-card nb-hover p-6"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  <span className="grid h-12 w-12 place-items-center rounded-xl border-2 border-ink bg-paper text-xl font-black text-navy">
                    {p.icon}
                  </span>
                  <h3 className="m-0 mt-3.5 text-lg font-black text-ink">
                    {p.title}
                  </h3>
                  <p className="m-0 mt-2 text-sm leading-relaxed text-muted">
                    {p.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Try a real pack ────────────────────────────────────────── */}
        {demoPacks.length > 0 && (
          <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
            <h2 className="reveal m-0 text-2xl font-black tracking-tight text-ink sm:text-3xl">
              רוצה לגעת? כנס לערכה אמיתית
            </h2>
            <p className="reveal m-0 mt-2 text-sm text-muted">
              ערכות שנבנו מחומרי קורס אמיתיים. פתוחות לכולם, בלי הרשמה.
            </p>

            <ul className="m-0 mt-7 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {demoPacks.map((p, i) => {
                const cards = buildCards(p).length;
                const isHe = p.course.direction === "rtl";
                return (
                  <li
                    key={p.course.id}
                    dir={p.course.direction}
                    lang={p.course.language}
                    className="reveal nb-card nb-hover flex flex-col p-5"
                    style={{ transitionDelay: `${i * 70}ms` }}
                  >
                    <h3 className="m-0 text-base font-black leading-tight text-ink">
                      {p.course.title}
                    </h3>
                    <p className="m-0 mt-0.5 text-xs text-muted">
                      {p.course.subject}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <span className="nb-pill text-[11px]">
                        📚 {p.blocks.length} {isHe ? "נושאים" : "topics"}
                      </span>
                      <span className="nb-pill text-[11px]">
                        🃏 {cards} {isHe ? "כרטיסיות" : "cards"}
                      </span>
                    </div>
                    <div className="mt-4 grid flex-1 content-end grid-cols-2 gap-2">
                      <Link
                        href={`/cheatsheet/${p.course.id}`}
                        className="nb-btn py-1.5 text-xs"
                      >
                        📄 נוסחאות
                      </Link>
                      <Link
                        href={`/deck/${p.course.id}`}
                        className="nb-btn py-1.5 text-xs"
                      >
                        🎬 מצגת
                      </Link>
                      <Link
                        href={`/plan/${p.course.id}`}
                        className="nb-btn nb-btn-primary col-span-2 py-2 text-sm"
                      >
                        פתח את הערכה ←
                      </Link>
                      <Link
                        href={`/learn/${p.course.id}`}
                        className="nb-btn nb-btn-lime col-span-2 py-2 text-sm"
                      >
                        🧭 מרכז הלמידה האישי
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* ── Closing CTA ────────────────────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <div className="reveal nb-hero-dark p-8 text-center sm:p-12">
            <h2 className="m-0 text-3xl font-black leading-tight sm:text-4xl">
              תאריך המבחן לא יזוז.
            </h2>
            <p className="m-0 mx-auto mt-3 max-w-md text-sm text-paper/75 sm:text-base">
              העלה את החומר פעם אחת, וקבל תכנית שיודעת בדיוק כמה ימים נשארו לך
              ומה לעשות בכל אחד מהם.
            </p>
            <Link
              href="/ingest"
              className="nb-btn nb-btn-lime nb-btn-xl mt-6"
            >
              בנה את הערכה הראשונה שלי ←
            </Link>
          </div>
        </section>

        <footer className="border-t-2 border-ink py-6 text-center text-xs font-bold text-muted">
          סטאדיפאק · עברית ו-RTL כברירת מחדל · נוסחאות מושלמות גם בהדפסה
        </footer>
      </main>
    </Reveal>
  );
}
