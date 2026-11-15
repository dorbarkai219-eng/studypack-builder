"use client";

import { useState } from "react";
import Link from "next/link";
import { Ltr } from "@/components/cheatsheet/Ltr";

/**
 * Serializable slice of a real CoursePack, extracted server-side in
 * `Landing.tsx`. Deliberately plain data: the landing must not pull the
 * pack schema (or any server-only module) into the client bundle.
 */
export interface DemoData {
  packId: string;
  courseTitle: string;
  formula: {
    text: string;
    intuition: string;
    termKey: { symbol: string; meaning: string }[];
  } | null;
  card: { front: string; back: string; ltrBack: boolean; blockTitle: string } | null;
  day: {
    day: number;
    phase: string;
    goal: string;
    learn: string[];
    practice: string[];
    slideRefs: string[];
  } | null;
  slide: {
    title: string;
    framing: string;
    concepts: { term: string; explanation: string }[];
  } | null;
}

type TabId = "cheatsheet" | "flashcards" | "plan" | "deck";

const TABS: { id: TabId; label: string; icon: string; href: (p: string) => string }[] = [
  { id: "cheatsheet", label: "דף נוסחאות", icon: "Σ", href: (p) => `/cheatsheet/${p}` },
  { id: "flashcards", label: "כרטיסיות", icon: "🃏", href: (p) => `/flashcards/${p}` },
  { id: "plan", label: "תכנית יומית", icon: "📅", href: (p) => `/plan/${p}` },
  { id: "deck", label: "מצגת", icon: "🎬", href: (p) => `/deck/${p}` },
];

/**
 * The live demo that sits in the landing hero — real content from a real
 * pack, switchable in one click, with no sign-in. This is the "what do I
 * actually get" answer, and it's the shortest path we have to it.
 */
export function LandingDemo({ demo }: { demo: DemoData }) {
  const [tab, setTab] = useState<TabId>("cheatsheet");
  const [flipped, setFlipped] = useState(false);
  const active = TABS.find((t) => t.id === tab)!;

  return (
    <div className="nb-card overflow-hidden p-0">
      {/* ── Frame header: tabs ─────────────────────────────────────────── */}
      <div className="border-b-2 border-ink bg-canvas px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] font-black uppercase tracking-wider text-muted sm:inline">
            דוגמה חיה
          </span>
          <div
            role="tablist"
            aria-label="ארטיפקטים בערכת הדוגמה"
            className="flex flex-1 gap-1.5 overflow-x-auto"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                id={`demo-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`demo-panel-${t.id}`}
                onClick={() => {
                  setTab(t.id);
                  setFlipped(false);
                }}
                className="nb-tab"
              >
                <span aria-hidden>{t.icon}</span> {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Panel ──────────────────────────────────────────────────────── */}
      <div
        role="tabpanel"
        id={`demo-panel-${tab}`}
        aria-labelledby={`demo-tab-${tab}`}
        className="min-h-[236px] bg-paper p-4 sm:p-5"
      >
        <div key={tab} className="animate-panel-in">
          {tab === "cheatsheet" && <CheatPanel demo={demo} />}
          {tab === "flashcards" && (
            <CardPanel demo={demo} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
          )}
          {tab === "plan" && <PlanPanel demo={demo} />}
          {tab === "deck" && <DeckPanel demo={demo} />}
        </div>
      </div>

      {/* ── Footer CTA ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink bg-canvas px-4 py-3">
        <p className="m-0 text-xs font-bold text-muted">
          מתוך «{demo.courseTitle}» · ערכה אמיתית, בלי הרשמה
        </p>
        <Link
          href={active.href(demo.packId)}
          className="nb-btn nb-btn-ink px-3 py-1.5 text-xs"
        >
          פתח את ה{active.label} המלא ←
        </Link>
      </div>
    </div>
  );
}

/* ─────────────────────────── panels ─────────────────────────────────── */

function Empty({ what }: { what: string }) {
  return <p className="m-0 text-sm text-muted">אין {what} בערכת הדוגמה הזו.</p>;
}

function CheatPanel({ demo }: { demo: DemoData }) {
  if (!demo.formula) return <Empty what="נוסחאות" />;
  return (
    <div>
      <p className="m-0 text-[11px] font-black uppercase tracking-wider text-muted">
        קופסת נוסחה
      </p>
      <div className="mt-2 rounded-xl border-2 border-ink bg-formula-bg px-4 py-3.5 text-formula-ink">
        <Ltr className="block font-mono text-base leading-relaxed break-words">
          {demo.formula.text}
        </Ltr>
      </div>
      <p className="m-0 mt-3 text-sm font-bold leading-relaxed text-ink">
        {demo.formula.intuition}
      </p>
      {demo.formula.termKey.length > 0 && (
        <dl className="m-0 mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {demo.formula.termKey.slice(0, 5).map((t) => (
            <div key={t.symbol} className="flex items-baseline gap-1.5">
              <dt className="m-0">
                <Ltr className="font-mono text-xs font-bold text-navy">{t.symbol}</Ltr>
              </dt>
              <dd className="m-0 text-xs text-muted">{t.meaning}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="m-0 mt-3.5 border-t-2 border-lines pt-2.5 text-xs text-muted">
        כל נוסחה מגיעה עם שורת אינטואיציה ומפתח סימנים — כדי שלא תצטרך לצאת
        מהקופסה כדי להבין אותה.
      </p>
    </div>
  );
}

function CardPanel({
  demo,
  flipped,
  onFlip,
}: {
  demo: DemoData;
  flipped: boolean;
  onFlip: () => void;
}) {
  if (!demo.card) return <Empty what="כרטיסיות" />;
  return (
    <div>
      <p className="m-0 text-[11px] font-black uppercase tracking-wider text-muted">
        {demo.card.blockTitle}
      </p>
      <button
        type="button"
        onClick={onFlip}
        aria-pressed={flipped}
        className="mt-2 w-full rounded-xl border-2 border-ink bg-canvas p-5 text-start shadow-[3px_4px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
      >
        <span className="block text-base font-black leading-snug text-ink">
          {demo.card.front}
        </span>
        {flipped ? (
          <span className="mt-3 block border-t-2 border-lines pt-3 text-sm leading-relaxed text-ink">
            {demo.card.ltrBack ? (
              <Ltr className="font-mono">{demo.card.back}</Ltr>
            ) : (
              demo.card.back
            )}
          </span>
        ) : (
          <span className="mt-3 block text-xs font-bold text-navy">
            לחץ כדי לחשוף את התשובה ↓
          </span>
        )}
      </button>
      <p className="m-0 mt-3.5 text-xs text-muted">
        חזרה מרווחת: כרטיסייה שטעית בה חוזרת מחר, כזו שידעת חוזרת בעוד שבוע.
      </p>
    </div>
  );
}

function PlanPanel({ demo }: { demo: DemoData }) {
  if (!demo.day) return <Empty what="תכנית" />;
  const d = demo.day;
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="nb-numeral text-3xl text-orange">יום {d.day}</span>
        <span className="nb-pill text-[11px]">{d.phase}</span>
      </div>
      <p className="m-0 mt-2 text-sm font-black text-ink">{d.goal}</p>
      <ul className="m-0 mt-3 grid list-none gap-1.5 p-0">
        {[...d.learn.slice(0, 2), ...d.practice.slice(0, 2)].map((t, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-ink">
            <span
              className="mt-0.5 grid h-4 w-4 flex-none place-items-center rounded border-2 border-ink"
              aria-hidden
            />
            <span className="leading-snug">{t}</span>
          </li>
        ))}
      </ul>
      {d.slideRefs.length > 0 && (
        <p className="m-0 mt-3 text-xs text-muted">
          מפנה לשקופיות: {d.slideRefs.slice(0, 2).join(" · ")}
        </p>
      )}
      <p className="m-0 mt-3 border-t-2 border-lines pt-2.5 text-xs text-muted">
        כל יום מצביע על שקופיות אמיתיות ועל תרגיל אמיתי — לא על &quot;לחזור על
        פרק 3&quot;.
      </p>
    </div>
  );
}

function DeckPanel({ demo }: { demo: DemoData }) {
  if (!demo.slide) return <Empty what="שקופיות" />;
  return (
    <div>
      <p className="m-0 text-[11px] font-black uppercase tracking-wider text-muted">
        שקופית נושא
      </p>
      <h4 className="m-0 mt-1.5 text-lg font-black leading-tight text-ink">
        {demo.slide.title}
      </h4>
      <p className="m-0 mt-1 text-sm text-muted">{demo.slide.framing}</p>
      <ul className="m-0 mt-3 grid list-none gap-2 p-0">
        {demo.slide.concepts.slice(0, 2).map((c) => (
          <li
            key={c.term}
            className="rounded-lg border-2 border-lines bg-canvas px-3 py-2"
          >
            <p className="m-0 text-sm font-black text-ink">{c.term}</p>
            <p className="m-0 mt-0.5 text-xs leading-relaxed text-muted">
              {c.explanation}
            </p>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-3 text-xs text-muted">
        מסבירים, לא מתמצתים לנקודות — מתחת לכל מושג יש שורה בשפה פשוטה.
      </p>
    </div>
  );
}
