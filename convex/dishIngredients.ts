import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { unitValidator } from "./lib/validators";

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
    const existing = await ctx.db
      .query("dishIngredients")
      .withIndex("by_dish_ingredient", (q) =>
        q.eq("dishId", args.dishId).eq("ingredientId", args.ingredientId),
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        quantity: args.quantity,
        unit: args.unit,
      });
      return { relationId: existing._id, created: false };
    }

    const relationId = await ctx.db.insert("dishIngredients", args);
    return { relationId, created: true };
  },
});
