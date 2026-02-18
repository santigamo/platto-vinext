## Architecture

- **convex/** - Backend: schema, mutations, queries (Convex)
- **cli/** - CLI scripts: ingest, bootstrap, generate, shopping, list
- **cli/providers/** - OCR and LLM adapters (`{ocr,llm}/`)
- **cli/utils/** - Shared CLI utilities (json, ocr, llm routing wrappers)
- **shared/** - Code shared between CLI, Convex, and web UI (normalize, generate*, shoppingAggregator, dishMetadata)
- **src/app/app/** - Web UI pages (Today, Plan, Shop, Generate) with app shell layout
- **data/** - User data, preferences (`preferences.md`, gitignored)
- **prompts/** - Prompt templates for ingest/generation

## Project Learnings

### Key Conventions

- Convex index definitions are not uniqueness constraints; enforce uniqueness with upsert mutations using `withIndex(...).unique()`.
- For join tables like `dishIngredients`, use a composite index (`dishId`, `ingredientId`) and patch existing rows instead of inserting duplicates.
- Keep Convex generated files under `convex/_generated/` in sync with `convex/schema.ts` and exclude that folder from Biome checks.
- After adding new Convex functions, run `pnpm convex dev --once` to sync before calling them.
- `convex/admin.ts:wipeAll` deletes all rows from all tables in dependency-safe order; use `pnpm convex run admin:wipeAll` for clean resets.
- Use `shared/normalize.ts` for slug/normalization helpers consumed by both `cli/` and `convex/` (avoid importing normalize helpers from `convex/lib` inside CLI).

### Ingest

- For ingest re-runs, make plan writes idempotent with `dietPlans:upsertBySource` plus `dietPlanEntries:replaceForPlan`.
- Treat OCR/LLM outputs as untrusted: validate strict JSON with Zod and retry before any DB mutation.
- `--prompt-version` must map to `prompts/parse-diet-image.<version>.txt`; persist prompt hash in `imports.promptHash` for reproducibility.
- For Mistral OCR payload parsing, use only `pages[].markdown` as canonical output; do not add `text` fallbacks.
- For per-item Convex preview/upsert calls in ingest, use bounded parallelism via `cli/utils/concurrency.ts` (`mapWithConcurrency`, default 5) instead of sequential loops.
- Tune ingest Convex per-item concurrency with env var `NUTRIPLAN_INGEST_CONCURRENCY` (keep default 5; lower to 3 if rate-limit/timeouts appear).

### Bootstrap

- Persist macros at dish level and use `ingredients:upsert` + `dishIngredients:upsert` to avoid duplicate ingredients or duplicate dish-ingredient links.
- Enforce a closed vocabulary for units (`g|ml|unidad`) and categories, and normalize bootstrap writes against `ingredients.canonicalUnit` (convert when metadata allows; otherwise fail with an actionable error).
- Bootstrap must also persist dish metadata (`mealTypes`, `season`) via `dishes:setMetadata`; if unsure, use explicit safe defaults (`mealTypes=MEAL_TYPES`, `season=any`).

### Generate

- Classify rules into hard/soft and apply hard-rule filtering before dish selection.
- Candidate dish selection should use dish metadata: fail fast if any dish lacks valid `mealTypes`, infer season from `--week-start`, and use deterministic shuffle+slice (never alphabetical truncation) before LLM context limiting.
- Validate generated plans before persistence: enforce day-index coverage for requested days and meal-key completeness; in algorithmic fallback this implies `days * 6` entries, while LLM mode may intentionally leave specific meal arrays empty (free slots).
- `generate` keeps deterministic parsing from fenced YAML only (`## Generate`, with backward compatibility for `## Generate (No-LLM)`), and uses free-form `Global` + `Generate` text only as bounded LLM context.
- For quality-sensitive plans, use a two-pass LLM flow (compose + review) and then apply deterministic post-enforcement for strict prefs like `freeSlots` and `requireProteinShakeDaily`.

### Shopping

- Shopping list generation must fail fast when any planned dish lacks ingredient mappings, with a clear remediation (`cli/bootstrap -- --unmapped`).
- Aggregate shopping totals by `ingredientSlug + unit`, but fail fast if the same `ingredientSlug` appears with multiple units (data inconsistency). Then apply rounding and only then convert thresholds (`g->kg`, `ml->L`).

### List / Stats

- Expose read-side Convex queries for each CLI inspection resource (`list`/`listRecent`) so `cli/list` can stay thin and avoid ad-hoc table scans in the CLI.
- Keep `cli/list stats` deterministic: compute mapped percentage from total dishes minus unmapped dishes and include recent imports status for quick health checks.
- For `cli:list plans --detail`, render entries grouped by `dayIndex` and ordered by `MEAL_TYPES` so ingest day mapping can be audited quickly.

### LLM Provider

- LLM provider uses Vercel AI SDK (`ai` package) with `generateText` and model ID strings directly (e.g. `google/gemini-3-flash`); no `createGateway` needed.
- The SDK reads `AI_GATEWAY_API_KEY` from env automatically; do not pass apiKey through app code.
- Keep OCR/LLM adapters in `cli/providers/{ocr,llm}` and keep `cli/utils/ocr.ts` + `cli/utils/llm.ts` as routing-only wrappers.

### Preferences

- User-specific memory lives in `data/preferences.md` (gitignored), with `data/preferences.example.md` as template. Missing file must be a safe no-op.
- Always bound preferences context before sending to LLM (line/char deterministic truncation + warning logs).
- Keep README preference docs explicit about precedence (`--preferences` > env > default) and what each command consumes.
- `Generate` YAML supports strict controls (`freeSlots`, `requireProteinShakeDaily`) in addition to `hard|soft|avoid|substitutions`; validate slot names against `MEAL_TYPES` and warn on invalid values.

### Shared Utilities

- Shared LLM JSON parsing (`parseJsonObject`) lives in `cli/utils/json.ts`; do not duplicate in individual CLI scripts.
- Persist generation parameters (e.g. `people`) in the `dietPlans` record so downstream scripts (`shopping`) can default from plan context instead of requiring the user to re-specify.
- Generate utilities (`generatePlanner`, `generateReview`, `generateSchemas`, `generateCandidates`) and `shoppingAggregator` live in `shared/` for use by both CLI and web UI.
- Display constants (`MEAL_LABELS`, `DAY_NAMES_ES`, `DAY_NAMES_SHORT_ES`) live in `shared/dishMetadata.ts`.

### Web UI

- App routes live under `src/app/app/` with a shared client layout (`layout.tsx`) providing top bar + bottom navigation.
- Bottom tabs use top green accent line + icon for active state; icons from `@hugeicons/core-free-icons`.
- Shared UI components: `Panel` (CVA compound in `ui/panel.tsx`), `EmptyState` (`ui/empty-state.tsx`), `MealCard` (domain component in `components/meal-card.tsx`).
- `getDayIndex` utility lives in `src/lib/date.ts` (shared between Today + Plan pages).
- Desktop layout uses `max-w-4xl mx-auto` content constraint; pages use responsive grid (`md:grid-cols-2`, `lg:grid-cols-3`).
- Shopping page persists checked items in `localStorage` keyed by `planId`.
- Generate page uses a Next.js server action that calls Vercel AI SDK `generateText` directly; reuses all shared generate utilities.
- Server actions can import Node.js CLI utilities (e.g. `cli/utils/preferences.ts`) since they run server-side.

### Auth

- Clerk provides UI auth: `ClerkProvider` wraps everything in root layout, `ConvexProviderWithClerk` + `useAuth` forwards tokens to Convex.
- Convex validates tokens via `convex/auth.config.ts` using `CLERK_JWT_ISSUER_DOMAIN` env var (set in Convex dashboard, not `.env.local`).
- Use Convex's `<Authenticated>`/`<Unauthenticated>` (not Clerk's `<SignedIn>`/`<SignedOut>`) to confirm backend token validation.
- `src/proxy.ts` (Next.js 16 renamed `middleware` → `proxy`) runs `clerkMiddleware()` on all non-static routes; all routes are public by default (protection is opt-in).
