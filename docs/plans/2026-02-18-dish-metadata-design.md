# Dish Metadata (Meal Types + Season) for Smarter Plan Generation

Date: 2026-02-18

## Context

Today `cli/generate` truncates the candidate dish pool for LLM context (e.g. ~410 → 180). The current truncation is alphabetical by `slug`, which systematically excludes dishes later in the alphabet (t–z), reducing variety and relevance.

We want **more personalized weekly plans** with minimal complexity, specifically:

1) Better separation by **meal slot** (e.g. breakfast dishes stop competing with lunch/dinner).
2) Better separation by **season** (e.g. cold summer dishes like gazpacho vs hot winter dishes like soups/stews).

Dietary flags like vegan/gluten-free are explicitly **out of scope** for this iteration.

Note: This plan was originally written with a reference to `docs/hypothesis-dish-metadata.md`, but that file does not exist in this repo. Keep this plan self-contained.

## Goals (success criteria)

- Candidate selection becomes less biased than alphabetical truncation.
- LLM plans show improved variety across `MEAL_TYPES`.
- `generate` can avoid obviously wrong season dishes (verano dishes in invierno, and vice-versa), while still working when `season` is missing (treated as `any`).
- Enforce `mealTypes` everywhere (required) and fail/migrate early if data is missing (no backward-compat behavior).

## Non-goals (this iteration)

- Vegan / gluten / allergens modeling.
- Perfect seasonal classification; we prefer “safe defaults” (`any`) over forced guessing.

## Approach (chosen)

### Store explicit metadata on `dishes`

Add two metadata fields to the `dishes` table:

- `mealTypes: MealType[]` (required) where `MealType` is the existing 6-slot set:
  - `desayuno`, `almuerzo`, `post_almuerzo`, `comida`, `merienda`, `cena`
- `season?: "verano" | "invierno" | "any"` (optional)

Semantics:
- `mealTypes` is always present and **non-empty**.
  - “Any meal slot” is represented explicitly as `mealTypes = MEAL_TYPES` (all 6).
- Missing `season` means “any”.

### Capture metadata inside `cli/bootstrap` (no extra command)

We already call the LLM in bootstrap to get ingredients + macros. We extend that same LLM response to include `mealTypes` and `season` so bootstrap remains a single-pass per dish.

This keeps the system simple, avoids a new batch labeling command, and keeps dish enrichment “close to where dish semantics are discovered”.

## Data model changes

### Single source of truth for MEAL_TYPES

`MEAL_TYPES` currently lives in `cli/utils/schemas.ts`, but Convex must validate the exact same 6-literal vocabulary.

Move `MEAL_TYPES` (and `MealType`) to `shared/` (similar to `shared/normalize.ts`) so:
- CLI Zod schemas import the same list.
- Convex validators use the same list (expanded into literals).

### Convex schema (`convex/schema.ts`)

Extend `dishes` with:

- `mealTypes: v.array(v.union(...6 literals...))`
  - Required and must be non-empty. “Any meal” is stored as all 6 literals.
- `season: v.optional(v.union(v.literal("verano"), v.literal("invierno"), v.literal("any")))`

### Convex mutations (`convex/dishes.ts`)

#### 1) Ensure `dishes:upsert` always sets required mealTypes

Because dishes can be created via ingest/other flows before bootstrap runs, `mealTypes` cannot depend on bootstrap.

Update `dishes:upsert` insertion behavior so newly created dishes always get:
- `mealTypes: MEAL_TYPES` (explicit “any”)
- (optional) `season: "any"` if we decide to make it required later

This removes implicit missing-data states and makes downstream planning consistent.

#### 2) Add `dishes:setMetadata` mutation

Add `dishes:setMetadata` mutation:

- Args:
  - `dishId: v.id("dishes")`
  - `mealTypes: v.array(v.union(...6 literals...))` (validated; non-empty)
  - `season: v.optional(v.union(...))`
- Behavior:
  - `patch` dish with provided fields (only those present).
  - Normalize `mealTypes` before persisting:
    - Dedupe
    - Sort in fixed `MEAL_TYPES` order (deterministic storage)

Rationale:
- Keep macros (`setTotalMacros`) independent from metadata.
- Clear surface for future metadata extensions.

## CLI changes

### Bootstrap prompt (`prompts/bootstrap-dish.txt`)

Extend required JSON output shape to include:

```json
{
  "ingredients": [...],
  "totalMacros": { "calories": 0, "protein": 0, "carbs": 0, "fat": 0 },
  "mealTypes": ["desayuno", "merienda"],
  "season": "verano"
}
```

Constraints:
- `mealTypes`: required array, 1+ items, values must be from the 6-slot vocabulary.
  - If unsure, return all 6 meal types (explicit “any”).
- `season`: one of `verano|invierno|any`. Use `any` when unclear or year-round.
- No extra keys, no markdown.

### Bootstrap schema validation (`cli/utils/bootstrapSchemas.ts`)

Update Zod schema to parse and validate:

- `mealTypes: z.array(z.enum(MEAL_TYPES)).min(1)`
- `season: z.enum(["verano", "invierno", "any"])`

### Bootstrap retry behavior (`cli/bootstrap.ts`)

Bootstrap currently tells the model “Return ONLY JSON with ingredients and totalMacros.” Update that string so it matches the new required shape (ingredients + totalMacros + mealTypes + season) to reduce retries.

### Bootstrap persistence (`cli/bootstrap.ts`)

After existing persistence steps:

- Upsert ingredients
- Upsert dishIngredients
- `dishes.setTotalMacros`

Add:
- Call `dishes:setMetadata` with `mealTypes` + `season`.

Backfill behavior:
- No backward compatibility: existing dishes must be migrated (or DB wiped) so `mealTypes` exists everywhere.
- Recommended minimal migration: patch all existing dishes missing `mealTypes` to `MEAL_TYPES` (explicit “any”), then let bootstrap refine dish-by-dish over time.

### Generate candidate selection (`cli/generate.ts`)

#### 1) Add season inference from `--week-start`

Infer “target season” from the month:

- Nov–Mar → `invierno`
- May–Sep → `verano`
- Apr, Oct → “transition” (do not filter by season)

#### 2) Extend `dishes:listForPlanning`

Include `mealTypes` + `season` in each returned candidate dish.

#### 3) Apply season filter before LLM truncation

If target season is `invierno` or `verano`:
- Keep dish if `dish.season` is `undefined` or `"any"` or matches target season.

If transition:
- Do not filter.

#### 4) Replace alphabetical truncation with deterministic shuffle + slice

Instead of sorting by slug and slicing:

- Shuffle candidates in a deterministic way (seed = `weekStart|goal|variety|people`) and then slice `MAX_LLM_CANDIDATES`.
- This fully removes the current t–z bias with minimal code.

Optional (only if needed after observing results):
- Ensure at least `N` candidates per meal type by swap-in from the overflow.

#### 5) Prompt improvements

In the `CANDIDATE_DISHES` section, include `mealTypes` per dish (but not `season`, since seasonally-wrong dishes were already filtered).

Add instruction:
- “For each slot, prioritize candidates that declare that `mealType` in their `mealTypes`. Only use others when necessary.”

Optional token-optimization:
- Prefer a grouped section `CANDIDATES_BY_MEAL_TYPE` over repeating `mealTypes=[...]` on every row.
  - Example structure:
    - `CANDIDATES_BY_MEAL_TYPE` (mealType: slugs...)
    - `CANDIDATE_DETAILS` (slug | name | mapped | macros)

### Algorithmic planner (`--no-llm`)

Use metadata as a hard preference (since `mealTypes` exists everywhere):
- If any dish includes the current meal slot in `mealTypes`, choose only from those.
- If none exist for a slot, fail fast with a clear remediation (“bootstrap more dishes for this slot” or “mark some dishes as any by setting mealTypes=MEAL_TYPES”).

## Testing plan

### Unit tests

1) `cli/utils/bootstrapSchemas.test.ts`
   - Accepts valid `mealTypes` and `season`.
   - Rejects invalid values.
   - Rejects empty `mealTypes`.

2) `cli/generate` or helper module for season inference
   - Winter date → invierno, summer date → verano, Apr/Oct → transition.

3) Candidate truncation selection
   - Given a skewed slug distribution, output isn’t dependent on alphabetical prefixes.
   - Shuffle is deterministic for the same seed (same top-180).

## Guardrails

- In `dishes:listForPlanning`, fail fast if any dish has missing/invalid/empty `mealTypes` (should not happen after migration).
  - Error message should point to the remediation: run the migration/backfill or wipe DB.

## Rollout / adoption

1) Merge shared `MEAL_TYPES` + schema/mutations + CLI changes.
2) Run a one-time migration (or wipe DB) to ensure all existing dishes have `mealTypes` populated (at minimum `MEAL_TYPES`).
3) Backfill `season` for existing dishes dish-by-dish (see below).
4) Bootstrap dishes progressively to refine `mealTypes`/`season` going forward.
5) `generate` benefits immediately (no alphabetical bias + meal-slot guidance + season filter when available).

## Operational backfill (dish-by-dish, “real” seasons)

We want **every dish** to have an explicit season label so filtering works reliably.

### Target vocabulary

- `verano`: typically cold/light dishes strongly associated with warm months.
- `invierno`: typically hot/heavy dishes strongly associated with cold months.
- `any`: year-round (default when unclear).

### Rule of thumb (keep it safe)

- Prefer `any` unless there is a **strong seasonal signal**.
- If a dish is mainly “temperature-based”:
  - cold soups / gazpacho family → `verano`
  - stews / soups / broths / potajes → `invierno`
- If a dish is “ingredient-season-based”, use only high-confidence markers (e.g. *sandía/melón* → `verano`, *castañas* → `invierno`), otherwise `any`.

### How we execute it

We expose a small admin mutation to patch seasons in batches (e.g. 50 at a time) and run it iteratively, reviewing each dish’s `slug` + `nameOriginal` to assign `verano|invierno|any`.

This keeps the process:
- deterministic (explicit writes),
- auditable (dish-by-dish decisions),
- and low-risk (conservative defaults).

## Future extensions (later)

- Dietary flags (vegan, gluten-free, etc.) as additional optional metadata (either explicit fields or a structured `dietFlags` array).
- A batch re-label command (if bootstrap-only enrichment becomes too slow/expensive for backfill).
- Review-pass rules (max frequency per dish, no-repeat “principal dish”) and/or fuzzy slug matching for LLM typos (from hypothesis doc), as separate iterations.
