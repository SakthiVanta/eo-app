---
name: ship
description: Run the approval gate on the current changes before considering a task done — like a PR review at a real company. Routes the diff to the relevant specialist reviewer agents (security-reviewer always, db-architect if schema changed) and reports a clear ship/no-ship verdict with blocking findings. Use this before telling the user a feature is complete, not just when explicitly asked.
---

# Ship — approval gate

This project treats "the code runs" as necessary, not sufficient. Before you tell
the user a feature is done, run it through review the way a real production team
would — a second set of eyes (here, a specialized reviewer agent) checks it against
the project's actual standards in `CLAUDE.md` and `docs/ARCHITECTURE.md`, not just
"does it compile."

## Steps

1. **Scope the diff.** Run `git status` and `git diff` (or `git diff --stat` for a
   quick read) to see what changed since the last commit, or since the task started
   if nothing's committed yet. If this is a fresh, uncommitted feature, that's fine
   — review the working tree as-is.

2. **Decide which reviewers apply**, based on what changed:
   - `src/db/schema.ts` or anything in `src/db/migrations/` changed → run
     **db-architect**.
   - `src/app/api/**`, `proxy.ts`, `src/lib/auth/**`, `src/lib/gemini/**`, or
     `src/lib/db/repositories/**` changed → run **security-reviewer**. This is the
     common case — almost any backend change touches one of these.
   - `src/app/(app)/**`, `src/app/(auth)/**`, or `src/components/**` changed and
     it's a non-trivial UI change (new component, new page, not a copy tweak) →
     spot-check against `ui-engineer`'s checklist yourself; only spawn the agent for
     something substantial enough to be worth the review.
   - If nothing matches (docs-only change, config tweak), skip straight to step 4.

3. **Run the applicable reviewer agent(s)** via the Agent tool, in parallel if more
   than one applies. Give each reviewer enough context to actually review: what the
   change is for, which files changed, and point them at the diff. Do not
   pre-summarize the change as "fine" in the prompt — let them form their own
   verdict.

4. **Collect verdicts.**
   - If every reviewer that ran returned **APPROVED**: report to the user that the
     change is reviewed and ready, briefly noting what was checked.
   - If any reviewer returned **BLOCKED**: do not tell the user the task is done.
     Fix the blocking findings yourself (or hand them to the appropriate specialist
     agent — `backend-engineer` for a repository/route fix, `db-architect` for a
     schema fix), then re-run **only the reviewers whose findings you touched**
     before reporting done.
   - Notes/non-blocking findings from reviewers are worth surfacing to the user but
     don't block shipping.

5. **Confirm the doc-sync rule was followed** (`CLAUDE.md`'s standing rule): if the
   change added a dependency, changed the schema, or established a new pattern, the
   relevant doc should already be updated as part of the same change. If it isn't,
   update it now before reporting done — don't ship the code without the doc that
   describes it.

## What "done" means here

A feature isn't done when it runs. It's done when: it runs, the relevant
specialist(s) approved it, and the docs describing it are current. Report all three
explicitly when you tell the user something is finished — don't just say "done,"
say what was reviewed and what passed.
