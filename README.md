# NutriPlan

NutriPlan is a Next.js app with a Convex-backed CLI/data layer for meal planning workflows.

## Current status

Phase 1, Phase 2, and Phase 3 are implemented:
- Core tables and indexes are defined in `/Users/santi/Documents/projects/nutriplan/convex/schema.ts`.
- Idempotent upserts exist for dishes, ingredients, rules, and imports.
- Dish-to-ingredient links are deduplicated by composite index (`dishId`, `ingredientId`).
- `cli/ingest.ts` is available for image diet ingestion with OCR + LLM parsing + schema validation.
- Re-ingestion is idempotent via `importKey` checks and plan upsert-by-source behavior.
- `cli/bootstrap.ts` is available for dish-to-ingredients/macros enrichment from LLM output.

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
