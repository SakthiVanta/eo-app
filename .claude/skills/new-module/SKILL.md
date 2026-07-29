---
name: new-module
description: Scaffold a new feature module end-to-end (schema → repository → validation → API routes → UI) following EO's conventions, then run the ship approval gate before declaring it done. Use when adding a new module/section to the app (e.g. "add a habit tracker module"), not for small edits to an existing module.
argument-hint: <module name and short description>
---

# New module — full-stack scaffold with review

This is the assembly line for adding a new module to EO the way an established
production codebase would: each layer built by the specialist who owns it, reviewed
before the next layer builds on top of it, not one big undifferentiated pass.

The argument passed to this skill is the module name and a short description of
what it does (e.g. "habit-tracker — daily habit checklist separate from the AI
curriculum"). If no argument was given, ask the user for one before proceeding —
don't guess the shape of a module from nothing.

## Steps

1. **Read `docs/ARCHITECTURE.md` and `CLAUDE.md` first**, if you haven't already
   this session. Every step below assumes those conventions.

2. **Schema.** Design the table(s) for this module following the existing patterns
   in `src/db/schema.ts` (ULID `id()`, `userId` FK with cascade, `timestamp_ms`
   columns, uniqueness constraints for anything that shouldn't double-submit).
   Run it past **db-architect** before generating a migration. Once approved, run
   `pnpm db:generate` and read the resulting SQL.

3. **Repository.** Add `src/lib/db/repositories/<module>.ts` with ownership-scoped
   functions (`userId` baked into every signature) — this is what routes will call,
   never raw `db` queries on the new table.

4. **Validation.** Add `src/lib/validation/<module>.ts` with Zod schemas for every
   API input this module needs.

5. **API routes.** Build `src/app/api/<module>/**/route.ts` using the repository
   and validation layers from steps 3-4. Hand this (and the repository layer) to
   **backend-engineer** if the logic has any non-trivial business rules (idempotency,
   batched writes, anything touching XP or streaks).

6. **UI.** Build the page(s)/component(s) under `src/app/(app)/<module>/`. Hand this
   to **ui-engineer** — shadcn components only, token-based theming, no hand-rolled
   primitives.

7. **Run the `ship` skill** to get review approval (security-reviewer at minimum,
   since new API routes always touch that surface) before telling the user the
   module is done.

8. **Update docs** if not already covered by `ship`'s doc-sync check: add the module
   to the folder-structure/module list wherever it's documented (`README.md`'s
   project-structure block, `docs/ARCHITECTURE.md` if it introduces a new pattern).

## Notes

- Don't skip straight to writing UI + routes without the repository/validation
  layers "to save time" — that's exactly the shortcut that produces the IDOR and
  unvalidated-input bugs `security-reviewer` exists to catch, and it's slower net of
  the fix-it-after-review cycle, not faster.
- If the module needs Gemini (an AI-generated or AI-graded element), route every
  call through `src/lib/gemini/client.ts` — extend that wrapper if it doesn't yet
  support the call shape you need, don't call the SDK directly from the new module.
