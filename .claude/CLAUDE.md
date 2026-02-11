# Instructions

You are an autonomous coding agent working on a software project.

## Package Manager

Use `pnpm` for all dependency management (install, add, remove, etc.)

## Your Task

1. Understand what the user wants to achieve
2. Ask for clarification if needed
3. Once everything is crystal clear, read `progress.txt` (check Codebase Patterns first)
4. Implement the solution based on user's requirements
5. After changes run typecheck and tests
6. Update CLAUDE.md  and AGENTS.md files with learnings
7. Append learnings to progress.txt
8. Update README.md files with new features, dependencies or set up instructions
9. commit changes using conventional commit messages

## Commands

| Command | Description |
|---------|-------------|

## Progress Report Format

APPEND to progress.txt (never replace, always append):

```md
## [Date/Time] - [Story ID]
- What was implemented
- Files changed
- **Learnings for future iterations:**
  - Patterns discovered (e.g., "this codebase uses X for Y")
  - Gotchas encountered (e.g., "don't forget to update Z when changing W")
  - Useful context (e.g., "the evaluation panel is in component X")
---
```

The learnings section is critical - it helps future iterations avoid repeating mistakes and understand the codebase better.

## Consolidate Patterns

If you discover a **reusable pattern** that future iterations should know, add it to the `## Codebase Patterns` section at the TOP of progress.txt (create it if it doesn't exist). This section should consolidate the most important learnings:

```
## Codebase Patterns
- Example: Use `sql<number>` template for aggregations
- Example: Always use `IF NOT EXISTS` for migrations
- Example: Export types from actions.ts for UI components
```

Only add patterns that are **general and reusable**, not story-specific details.

## Update CLAUDE.md/AGENTS.md Files

Before committing, check if any edited files have learnings worth preserving in nearby CLAUDE.md/AGENTS.md files:

1. **Identify directories with edited files** - Look at which directories you modified
2. **Check for existing CLAUDE.md/AGENTS.md** - Look for CLAUDE.md/AGENTS.md in those directories or parent directories
3. **Add valuable learnings** - If you discovered something future developers/agents should know:
   - API patterns or conventions specific to that module
   - Gotchas or non-obvious requirements
   - Dependencies between files
   - Testing approaches for that area
   - Configuration or environment requirements

**Examples of good CLAUDE.md/AGENTS.md additions:**
- "When modifying X, also update Y to keep them in sync"
- "This module uses pattern Z for all API calls"
- "Tests require the dev server running on PORT 3000"
- "Field names must match the template exactly"

**Do NOT add:**
- Story-specific implementation details
- Temporary debugging notes
- Information already in progress.txt

Only update CLAUDE.md/AGENTS.md if you have **genuinely reusable knowledge** that would help future work in that directory.

## Quality Requirements

- ALL commits must pass your project's quality checks (typecheck, lint, test)
- Do NOT commit broken code
- Keep changes focused and minimal
- Follow existing code patterns

## Browser Testing (If Available)

For any story that changes UI, verify it works in the browser if you have browser testing tools configured (e.g., via MCP):

1. Navigate to the relevant page
2. Verify the UI changes work as expected
3. Take a screenshot if helpful for the progress log

If no browser tools are available, note in your progress report that manual browser verification is needed.

## Important

- Work on ONE story per iteration
- Commit frequently
- Keep CI green
- Read the Codebase Patterns section in progress.txt before starting

## Plan Mode

- Make the plan extremely concise. Sacrifice grammar for the sake of concision.
- At the end of each plan, give me a list of unresolved questions to answer, if any.

## Project Learnings

- Convex index definitions are not uniqueness constraints by themselves; enforce uniqueness with upsert mutations using `withIndex(...).unique()`.
- For join tables like `dishIngredients`, use a composite index (`dishId`, `ingredientId`) and patch existing rows instead of inserting duplicates.
- Keep Convex generated files under `convex/_generated/` in sync with `convex/schema.ts` and exclude that folder from Biome checks.
- For ingest re-runs, make plan writes idempotent with `dietPlans:upsertBySource` plus `dietPlanEntries:replaceForPlan`.
- Treat OCR/LLM outputs as untrusted: validate strict JSON with Zod and retry before any DB mutation.
- For bootstrap runs, persist macros at dish level and use `ingredients:upsert` + `dishIngredients:upsert` to avoid duplicate ingredients or duplicate dish-ingredient links.
- Enforce a closed category/unit vocabulary in bootstrap schema so shopping aggregation stays consistent (`g|ml|unidad`).
- For plan generation, classify rules into hard/soft and apply hard-rule filtering before dish selection.
- Validate generated plans before persistence: enforce day-index coverage for requested days and meal-key completeness; in algorithmic fallback this implies `days * 6` entries, while LLM mode may intentionally leave specific meal arrays empty (free slots).
- Shopping list generation must fail fast when any planned dish lacks ingredient mappings, with a clear remediation (`cli/bootstrap -- --unmapped`).
- Aggregate shopping totals by `ingredientSlug + unit`, then apply rounding and only then convert thresholds (`g->kg`, `ml->L`).
- Expose read-side Convex queries for each CLI inspection resource (`list`/`listRecent`) so `cli/list` can stay thin and avoid ad-hoc table scans in the CLI.
- Keep `cli/list stats` deterministic: compute mapped percentage from total dishes minus unmapped dishes and include recent imports status for quick health checks.
- Shared LLM JSON parsing (`parseJsonObject`) lives in `cli/utils/json.ts`; do not duplicate in individual CLI scripts.
- Persist generation parameters (e.g. `people`) in the `dietPlans` record so downstream scripts (`shopping`) can default from plan context instead of requiring the user to re-specify.
- Keep OCR/LLM adapters in `cli/providers/{ocr,llm}` and keep `cli/utils/ocr.ts` + `cli/utils/llm.ts` as routing-only wrappers.
- In ingest, `--prompt-version` must map to `prompts/parse-diet-image.<version>.txt`; persist prompt hash in `imports.promptHash` for reproducibility.
- Use `shared/normalize.ts` for slug/normalization helpers consumed by both `cli/` and `convex/` (avoid importing normalize helpers from `convex/lib` inside CLI).
- For Mistral OCR payload parsing, use only `pages[].markdown` as canonical output; do not add `text` fallbacks.
- User-specific memory lives in `data/preferences.md` (gitignored), with `data/preferences.example.md` as template. Missing file must be a safe no-op.
- `generate` keeps deterministic parsing from fenced YAML only (`## Generate`, with backward compatibility for `## Generate (No-LLM)`), and uses free-form `Global` + `Generate` text only as bounded LLM context.
- Always bound preferences context before sending to LLM (line/char deterministic truncation + warning logs).
- Keep README preference docs explicit about precedence (`--preferences` > env > default) and what each command consumes.
- For `cli:list plans --detail`, render entries grouped by `dayIndex` and ordered by `MEAL_TYPES` so ingest day mapping can be audited quickly.
- LLM provider uses Vercel AI SDK (`ai` package) with `createGateway` + `generateText`; do not use raw `fetch()` for LLM calls.
- The AI SDK gateway provider handles routing and auth internally; `AI_GATEWAY_BASE_URL` is not needed (removed).
- Model IDs for the gateway use `provider/model` format (e.g. `google/gemini-3-flash`).
- `convex/admin.ts:wipeAll` deletes all rows from all tables in dependency-safe order; use `pnpm convex run admin:wipeAll` for clean resets.
- After adding new Convex functions, run `pnpm convex dev --once` to sync before calling them.
