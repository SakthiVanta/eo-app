# EO — Architecture & Security Reference

This is the living source of truth for schema, security, and architecture decisions.
Update it in the same change that changes a decision — don't let it drift from the
code. Full product/UX spec and rationale history: see the plan this was built from
(`jazzy-sauteeing-sutton.md`, referenced in project history — not part of this repo).

## Stack

- Next.js 16, App Router, TypeScript, Route Handlers (`src/app/api/**/route.ts`) as
  the entire backend. `src/proxy.ts` (not `middleware.ts` — renamed in Next 16, Node
  runtime only) is the single auth/CSRF/security-header gate.
- Tailwind CSS v4 + shadcn/ui (Radix base). **UI components are added via
  `npx shadcn@latest add <name>`, never hand-written from scratch.**
- Drizzle ORM + Turso (libSQL).
- Gemini (Flash-Lite) for the onboarding interview, goal classification, plan
  generation, MCQ/reflection grading, daily analysis. Every call uses schema-
  constrained JSON output, re-validated with Zod server-side regardless.
- Upstash Redis for rate limiting and per-user Gemini cost caps.
- Rive (`@rive-app/react-canvas`) for the onboarding avatar — a 2.5D vector
  character with a state machine, not literal WebGL 3D. (Ready Player Me, the
  obvious free 3D-avatar path, shut down 2026-01-31; full 3D also risks iOS Safari
  crashes on skinned-mesh scenes. Rive gets the same "alive, reactive" effect for a
  fraction of the bundle/mobile risk.)
- pnpm for everything.

## Database connection strategy

- **Prod:** pure HTTP client only (`createClient({url, authToken})`) against the
  remote Turso DB — stateless like `fetch`, nothing to pool. No embedded replica in
  prod: Vercel's filesystem is ephemeral, so a "local" replica there would re-sync
  from scratch every cold start.
- **Dev:** embedded replica (`file:./local.db` + `syncUrl`) — the only place a real
  `.db` file exists.
- `src/db/index.ts` is a module-level singleton, guarded against dev hot-reload
  double-instantiation, so warm serverless containers reuse the client.
- Runtime is Node everywhere the DB or password hashing is touched — non-issue now
  that `proxy.ts` is Node-only by default in Next 16.
- Prefer `db.batch([...])` over `db.transaction()` for multi-statement atomic
  writes. libSQL interactive transactions lock the *entire database* and time out
  at 5s; a batch is one HTTP round trip with no separate lock-and-wait window. Use
  batch for: a 7-day task-generation chunk + advancing `userProfiles.generatedUpToDay`
  in the same batch as the batch's `status='complete'` write; a completion + its
  `xpEvents` row; deleting a completion + reversing its `xpEvents` row.
- Verify `PRAGMA foreign_keys = ON` is actually in effect (insert child, delete
  parent, confirm cascade) — don't assume it on the HTTP client.

## Data model

**Primary keys are ULID (TEXT) everywhere**, not integer autoincrement — defense in
depth against an eventual missed `userId` clause across a 20+ table CRUD surface,
and closes off signup/task-count enumeration via sequential IDs. Session tokens are
a separate high-entropy value, never derived from a row's ULID.

Every table is `userId`-scoped (CASCADE on delete) except: `mcqItems`, `reflections`,
`mcqAttempts`, `dailyTaskCompletions`, `readingNotes` (child-of-task/book, also
CASCADE), and `deepWorkSessions.curriculumTaskId` (nullable, **SET NULL** — a
session's history shouldn't vanish if the linked task changes). `xpEvents.sourceId`
is a polymorphic reference (varies by `sourceType`) — no real FK is possible in
SQLite for this; enforced only in application code, documented so it's never "fixed"
into a broken literal FK.

Key uniqueness constraints (see `src/db/schema.ts` for the authoritative list):
`users.email`, `sessions.tokenHash`, `curriculumTasks(userId, dayNumber, sortOrder)`,
`dailyTaskCompletions.curriculumTaskId`, `mcqItems.curriculumTaskId`,
`reflections.curriculumTaskId`, `dailyAiAnalysis(userId, dayNumber)`,
`healthLogs(userId, logDate)`, `journalEntries(userId, entryDate, type)`,
`weeklyReviews(userId, weekNumber)`, `monthlyReviews(userId, monthNumber)`,
**`xpEvents(userId, sourceType, sourceId)`** (idempotency guard — XP for a given
source can only ever be granted once, blocking retry/uncheck-recheck farming).

All `*At`/`*Date` columns are `integer({mode:'timestamp_ms'})`, not ISO text.
Boolean flags are `integer({mode:'boolean'})`. Enum-like columns stay TEXT,
validated by Zod as the real enforcement layer.

## Security

- **Passwords:** argon2id (`@node-rs/argon2`) only, via `src/lib/auth/password.ts`,
  OWASP baseline params. `bcryptjs` is installed as a contingency dependency, not
  wired up as a live fallback — if `@node-rs/argon2`'s native binding ever fails to
  resolve on a target platform, swap `password.ts` to `bcryptjs` deliberately
  (cost 12) rather than leaving silent dual-path logic in place.
- **Sessions:** DB-backed (`sessions` table), 32-byte random token in an
  httpOnly/Secure/SameSite=Lax cookie, SHA-256 hash stored server-side. Capped at 5
  sessions/user (evict oldest on new login).
- **CSRF:** Route Handlers get *no* automatic CSRF protection in Next.js (that's
  Server-Actions-only). `src/proxy.ts` explicitly checks Origin/Referer on every
  non-GET request, rejecting mismatches — including a missing/`null` Origin.
- **Security headers** set in `proxy.ts`: CSP, HSTS, `X-Content-Type-Options`,
  `Referrer-Policy`, restrictive `Permissions-Policy`, `X-Frame-Options: DENY`.
- **CSP is nonce-based** (`script-src 'self' 'nonce-<per-request>' 'strict-dynamic'`),
  following Next's own guide exactly (`node_modules/next/dist/docs/.../
  content-security-policy.md`) — a bare `script-src 'self'` blocks Next's own
  inline hydration scripts and breaks the app. This requires every route to be
  dynamically rendered (nonces are per-request), enforced via
  `export const dynamic = "force-dynamic"` on the root layout — an acceptable
  tradeoff since every route here is session-gated or auth-form-driven anyway,
  nothing benefits from static optimization. `style-src` keeps `'unsafe-inline'`
  in both dev and prod as a deliberate, narrow exception: Radix UI (our
  component base) positions popovers/dialogs via direct `element.style.*`
  mutations, which have no practical nonce mechanism — inline-style injection
  is a materially smaller XSS surface than inline-script, which stays
  nonce-only. If you add a new external script/style source (analytics, a
  third-party widget), update `buildCspHeader()` in `proxy.ts` explicitly —
  don't loosen `script-src` back to `'unsafe-inline'` to make it "just work."
  Next only auto-nonces scripts it injects itself — a third-party library that
  injects its own inline script (e.g. `next-themes`' theme-flash-prevention
  script) needs the nonce threaded through manually: read it via
  `(await headers()).get("x-nonce")` in a Server Component and pass it as that
  library's `nonce` prop (see `src/app/layout.tsx`). If you add another
  library that injects inline scripts, check for the same pattern before
  assuming it "just doesn't work" under this CSP.
- **Rate limiting / cost caps (Upstash):** sliding-window per IP+email on auth
  endpoints; every Gemini-calling endpoint gets a per-user rate limit AND a hard
  cost-cap counter checked *before* the call fires. All Gemini calls funnel through
  `src/lib/gemini/client.ts`.
- **IDOR — structural, not conventional:** every owned-row access goes through
  `src/lib/db/repositories/*.ts` functions with the `WHERE userId = ...` clause
  baked into the signature. A raw `db.select()...where(eq(table.id, id))` on a
  user-owned table directly in a route handler is a code-review red flag.
- **Secrets:** `GEMINI_API_KEY` behind `import 'server-only'` at the top of
  `lib/gemini/client.ts`.
- **Account deletion:** soft-delete (`deletedAt` + 30-day grace period), password
  re-confirmation required — the CASCADE blast radius spans every table.

## Streak logic (Recovery First)

A day counts as **active** if it has ≥1 row in `dailyTaskCompletions`, `healthLogs`,
or `journalEntries` for that date. A day with **zero scheduled tasks** (an AI-planned
rest day) is excluded from the calculation entirely — neither a hit nor a miss.
Walking backward from the most recent active day, a single isolated inactive day is
forgiven (`MAX_GRACE_MISSES = 1`, a named constant); two consecutive misses ends the
streak. "Day 1" is each user's own `userProfiles.createdAt`, not a shared date. The
UI never says "streak broken" — it says "resume from here."

## Plan generation

Chunked — 7 days at a time, not all 180 up front. First batch generates at
onboarding completion; the next batch auto-triggers as the user nears the end of
their generated days, informed by accumulated `dailyAiAnalysis`. A concurrency guard
(`planGenerationBatches` partial-unique index + app-level check) prevents a
double-click from firing two overlapping generations. Failed batches fall back to
safe generic tasks rather than an empty Today's Page.

## Daily rollover

A Vercel Cron hits `/api/cron/daily-rollover` (shared-secret header) on a **fixed
UTC-day boundary for all users** — simplest for v1, a documented tradeoff (non-UTC
users may see rollover land at an odd local hour).

## Known risks (see plan for full list)

- Rate limiting requires Upstash as a new stack piece — not optional given
  multi-user + external LLM calls on a public URL.
- The onboarding avatar is 2.5D Rive, not literal 3D — a deliberate call, not a
  scope cut (see Stack section above).
- Native bindings (`@libsql/client`, `@node-rs/argon2`) must be verified on a real
  Vercel Linux deploy — dev is Windows, prod is Linux.
