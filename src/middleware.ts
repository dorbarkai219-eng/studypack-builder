import { NextResponse, type NextRequest } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { isAuthMisconfigured, isClerkConfigured } from "@/lib/auth/config";

/**
 * Public routes (everything else requires sign-in once Clerk keys are
 * configured): home + mock pack pages stay open so demos work, sign-in
 * UI must obviously be reachable, and the public list / health
 * endpoints stay open.
 *
 * Protected routes: /ingest + /api/ingest + /api/packs/[id] CRUD.
 */
const isPublic = createRouteMatcher([
  "/",
  "/cheatsheet/(.*)",
  "/deck/(.*)",
  "/plan/(.*)",
  "/verify/(.*)",
  "/practice/(.*)",
  "/flashcards/(.*)",
  "/quiz/(.*)",
  "/join/(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/health",
  "/api/packs",
]);

const hasClerk = isClerkConfigured();

// When Clerk keys are absent (dev / preview without auth), middleware is a
// no-op — clerkMiddleware itself fails to initialize without keys, so the
// guard must happen before the factory call, not inside its callback.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const noopMiddleware = (_req: NextRequest): void => undefined;

// Production without Clerk keys: fail closed. Public demo pages stay open;
// protected pages bounce home and protected APIs answer 503, instead of
// silently running everyone as one shared demo user.
const failClosedMiddleware = (req: NextRequest): NextResponse | undefined => {
  if (isPublic(req)) return undefined;
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { error: "auth_not_configured" },
      { status: 503 },
    );
  }
  return NextResponse.redirect(new URL("/", req.url));
};

export default hasClerk
  ? clerkMiddleware(async (auth, req) => {
      if (!isPublic(req)) await auth.protect();
    })
  : isAuthMisconfigured()
    ? failClosedMiddleware
    : noopMiddleware;

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)"],
};
