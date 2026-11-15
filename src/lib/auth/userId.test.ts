// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: () => authMock() }));

import { getOptionalUserId, getUserId } from "@/lib/auth/userId";
import { isAuthMisconfigured } from "@/lib/auth/config";

const KEYS = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "VERCEL_ENV",
  "STUDYPACK_REQUIRE_AUTH",
] as const;

beforeEach(() => {
  for (const k of KEYS) vi.stubEnv(k, "");
  authMock.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("getUserId", () => {
  it("dev without Clerk → shared demo user", async () => {
    await expect(getUserId()).resolves.toBe("demo-user-dev");
    await expect(getOptionalUserId()).resolves.toBe("demo-user-dev");
  });

  it("Vercel preview without Clerk → still demo user", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    await expect(getUserId()).resolves.toBe("demo-user-dev");
  });

  it("production without Clerk → fails closed (never the shared demo user)", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isAuthMisconfigured()).toBe(true);
    await expect(getUserId()).rejects.toThrow("unauthenticated");
    await expect(getOptionalUserId()).resolves.toBeNull();
    expect(authMock).not.toHaveBeenCalled();
  });

  it("STUDYPACK_REQUIRE_AUTH=1 without Clerk → fails closed", async () => {
    vi.stubEnv("STUDYPACK_REQUIRE_AUTH", "1");
    await expect(getUserId()).rejects.toThrow("unauthenticated");
  });

  it("only the publishable key set → treated as not configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    vi.stubEnv("VERCEL_ENV", "production");
    await expect(getUserId()).rejects.toThrow("unauthenticated");
    expect(authMock).not.toHaveBeenCalled();
  });

  it("production with Clerk → the signed-in user's id", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
    vi.stubEnv("VERCEL_ENV", "production");
    authMock.mockResolvedValue({ userId: "user_123" });
    await expect(getUserId()).resolves.toBe("user_123");
    expect(isAuthMisconfigured()).toBe(false);
  });

  it("Clerk configured but signed out → throws / null", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_x");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_x");
    authMock.mockResolvedValue({ userId: null });
    await expect(getUserId()).rejects.toThrow("unauthenticated");
    await expect(getOptionalUserId()).resolves.toBeNull();
  });
});
