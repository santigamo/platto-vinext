# NutriPlan

NutriPlan is a Next.js app with a Convex-backed CLI/data layer for meal planning workflows.

## Current status

Phase 1 (Convex data model) is implemented:
- Core tables and indexes are defined in `/Users/santi/Documents/projects/nutriplan/convex/schema.ts`.
- Idempotent upserts exist for dishes, ingredients, rules, and imports.
- Dish-to-ingredient links are deduplicated by composite index (`dishId`, `ingredientId`).

## Requirements

- Node.js 20+
- `pnpm` 10+
- Convex account/project (required for `convex dev` / remote codegen)

## Setup

```bash
pnpm install
```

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

## Phase 1 verification

Run:

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Tests include explicit idempotency checks for:
- dish upsert (no duplicate records by slug)
- dish-ingredient upsert (no duplicate relations by composite key)

