import { v } from "convex/values";

import { mutation } from "./_generated/server";
import { unitValidator } from "./lib/validators";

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
