# NutriPlan

NutriPlan is a Next.js app with a Convex-backed CLI/data layer for meal planning workflows.

## Current status

Phase 1, Phase 2, Phase 3, Phase 4, Phase 5, and Phase 6 are implemented:
- Core tables and indexes are defined in `/Users/santi/Documents/projects/nutriplan/convex/schema.ts`.
- Idempotent upserts exist for dishes, ingredients, rules, and imports.
- Dish-to-ingredient links are deduplicated by composite index (`dishId`, `ingredientId`).
- `cli/ingest.ts` is available for image diet ingestion with OCR + LLM parsing + schema validation.
- Re-ingestion is idempotent via `importKey` checks and plan upsert-by-source behavior.
- `cli/bootstrap.ts` is available for dish-to-ingredients/macros enrichment from LLM output.
- `cli/generate.ts` is available for weekly plan generation from mapped dishes and active rules.
- `cli/shopping.ts` is available for shopping list aggregation from the active weekly plan.
- `cli/list.ts` is available for inspection and health checks (`dishes`, `plans`, `rules`, `ingredients`, `stats`).

## Requirements

- Node.js 20+
- `pnpm` 10+
- Convex account/project (required for `convex dev` / remote codegen)

## Setup

```bash
pnpm install
```

Configure `.env.local` (see `.env.example`) with:
- `CONVEX_URL`
- `OCR_PROVIDER=mistral` + `MISTRAL_API_KEY`
- `LLM_PROVIDER=vercel_ai_gateway` + `AI_GATEWAY_API_KEY` + `LLM_MODEL`
- `NUTRIPLAN_TZ`

## Available scripts

- `pnpm dev`: run Next.js dev server.
- `pnpm build`: build Next.js app.
- `pnpm start`: start production app.
- `pnpm lint`: run Biome checks.
- `pnpm format`: format code with Biome.
- `pnpm typecheck`: run TypeScript type checks.
- `pnpm test`: run Vitest tests.
- `pnpm convex:dev`: run Convex dev workflow.
- `pnpm convex:codegen`: run Convex codegen (requires configured `CONVEX_DEPLOYMENT`).
- `pnpm cli:ingest -- <image-path> [flags]`: ingest diet image.
- `pnpm cli:bootstrap -- [flags]`: enrich dishes with ingredients and macros.
- `pnpm cli:generate -- [flags]`: generate and persist active weekly plan.
- `pnpm cli:shopping -- [flags]`: aggregate shopping list from active plan.
- `pnpm cli:list -- <resource> [flags]`: inspect DB entities and health metrics.

## Phase 2 ingest usage

Dry-run:

```bash
pnpm cli:ingest -- data/diets/dieta-01.jpg --dry-run
```

Write mode:

```bash
pnpm cli:ingest -- data/diets/dieta-01.jpg --yes
```

Supported flags:
- `--dry-run` do not write to DB.
- `--yes` skip confirmation prompt.
- `--force` re-ingest even when `importKey` already exists.
- `--store-raw` persist raw OCR/LLM payloads in `imports`.
- `--prompt-version v1` include prompt version in the `importKey`.
- `--max-retries 2` max LLM retries on invalid JSON/schema output.

## Phase 3 bootstrap usage

Default (`--unmapped`) mode:

```bash
pnpm cli:bootstrap -- --unmapped
```

Single dish mode:

```bash
pnpm cli:bootstrap -- --dish "Hamburguesas de ternera a la plancha con champinones"
```

Supported flags:
- `--unmapped` process only dishes without `dishIngredients` (default behavior).
- `--dish "<name>"` process only one dish by slug/name.
- `--max N` limit number of dishes processed.
- `--yes` skip confirmation prompt.
- `--edit` allow inline JSON replacement before saving each dish.
- `--max-retries 2` max LLM retries on invalid JSON/schema output.

## Phase 4 generate usage

Example:

```bash
pnpm cli:generate -- --days 5 --people 1 --goal maintain --variety conservative --week-start 2026-02-10
```

Supported flags:
- `--days N` number of planned days (1-14).
- `--people N` people count for planning metadata.
- `--goal maintain|cut|bulk` planning goal.
- `--variety conservative|balanced|aggressive` repetition pressure.
- `--week-start YYYY-MM-DD` required ISO start date.
- `--allow-unmapped` include dishes without mapped ingredients.
- `--exclude-ingredient "<name>"` filter out dishes containing that ingredient slug.
- `--yes` skip confirmation prompt.

## Phase 5 shopping usage

Basic:

```bash
pnpm cli:shopping -- --people 1
```

Export + clipboard:

```bash
pnpm cli:shopping -- --people 2 --export --copy
```

Supported flags:
- `--people N` scale ingredient totals for N people (default 1).
- `--export` print plain-text shopping list.
- `--copy` copy exported list to clipboard (`pbcopy` on macOS, `clip` on Windows, `xclip` on Linux when available).
- `--round grams=5,ml=10` configure rounding steps before unit conversion.

## Phase 6 list usage

Examples:

```bash
pnpm cli:list -- dishes
pnpm cli:list -- dishes --unmapped
pnpm cli:list -- plans
pnpm cli:list -- rules
pnpm cli:list -- ingredients
pnpm cli:list -- stats
```

Supported flags:
- `--limit N` limit returned rows for `dishes|plans|rules|ingredients` (default 20).
- `--unmapped` only valid for `dishes`; shows dishes without ingredient mappings.

## Phase 1 verification

Run:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Tests include explicit checks for:
- dish upsert (no duplicate records by slug)
- dish-ingredient upsert (no duplicate relations by composite key)
- ingest payload schema validation
- day/meal expansion to plan entries
- bootstrap payload schema validation (units/categories/macros contract)
- weekly plan generation completeness + hard-rule filtering behavior
- shopping aggregation correctness (sum, rounding, unit conversion, missing-mapping detection)
- list command parsing for resource/flags validation
