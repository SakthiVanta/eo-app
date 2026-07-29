// No "server-only" guard — shared with scripts/seed.ts (see src/db/index.ts).
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function getUserByEmail(email: string) {
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizeEmail(email)))
    .limit(1);
  return row ?? null;
}

export async function getUserById(userId: string) {
  const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return row ?? null;
}

export async function createUser(input: { email: string; passwordHash: string; name?: string }) {
  const [row] = await db
    .insert(users)
    .values({
      email: normalizeEmail(input.email),
      passwordHash: input.passwordHash,
      name: input.name,
    })
    .returning();
  return row;
}
