import "server-only";
import { GoogleGenAI, Type } from "@google/genai";
import type { z } from "zod";
import { db } from "@/db";
import { aiGenerationLogs } from "@/db/schema";
import { geminiRateLimiter, incrementDailyCounter } from "@/lib/rate-limit";

/**
 * The one allowed entry point for Gemini calls (see CLAUDE.md). Every call:
 * rate-limit check -> cost-cap check -> schema-constrained call -> Zod-
 * validate the response anyway -> log to ai_generation_logs. Never call the
 * SDK directly from a route handler.
 */

const MODEL = process.env.GEMINI_MODEL ?? "gemini-flash-lite-latest";

// Generous ceiling until real usage data exists to tune this against actual
// per-user call patterns (onboarding ~10 calls once, weekly plan batches,
// occasional MCQ/reflection grading). Purpose is to catch a runaway/buggy
// client, not to model a realistic budget yet — revisit in Phase 5+.
const DAILY_COST_CAP_PER_USER = 200;

export class GeminiRateLimitError extends Error {}
export class GeminiCostCapError extends Error {}
export class GeminiResponseValidationError extends Error {
  constructor(
    message: string,
    public readonly cause_: unknown,
  ) {
    super(message);
    this.name = "GeminiResponseValidationError";
  }
}

let cachedClient: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (cachedClient) return cachedClient;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set — copy .env.example to .env.local and fill it in.");
  }
  cachedClient = new GoogleGenAI({ apiKey });
  return cachedClient;
}

async function logGeneration(entry: {
  userId: string;
  endpoint: string;
  model: string;
  responseJson: unknown;
  flagged: boolean;
}) {
  // Best-effort — a logging failure shouldn't take down a successful AI call.
  await db.insert(aiGenerationLogs).values(entry).catch((error) => {
    console.error("Failed to write ai_generation_logs row", error);
  });
}

export interface GenerateStructuredOptions<T> {
  userId: string;
  /** e.g. "onboarding.next-question", "plan.generate-batch" — freeform, used for audit/debugging. */
  endpoint: string;
  prompt: string;
  /** Gemini's Type-based response schema (see the `Type` re-export below). */
  responseSchema: object;
  /** Re-validated against this even though responseSchema constrains the shape — never trust a model response as-is. */
  zodSchema: z.ZodType<T>;
  systemInstruction?: string;
  /** Malformed-response retries only — never retry-until-success (a cost-amplification vector). Default 1. */
  maxRetries?: number;
}

export async function generateStructured<T>(opts: GenerateStructuredOptions<T>): Promise<T> {
  const { userId, endpoint, prompt, responseSchema, zodSchema, systemInstruction, maxRetries = 1 } = opts;

  const rateLimit = await geminiRateLimiter.limit(userId);
  if (!rateLimit.success) {
    throw new GeminiRateLimitError(`Gemini rate limit exceeded for user ${userId}`);
  }

  const dailyCount = await incrementDailyCounter(`gemini-cost:${userId}`);
  if (dailyCount > DAILY_COST_CAP_PER_USER) {
    throw new GeminiCostCapError(`Daily Gemini cost cap reached for user ${userId}`);
  }

  const ai = getClient();
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema,
          ...(systemInstruction ? { systemInstruction } : {}),
        },
      });

      const text = response.text;
      if (!text) throw new Error("Empty response from Gemini");

      const parsed: unknown = JSON.parse(text);
      const validated = zodSchema.parse(parsed);

      await logGeneration({ userId, endpoint, model: MODEL, responseJson: parsed, flagged: false });
      return validated;
    } catch (error) {
      lastError = error;
    }
  }

  await logGeneration({
    userId,
    endpoint,
    model: MODEL,
    responseJson: { error: lastError instanceof Error ? lastError.message : String(lastError) },
    flagged: true,
  });
  throw new GeminiResponseValidationError(
    `Gemini call to "${endpoint}" failed validation after ${maxRetries + 1} attempt(s)`,
    lastError,
  );
}

/** Re-exported so callers build `responseSchema` without importing @google/genai directly. */
export { Type };
