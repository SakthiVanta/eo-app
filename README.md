# EO — Engineer OS

A multi-user, AI-generated personal development platform. Users sign up, go through
a Gemini-driven onboarding interview to define any goal (career, fitness, a skill —
anything), and get a day-by-day plan generated in weekly chunks, adapted as they go.

Full product spec: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## Stack

- **Next.js 16** (App Router, TypeScript, Turbopack), **Tailwind CSS v4**
- **shadcn/ui** (Radix base) for all UI components — see [Working with UI components](#working-with-ui-components)
- **Drizzle ORM** + **Turso (libSQL)** — dev uses a local `.db` file (embedded replica), prod connects directly to the remote DB
- **Gemini** (Flash-Lite) for the onboarding interview, plan generation, MCQ/reflection grading, and daily analysis
- **Upstash Redis** for rate limiting and per-user AI cost caps
- **Rive** for the animated onboarding character
- **pnpm** for everything — installs, scripts, lockfile

## Getting started

```bash
pnpm install
cp .env.example .env.local   # fill in TURSO_*, GEMINI_API_KEY, etc.
pnpm db:generate             # generate SQL migrations from db/schema.ts
pnpm db:migrate              # apply migrations
pnpm db:seed                 # create the admin account + placeholder curriculum
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | Does |
|---|---|
| `pnpm dev` | Start the dev server (Turbopack) |
| `pnpm build` / `pnpm start` | Production build / run |
| `pnpm lint` / `pnpm typecheck` | ESLint / `tsc --noEmit` |
| `pnpm test` / `pnpm test:watch` | Vitest (unit tests) |
| `pnpm db:generate` | Generate Drizzle migrations from `src/db/schema.ts` |
| `pnpm db:migrate` | Apply migrations |
| `pnpm db:studio` | Drizzle Studio (inspect the DB) |
| `pnpm db:seed` | Run `scripts/seed.ts` |

### Windows / corepack note

If `pnpm dlx` or `pnpm install` fails with a corepack `Cannot find matching keyid`
error, it's a stale-signature-key bug in corepack, not a project issue. Workaround
(already applied on this machine via `setx`): set `COREPACK_INTEGRITY_KEYS=0`.

## Working with UI components

**Don't hand-write components that shadcn/ui already provides.** Add them via the CLI
so they stay consistent and up to date:

```bash
npx shadcn@latest add <component>
```

Installed components live in `src/components/ui/` — treat them as owned source (you
can edit them), but always start from the CLI-generated version rather than writing
one from scratch. Icons come from `lucide-react`, forms from `react-hook-form` +
`@hookform/resolvers/zod`, toasts from `sonner`.

## Project structure

```
src/
  app/                 # routes: (auth)/, (app)/, api/**
  components/ui/        # shadcn/ui components (generated, not hand-written)
  db/                  # Drizzle schema, client, migrations
  lib/
    auth/              # session signing/verification
    gemini/            # Gemini client wrapper (rate-limited, Zod-validated)
    curriculum/        # onboarding→plan generation
    db/repositories/   # ownership-scoped data access (the IDOR boundary)
    validation/        # Zod schemas per module
scripts/
  seed.ts              # admin account + placeholder curriculum
docs/
  ARCHITECTURE.md       # full spec: schema, security, avatar decision, risks
```

## Testing & docs policy

- Business-rule logic (streak calculation, day-number math, XP idempotency) gets unit
  tests in Vitest alongside the module it tests (`*.test.ts`).
- `docs/ARCHITECTURE.md` is the source of truth for schema/security/architecture
  decisions — update it in the same change that changes the decision, not after.
