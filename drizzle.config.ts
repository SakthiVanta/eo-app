import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";
import { existsSync } from "node:fs";

config({ path: existsSync(".env.local") ? ".env.local" : ".env" });

const isProd = process.env.DB_MODE === "prod";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "turso",
  dbCredentials: isProd
    ? {
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
      }
    : {
        url: process.env.DATABASE_LOCAL_PATH ?? "file:./local.db",
      },
});
