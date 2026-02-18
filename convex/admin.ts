import { v } from "convex/values";
import { convertQuantity, type Unit } from "../shared/units";
import { mutation } from "./_generated/server";
import {
  dishSeasonValidator,
  MEAL_TYPES,
  mealTypesValidator,
  normalizeMealTypes,
} from "./lib/dishMetadata";

const TABLES = [
  "dietPlanEntries",
  "dietPlans",
  "dishIngredients",
  "ingredients",
  "dishes",
  "rules",
  "imports",
] as const;

export const wipeAll = mutation({
  args: {},
  handler: async (ctx) => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      const docs = await ctx.db.query(table).collect();
      for (const doc of docs) {
        await ctx.db.delete(doc._id);
      }
      counts[table] = docs.length;
    }
    return counts;
  },
});

export const normalizeIngredientUnits = mutation({
  args: {
    dryRun: v.optional(v.boolean()),
    maxConflicts: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? true;
    const maxConflicts =
      args.maxConflicts && args.maxConflicts > 0 ? args.maxConflicts : 50;

    const allRelations = await ctx.db.query("dishIngredients").collect();
    const dishCache = new Map<string, { nameOriginal: string } | null>();

    const ingredientToRelations = new Map<string, typeof allRelations>();
    for (const rel of allRelations) {
      const key = String(rel.ingredientId);
      const list = ingredientToRelations.get(key);
      if (list) {
        list.push(rel);
      } else {
        ingredientToRelations.set(key, [rel]);
      }
    }

    let patchedIngredients = 0;
    let patchedRelations = 0;
    const conflicts: Array<{
      dishId: string;
      dishName: string;
      ingredientId: string;
      ingredientSlug: string;
      from: string;
      to: string;
      reason: string;
    }> = [];

    for (const relations of ingredientToRelations.values()) {
      const ingredientId = relations[0]?.ingredientId;
      if (!ingredientId) {
        continue;
      }
      const ingredient = await ctx.db.get(ingredientId);
      if (!ingredient) {
        continue;
      }

      const unitsCount = new Map<Unit, number>();
      for (const rel of relations) {
        const unit = rel.unit as Unit;
        unitsCount.set(unit, (unitsCount.get(unit) ?? 0) + 1);
      }

      let canonicalUnit: Unit | undefined = ingredient.canonicalUnit as
        | Unit
        | undefined;
      if (!canonicalUnit) {
        const sorted = [...unitsCount.entries()].sort((a, b) => b[1] - a[1]);
        canonicalUnit = sorted[0]?.[0];
        if (canonicalUnit && !dryRun) {
          await ctx.db.patch(ingredient._id, { canonicalUnit });
          patchedIngredients += 1;
        }
      }

      if (!canonicalUnit) {
        continue;
      }

      for (const rel of relations) {
        const fromUnit = rel.unit as Unit;
        if (fromUnit === canonicalUnit) {
          continue;
        }

        const conversion = convertQuantity({
          quantity: rel.quantity,
          fromUnit,
          toUnit: canonicalUnit,
          conversions: {
            gramsPerUnit: ingredient.gramsPerUnit,
            gramsPerMl: ingredient.gramsPerMl,
          },
        });

        if (!conversion.ok) {
          if (conflicts.length < maxConflicts) {
            const dishId = String(rel.dishId);
            const dish =
              dishCache.get(dishId) ?? (await ctx.db.get(rel.dishId));
            dishCache.set(dishId, dish);
            conflicts.push({
              dishId,
              dishName: dish ? dish.nameOriginal : dishId,
              ingredientId: String(rel.ingredientId),
              ingredientSlug: ingredient.slug,
              from: `${rel.quantity} ${fromUnit}`,
              to: canonicalUnit,
              reason: conversion.reason,
            });
          }
          continue;
        }

        if (!dryRun) {
          await ctx.db.patch(rel._id, {
            quantity: conversion.quantity,
            unit: canonicalUnit,
          });
          patchedRelations += 1;
        }
      }
    }

    return {
      dryRun,
      scannedRelations: allRelations.length,
      patchedIngredients,
      patchedRelations,
      conflictsCount: conflicts.length,
      conflicts,
    };
  },
});

export const backfillDishMetadataDefaults = mutation({
  args: {
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const dryRun = args.dryRun ?? true;
    const dishes = await ctx.db.query("dishes").collect();
    const mealTypeSet = new Set<string>(MEAL_TYPES);

    let patched = 0;
    for (const dish of dishes) {
      const rawMealTypes = (dish as { mealTypes?: unknown }).mealTypes;
      const normalizedMealTypes = Array.isArray(rawMealTypes)
        ? normalizeMealTypes(
            rawMealTypes.filter(
              (value): value is (typeof MEAL_TYPES)[number] =>
                typeof value === "string" && mealTypeSet.has(value),
            ),
          )
        : [];
      if (normalizedMealTypes.length > 0) {
        continue;
      }

      patched += 1;
      if (!dryRun) {
        await ctx.db.patch(dish._id, {
          mealTypes: [...MEAL_TYPES],
        });
      }
    }

    return {
      dryRun,
      scanned: dishes.length,
      patched,
    };
  },
});

export const bulkSetDishSeasons = mutation({
  args: {
    updates: v.array(
      v.object({
        dishId: v.id("dishes"),
        season: dishSeasonValidator,
      }),
    ),
  },
  handler: async (ctx, args) => {
    let patched = 0;
    for (const update of args.updates) {
      await ctx.db.patch(update.dishId, { season: update.season });
      patched += 1;
    }
    return { patched };
  },
});

export const bulkSetDishMetadata = mutation({
  args: {
    updates: v.array(
      v.object({
        dishId: v.id("dishes"),
        mealTypes: mealTypesValidator,
        season: v.optional(dishSeasonValidator),
      }),
    ),
  },
  handler: async (ctx, args) => {
    let patched = 0;

    for (const update of args.updates) {
      const normalizedMealTypes = normalizeMealTypes(update.mealTypes);
      if (normalizedMealTypes.length === 0) {
        throw new Error("bulkSetDishMetadata: mealTypes must be non-empty");
      }

      await ctx.db.patch(update.dishId, {
        mealTypes: normalizedMealTypes,
        ...(update.season ? { season: update.season } : {}),
      });
      patched += 1;
    }

    return { patched };
  },
});
