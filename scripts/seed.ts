import { config } from "dotenv";
import { existsSync } from "node:fs";

// Next.js loads .env.local itself; standalone scripts need to do it explicitly.
config({ path: existsSync(".env.local") ? ".env.local" : ".env" });

import { hashPassword } from "../src/lib/auth/password";
import { createUser, getUserByEmail } from "../src/lib/db/repositories/users";

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_SEED_PASSWORD;

  if (!email || !password) {
    console.error("ADMIN_EMAIL and ADMIN_SEED_PASSWORD must be set (see .env.example).");
    process.exitCode = 1;
    return;
  }

  const existing = await getUserByEmail(email);
  if (existing) {
    console.log(`Admin account already exists for ${email} — nothing to do.`);
    return;
  }

  const passwordHash = await hashPassword(password);
  const user = await createUser({ email, passwordHash, name: "Admin" });
  console.log(`Created admin account ${user.email} (${user.id}).`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  });
