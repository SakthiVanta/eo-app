import { describe, expect, it } from "vitest";
import { loginRateLimiter, signupRateLimiter } from "./rate-limit";

// No UPSTASH_REDIS_REST_URL/TOKEN in the test env, so these exercise the
// in-memory fallback (see rate-limit.ts) — that's the code path actually
// worth covering, since the Upstash-backed path is a thin wrapper around a
// well-tested third-party library.

describe("rate limiting (in-memory fallback)", () => {
  it("allows requests up to the limit, then blocks the next one", async () => {
    const id = `test-login-${crypto.randomUUID()}`;

    // loginRateLimiter is configured for 5 requests / 15min.
    for (let i = 0; i < 5; i++) {
      const result = await loginRateLimiter.limit(id);
      expect(result.success).toBe(true);
    }

    const sixth = await loginRateLimiter.limit(id);
    expect(sixth.success).toBe(false);
    expect(sixth.remaining).toBe(0);
  });

  it("tracks each identifier independently", async () => {
    const idA = `test-login-a-${crypto.randomUUID()}`;
    const idB = `test-login-b-${crypto.randomUUID()}`;

    for (let i = 0; i < 5; i++) {
      await loginRateLimiter.limit(idA);
    }
    const blockedA = await loginRateLimiter.limit(idA);
    const freshB = await loginRateLimiter.limit(idB);

    expect(blockedA.success).toBe(false);
    expect(freshB.success).toBe(true);
  });

  it("respects a different limiter's own token count", async () => {
    const id = `test-signup-${crypto.randomUUID()}`;

    // signupRateLimiter is configured for 3 requests / hour.
    for (let i = 0; i < 3; i++) {
      const result = await signupRateLimiter.limit(id);
      expect(result.success).toBe(true);
    }

    const fourth = await signupRateLimiter.limit(id);
    expect(fourth.success).toBe(false);
  });
});
