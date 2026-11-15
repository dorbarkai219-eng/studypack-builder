/**
 * Auth configuration flags, shared by middleware (edge) and server code.
 * Deliberately free of `server-only` / Clerk imports so middleware can use it.
 */

/** Both Clerk keys present → real per-user auth is available. */
export function isClerkConfigured(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY &&
    !!process.env.CLERK_SECRET_KEY
  );
}

/**
 * Must this deployment refuse to fall back to the shared demo user?
 * True on Vercel production, or when STUDYPACK_REQUIRE_AUTH=1 (self-hosted
 * production). Local dev, tests and Vercel previews keep single-user mode.
 */
export function isAuthRequired(): boolean {
  return (
    process.env.VERCEL_ENV === "production" ||
    process.env.STUDYPACK_REQUIRE_AUTH === "1"
  );
}

/**
 * Production without Clerk keys: fail closed. Public demo pages stay open,
 * but nothing user-scoped (import, own packs, classes, tutor) is reachable,
 * so visitors can never share one "demo-user-dev" namespace.
 */
export function isAuthMisconfigured(): boolean {
  return isAuthRequired() && !isClerkConfigured();
}
