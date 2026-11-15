import "server-only";
import { auth } from "@clerk/nextjs/server";
import { isAuthMisconfigured, isClerkConfigured } from "./config";

const DEV_USER = "demo-user-dev";

/**
 * Returns the current Clerk user id.
 *
 * - Clerk configured → the signed-in user's id (throws "unauthenticated"
 *   when nobody is signed in).
 * - Clerk not configured in dev / tests / previews → a single shared dev
 *   sentinel, so the app behaves like a single-user app.
 * - Clerk not configured in production → throws (fail closed). Every route
 *   already maps a throw here to 401.
 */
export async function getUserId(): Promise<string> {
  if (!isClerkConfigured()) {
    if (isAuthMisconfigured()) throw new Error("unauthenticated");
    return DEV_USER;
  }
  const { userId } = await auth();
  if (!userId) throw new Error("unauthenticated");
  return userId;
}

/** Cheap unauth-aware variant — returns null instead of throwing when no user. */
export async function getOptionalUserId(): Promise<string | null> {
  if (!isClerkConfigured()) {
    return isAuthMisconfigured() ? null : DEV_USER;
  }
  const { userId } = await auth();
  return userId ?? null;
}
