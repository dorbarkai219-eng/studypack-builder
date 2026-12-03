import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

// Hebrew fonts (Heebo body, Frank Ruhl Libre display, Gveret Levin hand)
// are self-hosted from /public/fonts — see @font-face in globals.css.
// Only the Latin mono for formulas still comes from next/font.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/**
 * Absolute base for OG/canonical URLs. Vercel injects VERCEL_URL per
 * deployment; NEXT_PUBLIC_SITE_URL wins when a custom domain is attached.
 */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

const TITLE = "סטאדיפאק — החומר של הקורס נכנס, ערכת מבחן שלמה יוצאת";
const DESCRIPTION =
  "מעלים מצגות, תרגילים ומבחנים ישנים — ומקבלים דף נוסחאות להדפסה, מצגת לימוד, תכנית יומית עד המבחן וכרטיסיות. הכל מהחומר שלך בלבד, בעברית, עם נוסחאות שלא נשברות.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: TITLE, template: "%s · סטאדיפאק" },
  description: DESCRIPTION,
  applicationName: "סטאדיפאק",
  keywords: [
    "הכנה למבחן",
    "דף נוסחאות",
    "סיכום קורס",
    "תכנית לימודים",
    "כרטיסיות",
    "סטודנטים",
  ],
  // A link pasted into a class WhatsApp group is the main distribution
  // channel — the preview card has to carry the promise on its own.
  openGraph: {
    type: "website",
    locale: "he_IL",
    siteName: "סטאדיפאק",
    title: TITLE,
    description: DESCRIPTION,
    url: siteUrl,
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "סטאדיפאק — דף נוסחאות, מצגת, תכנית יומית וכרטיסיות מהחומר של הקורס",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

/**
 * Clerk is optional — when NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is unset
 * we render plain children so dev runs without auth keys. When set,
 * ClerkProvider wires up the session, the middleware enforces it on
 * protected routes, and getUserId() in lib/auth returns the real id.
 */
function MaybeClerkProvider({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <ClerkProvider>{children}</ClerkProvider>;
  }
  return <>{children}</>;
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <MaybeClerkProvider>
      <html
        lang="he"
        dir="rtl"
        className={`${geistMono.variable} h-full antialiased`}
      >
        <body className="min-h-full">
          {/* Apply the saved theme before first paint (no dark-mode flash).
              Kept inline + tiny; "system" is the absence of the attribute. */}
          <script
            dangerouslySetInnerHTML={{
              __html:
                'try{var t=localStorage.getItem("studypack:theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}',
            }}
          />
          {/* Keyboard-only skip link — focusable, otherwise sr-only. */}
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-navy focus:px-3 focus:py-1.5 focus:text-sm focus:font-semibold focus:text-paper"
          >
            דלג לתוכן הראשי
          </a>
          <div id="main">{children}</div>
        </body>
      </html>
    </MaybeClerkProvider>
  );
}
