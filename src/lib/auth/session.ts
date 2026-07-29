import "server-only";
import { cookies } from "next/headers";
import { createSession, deleteSessionByTokenHash, getValidSessionByTokenHash } from "@/lib/db/repositories/sessions";
import { generateSessionToken, hashSessionToken } from "./tokens";

/**
 * `Secure` cookies are only honored on localhost/127.0.0.1 or real HTTPS —
 * NOT on a plain-HTTP LAN IP (e.g. testing from a phone at
 * http://192.168.x.x:3000), where the browser silently drops the cookie and
 * login appears to loop forever. The `__Host-` prefix requires Secure to
 * always be set, so it only makes sense once `secure` is actually true.
 * Prod is always HTTPS, so this branches cleanly on NODE_ENV.
 */
const IS_PROD = process.env.NODE_ENV === "production";
export const SESSION_COOKIE_NAME = IS_PROD ? "__Host-eo_session" : "eo_session";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

export async function startSession(userId: string) {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const session = await createSession(userId, tokenHash);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
}

export async function endSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await deleteSessionByTokenHash(hashSessionToken(rawToken));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/** Resolves the current userId from the session cookie, or null if absent/expired. */
export async function getSessionUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const session = await getValidSessionByTokenHash(hashSessionToken(rawToken));
  return session?.userId ?? null;
}

export { SESSION_MAX_AGE_SECONDS };
