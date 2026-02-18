import { v } from "convex/values";

import { convertQuantity, type Unit } from "../shared/units";
import { mutation, query } from "./_generated/server";
import { unitValidator } from "./lib/validators";

export const listByDishIdsWithIngredient = query({
  args: { dishIds: v.array(v.id("dishes")) },
  handler: async (ctx, args) => {
    const result: Record<
      string,
      Array<{
        quantity: number;
        unit: string;
        ingredient: {
          name: string;
          slug: string;
          category: string;
        } | null;
      }>
    > = {};
    for (const dishId of args.dishIds) {
      const relations = await ctx.db
        .query("dishIngredients")
        .withIndex("by_dish", (q) => q.eq("dishId", dishId))
        .collect();
      const items = [];
      for (const relation of relations) {
        const ingredient = await ctx.db.get(relation.ingredientId);
        items.push({
          quantity: relation.quantity,
          unit: relation.unit,
          ingredient: ingredient
            ? {
                name: ingredient.name,
                slug: ingredient.slug,
                category: ingredient.category,
              }
            : null,
        });
      }
      result[dishId] = items;
    }
    return result;
  },
});

export const listByDishWithIngredient = query({
  args: { dishId: v.id("dishes") },
  handler: async (ctx, args) => {
    const relations = await ctx.db
      .query("dishIngredients")
      .withIndex("by_dish", (q) => q.eq("dishId", args.dishId))
      .collect();

    const result = [];
    for (const relation of relations) {
      const ingredient = await ctx.db.get(relation.ingredientId);
      result.push({
        relationId: relation._id,
        dishId: relation.dishId,
        ingredientId: relation.ingredientId,
        quantity: relation.quantity,
        unit: relation.unit,
        ingredient,
      });
    }

    return result;
  },
});

export const deleteAllForDish = mutation({
  args: { dishId: v.id("dishes") },
  handler: async (ctx, args) => {
    const relations = await ctx.db
      .query("dishIngredients")
      .withIndex("by_dish", (q) => q.eq("dishId", args.dishId))
      .collect();
    for (const relation of relations) {
      await ctx.db.delete(relation._id);
    }
    return { deleted: relations.length };
  },
});

export const upsert = mutation({
  args: {
    dishId: v.id("dishes"),
    ingredientId: v.id("ingredients"),
    quantity: v.number(),
    unit: unitValidator,
  },
  handler: async (ctx, args) => {
    const ingredient = await ctx.db.get(args.ingredientId);
    if (!ingredient) {
      throw new Error(`Ingredient not found: ${args.ingredientId}`);
    }

    const canonicalUnit: Unit | undefined = ingredient.canonicalUnit;
    if (!canonicalUnit) {
      await ctx.db.patch(ingredient._id, { canonicalUnit: args.unit });
    }

    const targetUnit: Unit = canonicalUnit ?? args.unit;
    let quantity = args.quantity;

    if (args.unit !== targetUnit) {
      const conversion = convertQuantity({
        quantity: args.quantity,
        fromUnit: args.unit,
        toUnit: targetUnit,
        conversions: {
          gramsPerUnit: ingredient.gramsPerUnit,
          gramsPerMl: ingredient.gramsPerMl,
        },
      });

      if (!conversion.ok) {
        const dish = await ctx.db.get(args.dishId);
        const dishName = dish ? dish.nameOriginal : String(args.dishId);
        throw new Error(
          [
            "Unit mismatch for ingredient mapping.",
            `Dish: ${dishName}`,
            `Ingredient: ${ingredient.name} [${ingredient.slug}]`,
            `Incoming: ${args.quantity} ${args.unit}`,
            `Expected canonicalUnit: ${targetUnit}`,
            `Conversion failed: ${conversion.reason}`,
            "Fix by re-bootstrapping the dish with the canonical unit, or set conversions via `ingredients:setConversions`.",
          ].join("\n"),
        );
      }

      quantity = conversion.quantity;
    }

    const existing = await ctx.db
      .query("dishIngredients")
      .withIndex("by_dish_ingredient", (q) =>
        q.eq("dishId", args.dishId).eq("ingredientId", args.ingredientId),
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        quantity,
        unit: targetUnit,
      });
      return { relationId: existing._id, created: false };
    }

    const relationId = await ctx.db.insert("dishIngredients", {
      dishId: args.dishId,
      ingredientId: args.ingredientId,
      quantity,
      unit: targetUnit,
    });
    return { relationId, created: true };
  },
});
