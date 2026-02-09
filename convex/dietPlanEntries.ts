import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

export const listByPlan = query({
  args: { planId: v.id("dietPlans") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("dietPlanEntries")
      .withIndex("by_plan", (q) => q.eq("planId", args.planId))
      .collect();
  },
});

export const create = mutation({
  args: {
    planId: v.id("dietPlans"),
    dayIndex: v.number(),
    mealType: v.string(),
    dishId: v.id("dishes"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entryId = await ctx.db.insert("dietPlanEntries", args);
    return { entryId };
  },
});
