import Link from "next/link";
import { listPacks, listMockPackIds } from "@/lib/coursepack/registry";
import { daysUntil } from "@/lib/date";
import { buildCards } from "@/lib/flashcards/buildCards";
import { PackProgress } from "@/components/home/PackProgress";
import { SiteHeader } from "@/components/home/SiteHeader";
import { Landing } from "@/components/home/Landing";
import { StudyDesk } from "@/components/home/StudyDesk";
import { Icon } from "@/components/ui/Icon";

const FEATURES = [
  {
    icon: "cards" as const,
    title: "כרטיסיות חכמות",
    body: "חזרה מרווחת שזוכרת מה שכחת",
    href: (id: string) => `/flashcards/${id}`,
  },
  {
    icon: "formula" as const,
    title: "דף נוסחאות",
    body: "כל הנוסחאות בעמוד אחד",
    href: (id: string) => `/cheatsheet/${id}`,
  },
  {
    icon: "calendar" as const,
    title: "תכנית עד המבחן",
    body: "מה ללמוד כל יום, בלי לחשוב",
    href: (id: string) => `/plan/${id}`,
  },
  {
    icon: "target" as const,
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
  const featureId = focus?.course.id ?? "";

  return (
    <div className="min-h-dvh">
      <SiteHeader countdown={focus ? { days: focusDays } : null} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* ── The desk: where you are + what to open now ──────────────── */}
        {focus && (
          <div className="animate-fade-in-up">
            <StudyDesk pack={focus} />
            <nav aria-label="עוד דרכים להמשיך" dir="rtl" className="mt-4 grid grid-cols-3 gap-2">
              {[
                { href: `/quiz/${focus.course.id}`, icon: "pencil" as const, title: "תרגול" },
                { href: `/arena/${focus.course.id}`, icon: "stopwatch" as const, title: "סימולציית מבחן" },
                { href: `/universe/${focus.course.id}`, icon: "orbit" as const, title: "הקורס בתלת־ממד" },
              ].map((e) => (
                <Link key={e.href} href={e.href} className="nb-card-sm nb-hover flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-black text-ink">
                  <Icon name={e.icon} size={18} className="text-navy" /> {e.title}
                </Link>
              ))}
            </nav>
          </div>
        )}

        {/* ── Course cards ───────────────────────────────────────────────── */}
        <section className="mt-8">
          <h2 className="m-0 text-xs font-black uppercase tracking-wider text-muted">
            {packs.length === 0 ? "בוא נתחיל" : "הקורסים שלי"}
          </h2>

          {packs.length === 0 ? (
            <div className="nb-card mt-3 p-8 text-center">
              <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full border-2 border-ink bg-lime text-3xl">
                <Icon name="book" size={26} />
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
                        {p.blocks.length} נושאים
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
                        <Icon name="pencil" size={14} /> בוחן
                      </Link>
                      <Link href={`/cheatsheet/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        <Icon name="formula" size={14} /> דף נוסחאות
                      </Link>
                      <Link href={`/deck/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        <Icon name="layers" size={14} /> מצגת
                      </Link>
                      <Link href={`/flashcards/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        🃏 כרטיסיות
                      </Link>
                      <Link href={`/practice/${p.course.id}`} className="nb-btn py-1.5 text-xs">
                        <Icon name="target" size={14} /> תרגול
                      </Link>
                      <Link href={`/plan/${p.course.id}`} className="nb-btn col-span-2 py-1.5 text-xs">
                        <Icon name="calendar" size={14} /> תכנית יומית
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
                    <Icon name={f.icon} size={20} />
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

