import { Icon } from "@/components/ui/Icon";
import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { AuthHeaderControls } from "@/components/auth/AuthHeaderControls";

/**
 * Global top bar, shared by the landing and the dashboard so the two
 * surfaces don't drift. `variant` only changes the secondary content:
 * a visitor gets an anchor to the live demo, a returning student gets
 * their exam countdown.
 */
export function SiteHeader({
  variant = "app",
  countdown,
}: {
  variant?: "landing" | "app";
  countdown?: { days: number } | null;
}) {
  return (
    <header className="sticky top-0 z-20 border-b-2 border-ink bg-canvas/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link href="/" aria-label="סטאדיפאק — דף הבית">
          <Logo />
        </Link>

        <div className="ms-auto flex items-center gap-2">
          {variant === "landing" ? (
            <a href="#demo" className="nb-btn hidden px-3 py-1.5 text-sm sm:inline-flex">
              קורס לדוגמה
            </a>
          ) : (
            countdown && (
              <span className="nb-pill hidden text-xs sm:inline-flex">
                <Icon name="calendar" size={14} />
                {countdown.days} ימים למבחן הקרוב
              </span>
            )
          )}
          <Link href="/classes" className="nb-btn px-3 py-1.5 text-sm">
            כיתות
          </Link>
          <ThemeToggle />
          <AuthHeaderControls />
          <Link
            href="/ingest"
            className="nb-btn nb-btn-primary px-3 py-1.5 text-sm"
          >
            {variant === "landing" ? "התחל עכשיו" : "+ ערכה חדשה"}
          </Link>
        </div>
      </nav>
    </header>
  );
}
