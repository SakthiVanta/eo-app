// Deliberately no `import "server-only"` here — this module is shared by
// Next.js server code AND standalone scripts (scripts/seed.ts), which run
// outside Next's bundler and can't satisfy that guard. The secret-holding
// module that must never reach a client bundle is lib/gemini/client.ts,
// which does use the guard (see docs/ARCHITECTURE.md, "Security").
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/**
 * DB_MODE=prod -> HTTP-only client against the remote Turso DB. Stateless,
 * nothing to pool; never point this at a local file (Vercel's filesystem is
 * ephemeral, so an embedded replica there re-syncs from scratch every cold
 * start — worse than no replica).
 *
 * DB_MODE=dev (default) -> embedded replica: a real local `.db` file synced
 * to the remote DB. This is the only place the literal file exists.
 *
 * Singleton is guarded against dev hot-reload double-instantiation so warm
 * serverless containers reuse the client across invocations.
 */
function createDbClient(): Client {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  const localPath = process.env.DATABASE_LOCAL_PATH ?? "file:./local.db";

  if (process.env.DB_MODE === "prod") {
    if (!url) {
      throw new Error("TURSO_DATABASE_URL is required when DB_MODE=prod.");
    }
    return createClient({ url, authToken });
  }

  // Dev: if Turso credentials aren't set yet, fall back to a plain local
  // SQLite file (no sync) so the app is runnable before a Turso DB exists.
  // Once TURSO_DATABASE_URL/AUTH_TOKEN are filled in, this becomes a real
  // embedded replica synced to the remote DB — no code change needed.
  if (!url) {
    return createClient({ url: localPath });
  }

  return createClient({ url: localPath, syncUrl: url, authToken, syncInterval: 60 });
}

const globalForDb = globalThis as unknown as { __eoDbClient?: Client };

const client = globalForDb.__eoDbClient ?? createDbClient();
if (process.env.NODE_ENV !== "production") globalForDb.__eoDbClient = client;

export const db = drizzle(client, { schema });
export type Database = typeof db;
