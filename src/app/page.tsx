import Link from "next/link";
import { listPacks, listMockPackIds } from "@/lib/coursepack/registry";
import { daysUntil } from "@/lib/date";
import { buildCards } from "@/lib/flashcards/buildCards";
import { PackProgress } from "@/components/home/PackProgress";
import { SiteHeader } from "@/components/home/SiteHeader";
import { Landing } from "@/components/home/Landing";

const FEATURES = [
  {
    icon: "🃏",
    title: "כרטיסיות חכמות",
    body: "חזרה מרווחת שזוכרת מה שכחת",
    href: (id: string) => `/flashcards/${id}`,
  },
  {
    icon: "Σ",
    title: "דף נוסחאות",
    body: "כל הנוסחאות בעמוד אחד",
    href: (id: string) => `/cheatsheet/${id}`,
  },
  {
    icon: "📅",
    title: "תכנית עד המבחן",
    body: "מה ללמוד כל יום, בלי לחשוב",
    href: (id: string) => `/plan/${id}`,
  },
  {
    icon: "🎯",
    title: "תרגול ומשוב",
    body: "שאלות עם הסברים מיידיים",
    href: (id: string) => `/practice/${id}`,
  },
];

export default async function Home() {
  const packs = await listPacks();

  // A visitor whose only "packs" are the baked-in demos has never used the
  // product — showing them a shelf of someone else's courses answers none
  // of their questions. They get the landing; the demo packs stay one click
  // away inside it. Anyone with a pack of their own gets the dashboard.
  const mockIds = new Set(listMockPackIds());
  const own = packs.filter((p) => !mockIds.has(p.course.id));
  if (own.length === 0) {
    return (
      <div className="min-h-dvh">
        <SiteHeader variant="landing" />
        <Landing demoPacks={packs} />
      </div>
    );
  }

  // Sort by soonest upcoming exam; the nearest one anchors the "today" card.
  const sorted = [...packs].sort((a, b) => {
    const da = daysUntil(a.course.examDate);
    const db = daysUntil(b.course.examDate);
    const na = da < 0 ? Infinity : da;
    const nb = db < 0 ? Infinity : db;
    return na - nb;
  });
  const focus = sorted[0];
  const focusDays = focus ? Math.max(0, daysUntil(focus.course.examDate)) : 0;
  const focusCards = focus ? buildCards(focus).length : 0;
  const focusPractice = focus
    ? focus.blocks.reduce((n, b) => n + (b.practiceItems?.length ?? 0), 0)
    : 0;
  const featureId = focus?.course.id ?? "";

  return (
    <div className="min-h-dvh">
      <SiteHeader countdown={focus ? { days: focusDays } : null} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* ── "What's left today" dark plate ────────────────────────────── */}
        {focus && (
          <section
            dir={focus.course.direction}
            className="nb-hero-dark animate-fade-in-up p-6 sm:p-8"
          >
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-md">
                <p className="m-0 text-xs font-bold uppercase tracking-wider text-lime">
                  המבחן הקרוב · {focus.course.title}
                </p>
                <h1 className="m-0 mt-2 text-3xl font-black leading-tight sm:text-4xl">
                  מה נשאר להיום?
                </h1>
                <p className="m-0 mt-2 text-sm text-[#f1eee4]/70">
                  {focusDays} ימים למבחן · {focus.blocks.length} נושאים
                </p>
              </div>

              <ul className="m-0 grid w-full gap-2.5 p-0 sm:max-w-xs">
                <TodoItem
                  href={`/flashcards/${focus.course.id}`}
                  label={`${focusCards} כרטיסיות לחזרה`}
                />
                <TodoItem
                  href={`/practice/${focus.course.id}`}
                  label={`תרגול: ${focusPractice} שאלות`}
                />
                <TodoItem
                  href={`/cheatsheet/${focus.course.id}`}
                  label="ריענון דף נוסחאות"
                />
                <TodoItem
                  href={`/learn/${focus.course.id}`}
                  label="מה הכי נכון ללמוד עכשיו? ←"
                />
              </ul>
            </div>
          </section>
        )}

        {/* ── Learning OS entry points for the focus course ─────────────── */}
        {focus && (
          <nav aria-label="כלי הלמידה" dir="rtl" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { href: `/learn/${focus.course.id}`, icon: "🧭", title: "מרכז הלמידה", body: "הצעד הבא, מפת ידע ומדד מוכנות", cls: "bg-lime [&_span]:!text-[#16150f]" },
              { href: `/universe/${focus.course.id}`, icon: "🌌", title: "עולם הידע", body: "הקורס שלך כעולם תלת־ממדי", cls: "" },
              { href: `/arena/${focus.course.id}`, icon: "⏱️", title: "חדר המבחנים", body: "סימולציה בזמן ובתנאי אמת", cls: "" },
            ].map((e, i) => (
              <Link
                key={e.href}
                href={e.href}
                className={`nb-card nb-hover animate-fade-in-up flex items-center gap-3 p-4 ${e.cls} ${i === 2 ? "col-span-2 sm:col-span-1" : ""}`}
                style={{ animationDelay: `${120 + i * 70}ms` }}
              >
                <span aria-hidden className="text-2xl leading-none">{e.icon}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-black text-ink">{e.title}</span>
                  <span className="block text-xs text-muted">{e.body}</span>
                </span>
              </Link>
            ))}
          </nav>
        )}

        {/* ── Course cards ───────────────────────────────────────────────── */}
        <section className="mt-8">
          <h2 className="m-0 text-xs font-black uppercase tracking-wider text-muted">
            {packs.length === 0 ? "בוא נתחיל" : "הקורסים שלי"}
          </h2>

          {packs.length === 0 ? (
            <div className="nb-card mt-3 p-8 text-center">
              <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full border-2 border-ink bg-lime text-3xl">
                📚
              </div>
              <p className="m-0 text-base font-black text-ink">
                עוד אין ערכות לימוד אצלך
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                העלה PDF / PPTX / DOCX או הדבק טקסט, ו-Claude תארגן את החומר לערכת
                לימוד מלאה.
              </p>
              <Link href="/ingest" className="nb-btn nb-btn-primary mt-4 px-4 py-2 text-sm">
                + העלה חומרי קורס
              </Link>
            </div>
          ) : (
            <ul className="m-0 mt-3 grid list-none gap-4 p-0 sm:grid-cols-2">
              {sorted.map((p, i) => {
                const days = Math.max(0, daysUntil(p.course.examDate));
                const isHe = p.course.direction === "rtl";
                const cardsN = buildCards(p).length;
                const urgent = daysUntil(p.course.examDate) >= 0 && days <= 14;
                return (
                  <li
                    key={p.course.id}
                    dir={p.course.direction}
                    lang={p.course.language}
                    className="nb-card nb-hover animate-fade-in-up p-5"
                    style={{ animationDelay: `${i * 90}ms` }}
                  >
                    {/* header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="m-0 text-lg font-black leading-tight text-ink">
                          {p.course.title}
                        </h3>
                        <p className="m-0 mt-0.5 text-xs text-muted">
                          {p.course.subject}
                        </p>
                      </div>
                    </div>

                    {/* countdown */}
                    <div className="mt-4 flex items-end justify-between">
                      <div>
                        <p className="m-0 text-xs font-bold text-muted">
                          {isHe ? "ימים למבחן" : "days to exam"}
                        </p>
                        <p className="m-0 mt-0.5 text-xs text-muted">
                          {p.course.examDate}
                        </p>
                      </div>
                      <span
                        className={`nb-numeral text-5xl sm:text-6xl ${urgent ? "text-navy" : "text-orange"}`}
                      >
                        {days}
                      </span>
                    </div>

                    {/* info pills */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className="nb-pill text-[11px]">
                        🃏 {cardsN} כרטיסיות
                      </span>
                      <span className="nb-pill text-[11px]">
                        📚 {p.blocks.length} נושאים
                      </span>
                    </div>

                    <PackProgress packId={p.course.id} isHe={isHe} />

                    {/* actions */}
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Link
                        href={`/learn/${p.course.id}`}
                        className="nb-btn nb-btn-primary col-span-2 py-2 text-sm"
                      >
                        ממשיכים ללמוד ←
                      </Link>
                      <Link
                        href={`/quiz/${p.course.id}`}
                        className="nb-btn nb-btn-lime col-span-2 py-2 text-sm"
                      >
                        🧠 בוחן אינטראקטיבי
                      </Link>
                      <Link href={`/cheatsheet/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        📄 דף נוסחאות
                      </Link>
                      <Link href={`/deck/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        🎬 מצגת
                      </Link>
                      <Link href={`/flashcards/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        🃏 כרטיסיות
                      </Link>
                      <Link href={`/practice/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        🎯 תרגול
                      </Link>
                      <Link href={`/plan/${p.course.id}`} className="nb-btn col-span-2 py-1.5 text-xs">
                        📅 תכנית יומית
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ── Feature row ────────────────────────────────────────────────── */}
        <section className="mt-8">
          <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f, i) => {
              const inner = (
                <>
                  <span className="grid h-11 w-11 place-items-center rounded-xl border-2 border-ink bg-canvas text-xl font-black text-navy">
                    {f.icon}
                  </span>
                  <h3 className="m-0 mt-3 text-sm font-black text-ink">{f.title}</h3>
                  <p className="m-0 mt-1 text-xs leading-relaxed text-muted">
                    {f.body}
                  </p>
                </>
              );
              return (
                <li
                  key={f.title}
                  className="nb-card-sm animate-fade-in-up p-4"
                  style={{ animationDelay: `${i * 70}ms` }}
                >
                  {featureId ? (
                    <Link href={f.href(featureId)} className="block">
                      {inner}
                    </Link>
                  ) : (
                    inner
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <footer className="mt-12 border-t-2 border-ink pt-4 text-center text-xs font-bold text-muted">
          סטאדיפאק · עברית RTL · נוסחאות מושלמות בהדפסה
        </footer>
      </main>
    </div>
  );
}

function TodoItem({ href, label }: { href: string; label: string }) {
  return (
    <li className="m-0">
      <Link
        href={href}
        className="flex items-center gap-3 rounded-xl border-2 border-[#f1eee4]/25 bg-[#f1eee4]/5 px-4 py-3 text-sm font-bold text-[#f1eee4] transition-colors hover:bg-[#f1eee4]/10"
      >
        <span className="grid h-5 w-5 flex-none place-items-center rounded-md border-2 border-[#f1eee4]/40" aria-hidden />
        {label}
      </Link>
    </li>
  );
}
