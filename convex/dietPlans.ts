import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

export const getActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("dietPlans")
      .withIndex("by_active", (q) => q.eq("active", true))
      .first();
  },
});

export const create = mutation({
  args: {
    startDateISO: v.string(),
    tz: v.string(),
    source: v.string(),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const active = args.active ?? true;
    if (active) {
      const existingActive = await ctx.db
        .query("dietPlans")
        .withIndex("by_active", (q) => q.eq("active", true))
        .collect();

      for (const plan of existingActive) {
        await ctx.db.patch(plan._id, { active: false });
      }
    }

    const planId = await ctx.db.insert("dietPlans", {
      startDateISO: args.startDateISO,
      tz: args.tz,
      source: args.source,
      active,
      createdAt: Date.now(),
    });

    return { planId };
  },
});
