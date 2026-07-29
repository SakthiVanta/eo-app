import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { startSession } from "@/lib/auth/session";
import { createUser, getUserByEmail } from "@/lib/db/repositories/users";
import { getClientIp, rateLimitResponse, signupRateLimiter } from "@/lib/rate-limit";
import { signupSchema } from "@/lib/validation/auth";

export async function POST(request: Request) {
  const rateLimit = await signupRateLimiter.limit(getClientIp(request));
  if (!rateLimit.success) return rateLimitResponse(rateLimit);

  let input;
  try {
    input = signupSchema.parse(await request.json());
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "Invalid input", issues: error.issues }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const existing = await getUserByEmail(input.email);
  if (existing) {
    // Deliberately generic — don't confirm/deny account existence to an unauthenticated caller.
    return NextResponse.json({ error: "Could not create account with those details" }, { status: 400 });
  }

  const passwordHash = await hashPassword(input.password);
  const user = await createUser({ email: input.email, passwordHash, name: input.name });
  await startSession(user.id);

  return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name } }, { status: 201 });
}
