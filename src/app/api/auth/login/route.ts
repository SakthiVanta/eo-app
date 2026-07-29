import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { verifyPassword } from "@/lib/auth/password";
import { startSession } from "@/lib/auth/session";
import { getUserByEmail } from "@/lib/db/repositories/users";
import { getClientIp, loginRateLimiter, rateLimitResponse } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation/auth";

export async function POST(request: Request) {
  let input;
  try {
    input = loginSchema.parse(await request.json());
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Invalid input", issues: error.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Keyed by IP+email (not just IP) so one attacker can't lock out a real
  // user's email by spraying failed attempts from many IPs, and one IP
  // can't be blocked entirely by a neighbor's failed attempts on a
  // different account.
  const rateLimitKey = `${getClientIp(request)}:${input.email}`;
  const rateLimit = await loginRateLimiter.limit(rateLimitKey);
  if (!rateLimit.success) return rateLimitResponse(rateLimit);

  const user = await getUserByEmail(input.email);
  const genericError = NextResponse.json({ error: "Invalid email or password" }, { status: 401 });

  if (!user) {
    // Still hash-compare against a dummy value so a missing account doesn't
    // respond measurably faster than a wrong-password one (timing side channel).
    await verifyPassword(
      "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      input.password,
    ).catch(() => false);
    return genericError;
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) return genericError;

  await startSession(user.id);
  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } });
}
