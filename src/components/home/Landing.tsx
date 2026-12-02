import Link from "next/link";
import type { CoursePack } from "@/lib/coursepack/schema";
import { buildCards } from "@/lib/flashcards/buildCards";
import { buildPlan } from "@/lib/plan/buildPlan";
import { daysUntil } from "@/lib/date";
import { Reveal } from "@/components/ui/Reveal";
import { LandingDemo, type DemoData } from "@/components/home/LandingDemo";
import { HeroUniverse } from "@/components/home/HeroUniverse";

/**
 * Landing — what a first-time visitor sees.
 *
 * Deliberately separate from the dashboard: a visitor with no packs of
 * their own used to land on an empty shelf, which answers none of the
 * three questions they actually have (what is this / what do I get /
 * can I see it). One promise, one live demo, one CTA.
 */

/** The course the landing features first (hero universe + live demo). */
const FEATURED_DEMO = "bond-pricing";

/** Prefer an RTL pack with formulas — the demo has to show the hard case. */
function pickDemoPack(packs: CoursePack[]): CoursePack | undefined {
  const featured = packs.find((p) => p.course.id === FEATURED_DEMO);
  if (featured) return featured;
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

/** The universe needs a quiz (diagnostic) and ideally a prerequisite graph. */
function pickLearnPack(packs: CoursePack[]): CoursePack | undefined {
  const featured = packs.find((p) => p.course.id === FEATURED_DEMO);
  if (featured) return featured;
  const s = (p: CoursePack) =>
    (p.course.direction === "rtl" ? 100 : 0) +
    (p.quiz.length > 0 ? 60 : 0) +
    (p.blocks.some((b) => b.prerequisites.length > 0) ? 40 : 0) +
    Math.min(p.blocks.length, 20);
  return packs.slice().sort((a, b) => s(b) - s(a)).at(0);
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

/** Learner-OS entry points, shown in the hero for the demo course. */
const ENTRIES = [
  { path: "learn", icon: "🧭", title: "מרכז הלמידה", body: "מה לעשות עכשיו, ולמה" },
  { path: "universe", icon: "🌌", title: "עולם הידע", body: "הקורס כעולם תלת־ממדי" },
  { path: "arena", icon: "⏱️", title: "חדר המבחנים", body: "סימולציה בתנאי אמת" },
  { path: "plan", icon: "📅", title: "ערכת המבחן", body: "נוסחאות, מצגת, תכנית" },
];

const LOOP = [
  {
    tag: "מאבחנת",
    pill: "nb-pill-blue",
    title: "אבחון פתיחה קצר",
    body: "כמה שאלות מעורבות מכל הקורס. כל תשובה נרשמת, וכל נושא מקבל הערכת שליטה עם טווח — כשיש מעט נתונים, הטווח רחב ואנחנו אומרים את זה.",
  },
  {
    tag: "ממפה",
    pill: "",
    title: "מפת ידע עם תלויות",
    body: "רואים מה חזק, מה חלש, מה עוד לא נבדק ומה מתחיל להישכח. נושא שנשען על נושא חלש מסומן — כדי לתקן את הבסיס לפני הקומה.",
  },
  {
    tag: "מכוונת",
    pill: "nb-pill-lime",
    title: "הצעד הבא, עם סיבה",
    body: "מנוע הדירוג משקלל פער, משקל במבחן, שכחה וכמה נושאים זה פותח — ובוחר את הצעד הבא. מדד המוכנות מופיע רק כשיש לו על מה להישען.",
  },
];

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
  const learnPack = pickLearnPack(demoPacks);

  return (
    <Reveal>
      <main className="pb-0">
        {/* ── Hero: the system that knows you ─────────────────────────── */}
        <section className="relative overflow-hidden border-b-2 border-ink bg-[#17160f] text-[#f1eee4]">
          <div aria-hidden className="hero-glow pointer-events-none absolute inset-0" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
            <div className="min-w-0 animate-fade-in-up">
              <span className="inline-flex items-center gap-2 rounded-full border-2 border-lime/70 bg-lime/10 px-3 py-1 text-xs font-black text-lime">
                <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime" />
                חדש · מערכת למידה אישית
              </span>

              <h1 className="m-0 mt-5 text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.6rem]">
                לא עוד סיכום.
                <br />
                <span className="hero-ink">מערכת שיודעת</span>
                <br />
                מה אתה כבר יודע.
              </h1>

              <p className="m-0 mt-5 max-w-lg text-base leading-relaxed text-[#f1eee4]/80 sm:text-lg">
                מעלים את חומרי הקורס. סטאדיפאק בונה ממנו מפת ידע, מאבחן איפה
                אתה עומד בכל נושא — עם טווח אי־ודאות, לא ניחוש — ומחליט מה
                הצעד הבא שלך עד יום המבחן. <strong className="text-[#f1eee4]">רק מהחומר שלך</strong>,
                עם מקור לכל שורה.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="/ingest" className="nb-btn nb-btn-lime nb-btn-xl">
                  בנה ערכה מהחומר שלי ←
                </Link>
                {learnPack && (
                  <Link
                    href={`/learn/${learnPack.course.id}`}
                    className="nb-btn nb-btn-xl border-[#f1eee4]/40 bg-transparent text-[#f1eee4] shadow-none hover:bg-[#f1eee4]/10"
                  >
                    🧭 נסה את מרכז הלמידה
                  </Link>
                )}
              </div>

              {learnPack && (
                <ul className="m-0 mt-8 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
                  {ENTRIES.map((e) => (
                    <li key={e.path}>
                      <Link
                        href={`/${e.path}/${learnPack.course.id}`}
                        className="group flex h-full flex-col gap-0.5 rounded-xl border-2 border-[#f1eee4]/15 bg-[#f1eee4]/[0.04] px-3 py-2.5 transition hover:-translate-y-0.5 hover:border-lime/70 hover:bg-[#f1eee4]/[0.08]"
                      >
                        <span aria-hidden className="text-lg leading-none">{e.icon}</span>
                        <span className="text-sm font-black">{e.title}</span>
                        <span className="text-[11px] leading-snug text-[#f1eee4]/60">{e.body}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {learnPack ? (
              <div className="min-w-0 animate-fade-in-up [animation-delay:150ms]">
                <HeroUniverse pack={learnPack} />
              </div>
            ) : null}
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

        {/* ── How the system knows you ──────────────────────────────── */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <p className="reveal m-0 text-xs font-black uppercase tracking-wider text-orange">איך זה עובד מאחורי הקלעים</p>
          <h2 className="reveal m-0 mt-1 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            כל תשובה מעדכנת את התמונה. כל תמונה משנה את התכנית.
          </h2>
          <ol className="m-0 mt-8 grid list-none gap-5 p-0 md:grid-cols-3">
            {LOOP.map((s, i) => (
              <li
                key={s.title}
                className="reveal nb-card relative overflow-hidden p-6"
                style={{ transitionDelay: `${i * 90}ms` }}
              >
                <span aria-hidden className="absolute -end-2 -top-5 text-[5.5rem] font-black leading-none text-lines/70">
                  {i + 1}
                </span>
                <span className={`relative nb-pill ${s.pill} text-[11px]`}>{s.tag}</span>
                <h3 className="relative m-0 mt-3 text-lg font-black text-ink">{s.title}</h3>
                <p className="relative m-0 mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="reveal m-0 mt-6 rounded-xl border-2 border-dashed border-lines p-4 text-sm leading-relaxed text-muted">
            <strong className="text-ink">מה לא נעשה:</strong> לא נציג שאלה שנוצרה ב-AI כשאלת מבחן אמיתית,
            לא נמציא נוסחה שאין בחומר, ולא נציג ציון מוכנות לפני שיש מספיק תשובות כדי שיהיה לו משמעות.
          </p>
        </section>

        {/* ── The exam kit (the original product) ───────────────────── */}
        <section className="border-y-2 border-ink nb-paper-grid">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
            <div className="min-w-0">
              <span className="reveal nb-sticker">
                <span aria-hidden>✦</span> בנוי לעברית — נוסחאות שלא נשברות
              </span>
              <h2 className="reveal m-0 mt-4 text-3xl font-black leading-tight tracking-tight text-ink sm:text-4xl">
                ובבסיס — <span className="text-navy">ערכת מבחן שלמה</span>.
              </h2>
              <p className="reveal m-0 mt-4 max-w-lg text-base leading-relaxed text-ink">
                דף נוסחאות להדפסה, מצגת לימוד, תכנית יומית עד המבחן וכרטיסיות.
                ארבעתם נבנים מאותו מודל אחד — ולכן לא סותרים זה את זה.
              </p>
              <p className="reveal m-0 mt-4 text-xs font-bold text-muted">
                PDF · PPTX · DOCX · טקסט מודבק · עד 8 קבצים · הדוגמאות פתוחות בלי הרשמה
              </p>
            </div>
            <div id="demo" className="reveal min-w-0 scroll-mt-20">
              {demo ? <LandingDemo demo={demo} /> : null}
            </div>
          </div>
        </section>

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
              {[...demoPacks].sort((a, b) => Number(b.course.id === FEATURED_DEMO) - Number(a.course.id === FEATURED_DEMO)).map((p, i) => {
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
                      <Link
                        href={`/universe/${p.course.id}`}
                        className="nb-btn py-1.5 text-xs"
                      >
                        🌌 עולם הידע
                      </Link>
                      <Link
                        href={`/arena/${p.course.id}`}
                        className="nb-btn py-1.5 text-xs"
                      >
                        ⏱️ חדר מבחנים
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
              העלה את החומר פעם אחת, וקבל מערכת שיודעת כמה ימים נשארו לך, מה
              אתה כבר יודע — ומה הצעד הבא.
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
          סטאדיפאק · עברית ו-RTL כברירת מחדל · הנתונים בתצוגה בראש העמוד סינתטיים, לא של סטודנט אמיתי
        </footer>
      </main>
    </Reveal>
  );
}
