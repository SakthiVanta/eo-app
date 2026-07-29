@AGENTS.md

# EO — instructions for AI coding agents

Read this before touching code, whether you're continuing an existing session or a
fresh clone. This file (plus `docs/ARCHITECTURE.md`) is the whole onboarding for an
agent with zero memory of prior sessions — if it's stale, the next agent (you, in a
week, or a teammate's Claude) will make wrong decisions confidently. Treat it as part
of the deliverable, not a side note.

## The standing rule: docs update in the same change, not after

If your change does any of the following, update the listed doc **in the same
change**, before you consider the task done:

| You changed... | Update... |
|---|---|
| A dependency (added/removed/swapped a library) | This file's "Stack & conventions" section + `README.md` if it affects setup |
| The DB schema, an index/constraint, a security decision | `docs/ARCHITECTURE.md` |
| Added a new route group / module (e.g. a new `app/(app)/whatever` section) | "Folder structure" below + a one-line mention in `README.md` if it's user-facing |
| Established a new pattern (e.g. "MCQ grading always does X") | The relevant section below |

Don't defer this to "a follow-up commit" — a doc that's wrong for one commit is a doc
an agent will read and trust before you get to the follow-up. If you're not sure
whether something is doc-worthy, ask: "would a fresh clone + a fresh agent get this
wrong without being told?" If yes, write it down here.

## Stack & conventions (the load-bearing ones)

- **pnpm only.** Never `npm install` / `npx` for anything that has a pnpm
  equivalent (`pnpm dlx` instead of `npx`, except where noted in README's corepack
  workaround). A stray `package-lock.json` showing up means someone used npm —
  delete it, re-run `pnpm install`.
- **UI components come from shadcn/ui via the CLI — never hand-write a component
  shadcn already provides.** `npx shadcn@latest add <name>`, then use it from
  `src/components/ui/`. If you need something shadcn doesn't have, check the shadcn
  registry / Radix primitives first before writing raw JSX + Tailwind from scratch.
  This keeps every screen visually and behaviorally consistent instead of each
  agent session inventing its own button/dialog/checkbox.
- **Theming is token-based — never hardcode a color.** Primary/accent/semantic
  colors live as CSS variables in `src/app/globals.css` (set up by shadcn init,
  Tailwind v4 `@theme inline` pattern). Use the Tailwind classes that resolve to
  those tokens (`bg-primary`, `text-muted-foreground`, etc.), not literal hex
  values. If a color needs to change, change the token once — every component
  using it updates. An agent asked to "fix the calendar UI" should reach for
  existing tokens/components, not invent a new palette inline.
- **Icons:** `lucide-react`. **Forms:** `react-hook-form` + `@hookform/resolvers/zod`
  with a Zod schema from `src/lib/validation/`. **Toasts:** `sonner`.
- **Data access is repository-pattern only.** Every owned-row read/write goes
  through `src/lib/db/repositories/*.ts`, where the `WHERE userId = ...` clause is
  baked into the function signature. Never write `db.select()...where(eq(table.id,
  id))` directly in a route handler on a user-owned table — that's the multi-tenant
  data-leak bug class this pattern exists to prevent. See `docs/ARCHITECTURE.md`
  ("Security") for why.
- **All primary keys are ULID (text), not autoincrement integers.** Use the `id()`
  helper at the top of `src/db/schema.ts` for any new table.
- **Timestamps** are `integer(..., {mode:'timestamp_ms'})`, never ISO text.
  **Booleans** are `integer(..., {mode:'boolean'})`.
- **Gemini calls only through `src/lib/gemini/client.ts`** (rate-limit check → cost
  cap check → schema-constrained call → Zod-validate the response anyway → record
  usage). Never call the Gemini SDK directly from a route handler.
- **`import "server-only"` is reserved for `src/lib/gemini/client.ts`** (the
  API-key holder) — not the db/repository/auth layer, which is intentionally
  shared with standalone scripts (`scripts/seed.ts`) that run outside Next's
  bundler via `tsx` and can't satisfy that guard. Don't add `server-only` to a
  file a script needs to import; if you're not sure, check whether `scripts/`
  imports it transitively first.
- **Testing:** business-rule logic (streak math, day-number math, XP idempotency,
  anything with an edge case worth naming) gets a colocated `*.test.ts` in Vitest.
  UI components don't need exhaustive tests, but a non-trivial interaction (the
  onboarding follow-up flow, MCQ grading state) should have one.

## Folder structure

```
src/
  app/
    (auth)/            # /login, /signup — unauthenticated routes
    (app)/              # everything behind the session gate — shares a nav shell
    api/                # Route Handlers — the entire backend, grouped by module
  components/ui/         # shadcn/ui components — generated via CLI, not hand-written
  db/
    schema.ts            # Drizzle schema — single source of truth for the data model
    index.ts             # connection singleton (dev embedded replica / prod HTTP-only)
    migrations/           # drizzle-kit generate output — commit these
  lib/
    auth/                 # session sign/verify, password hashing
    gemini/                # the one allowed entry point for Gemini calls
    curriculum/             # onboarding → plan generation, seed data helpers
    db/repositories/         # ownership-scoped data access — the IDOR boundary
    validation/               # Zod schemas, one file per module
    *.ts                       # streak.ts, day.ts, xp.ts — pure business-rule functions
scripts/
  seed.ts                # admin account + placeholder curriculum
docs/
  ARCHITECTURE.md         # schema / security / architecture decisions — keep current
```

`proxy.ts` (project root, next to `src/`) is the single auth/CSRF/security-header
gate — Next.js 16 renamed `middleware.ts` to this; see `AGENTS.md` (imported above)
for why you should read `node_modules/next/dist/docs/` before assuming anything
about Next.js APIs from training data. This project shipped after that rename.

## Specialist agents & the approval gate

This repo has project-scoped subagents in `.claude/agents/` and workflows in
`.claude/skills/` — use them, don't work around them:

- **`db-architect`** — review before any `src/db/schema.ts` change is applied.
- **`security-reviewer`** — the approval gate for anything touching auth, sessions,
  user-owned data access, or Gemini calls. Nothing in those areas is "done" until
  this agent (or the `ship` skill, which calls it) returns APPROVED.
- **`backend-engineer`** — routes, repositories, Gemini-calling logic.
- **`ui-engineer`** — pages/components; enforces shadcn-only, token-based theming.
- **`/ship`** (skill) — run before telling the user a feature is complete. Routes the
  diff to the relevant reviewer(s) above and reports a clear ship/no-ship verdict.
  Treat "the code runs" as necessary, not sufficient — this is the difference
  between a finished feature and one that merely compiles.
- **`/new-module`** (skill) — full-stack scaffold for a brand-new module
  (schema → repository → validation → routes → UI), each layer built or checked by
  the specialist that owns it, ending in `/ship`.

If a task is small (a one-line fix), you don't need the full ceremony — but if it
touches auth, user data access, or the schema, run it past the relevant reviewer
anyway. That's exactly the kind of "small" change that causes real incidents.

## Where the deep detail lives

- **Schema, indexes, cascade behavior, connection strategy, security hardening,
  streak logic, plan-generation strategy:** `docs/ARCHITECTURE.md`.
- **Setup, scripts, testing policy:** `README.md`.
- Don't duplicate detail across files — this file is "what to do and where," the
  other two are "why and exactly how." If you find yourself writing the same fact
  in two places, that's a sign one of them is about to go stale.
