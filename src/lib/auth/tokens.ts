// No "server-only" guard — shared with scripts/seed.ts (see src/db/index.ts).
import { randomBytes, createHash } from "node:crypto";

/** Raw, high-entropy value that goes in the cookie — never stored as-is. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hash of the raw token — this is what's stored in `sessions.tokenHash`. */
export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}
