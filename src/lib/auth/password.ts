// No "server-only" guard — shared with scripts/seed.ts (see src/db/index.ts).
import { hash, verify } from "@node-rs/argon2";

// OWASP baseline for argon2id (see docs/ARCHITECTURE.md, "Security").
const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON2_OPTIONS);
}

export function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  return verify(hashed, plain);
}
