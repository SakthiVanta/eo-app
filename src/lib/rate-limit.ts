// No "server-only" guard — reserved for lib/gemini/client.ts (see CLAUDE.md).
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  /** Unix ms when the window resets. */
  reset: number;
};

export interface RateLimiter {
  limit(identifier: string): Promise<RateLimitResult>;
}

/**
 * In-memory sliding-window fallback for local dev when Upstash isn't
 * configured yet (see .env.example, UPSTASH_REDIS_REST_URL/TOKEN). Per-
 * process only — not distributed, not for production — but lets every
 * rate-limited code path run and be exercised before real credentials
 * exist. See docs/ARCHITECTURE.md ("Security") for the real design.
 */
class InMemoryRateLimiter implements RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit_: number,
    private readonly windowMs: number,
  ) {}

  async limit(identifier: string): Promise<RateLimitResult> {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const existing = (this.hits.get(identifier) ?? []).filter((t) => t > windowStart);

    const success = existing.length < this.limit_;
    if (success) existing.push(now);
    this.hits.set(identifier, existing);

    return {
      success,
      limit: this.limit_,
      remaining: Math.max(0, this.limit_ - existing.length),
      reset: (existing[0] ?? now) + this.windowMs,
    };
  }
}

function parseWindowToMs(window: `${number} ${"s" | "m" | "h" | "d"}`): number {
  const [amountStr, unit] = window.split(" ");
  const amount = Number(amountStr);
  const unitMs = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[unit as "s" | "m" | "h" | "d"];
  return amount * unitMs;
}

let redisClient: Redis | null | undefined;
function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  redisClient = url && token ? new Redis({ url, token }) : null;
  return redisClient;
}

function createRateLimiter(opts: {
  tokens: number;
  window: `${number} ${"s" | "m" | "h" | "d"}`;
  prefix: string;
}): RateLimiter {
  const redis = getRedis();
  if (redis) {
    return new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(opts.tokens, opts.window),
      prefix: opts.prefix,
    });
  }
  return new InMemoryRateLimiter(opts.tokens, parseWindowToMs(opts.window));
}

// --- Concrete limiters, per docs/ARCHITECTURE.md ("Security") ---

/** 5 attempts / 15min, keyed by IP+email — brute-force protection on login. */
export const loginRateLimiter = createRateLimiter({ tokens: 5, window: "15 m", prefix: "rl:login" });

/** 3 signups / hour, keyed by IP — abuse protection on account creation. */
export const signupRateLimiter = createRateLimiter({ tokens: 3, window: "1 h", prefix: "rl:signup" });

/**
 * Generic per-user limit for Gemini-calling endpoints. Deliberately loose —
 * this exists to catch a buggy/retrying client, not to model realistic daily
 * usage; see the per-user cost cap in lib/gemini/client.ts for the real
 * spend-control mechanism.
 */
export const geminiRateLimiter = createRateLimiter({ tokens: 30, window: "1 h", prefix: "rl:gemini" });

import { NextResponse } from "next/server";

export function rateLimitResponse(result: RateLimitResult): NextResponse {
  const retryAfterSeconds = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return NextResponse.json(
    { error: "Too many requests — try again shortly." },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Simple daily counter with a 24h TTL — used for the per-user Gemini cost
 * cap (see lib/gemini/client.ts). Falls back to the same in-memory store
 * pattern when Upstash isn't configured.
 */
const inMemoryCounters = new Map<string, { count: number; resetAt: number }>();

export async function incrementDailyCounter(key: string): Promise<number> {
  const redis = getRedis();
  const dayKey = `${key}:${new Date().toISOString().slice(0, 10)}`;

  if (redis) {
    const count = await redis.incr(dayKey);
    if (count === 1) await redis.expire(dayKey, 60 * 60 * 24);
    return count;
  }

  const now = Date.now();
  const existing = inMemoryCounters.get(dayKey);
  if (!existing || existing.resetAt < now) {
    inMemoryCounters.set(dayKey, { count: 1, resetAt: now + 60 * 60 * 24 * 1000 });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}
