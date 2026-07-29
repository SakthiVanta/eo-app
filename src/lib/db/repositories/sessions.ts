// No "server-only" guard — shared with scripts/seed.ts (see src/db/index.ts).
import { and, asc, eq, gt, inArray, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { sessions } from "@/db/schema";

const MAX_SESSIONS_PER_USER = 5;
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export async function createSession(userId: string, tokenHash: string) {
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);

  const [row] = await db.insert(sessions).values({ userId, tokenHash, expiresAt }).returning();

  // Cap sessions per user — evict oldest beyond the limit so a leaked/forgotten
  // session can't accumulate forever (see docs/ARCHITECTURE.md, "Security").
  const existing = await db
    .select({ id: sessions.id, createdAt: sessions.createdAt })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.id, row.id)))
    .orderBy(asc(sessions.createdAt));

  // This is a soft cap, not a security boundary — under concurrent logins two
  // requests can race this read and both evict, occasionally landing a user
  // a session or two under/over 5. Acceptable; not worth a full db.batch()
  // (which can't express "delete based on what this same call just read").
  const overflow = existing.length + 1 - MAX_SESSIONS_PER_USER;
  if (overflow > 0) {
    const toEvict = existing.slice(0, overflow).map((s) => s.id);
    await db.delete(sessions).where(inArray(sessions.id, toEvict));
  }

  return row;
}

export async function getValidSessionByTokenHash(tokenHash: string) {
  const [row] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

export async function deleteSessionByTokenHash(tokenHash: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function deleteAllSessionsForUser(userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

/** Intended for a periodic cron (see docs/ARCHITECTURE.md, Red Flags — session pruning). */
export async function deleteExpiredSessions() {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
