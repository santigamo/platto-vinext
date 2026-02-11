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

export const getBySource = query({
  args: { source: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("dietPlans")
      .withIndex("by_source", (q) => q.eq("source", args.source))
      .unique();
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const plans = await ctx.db.query("dietPlans").collect();
    plans.sort((a, b) => b.createdAt - a.createdAt);
    if (!args.limit || args.limit <= 0) {
      return plans;
    }
    return plans.slice(0, args.limit);
  },
});

export const create = mutation({
  args: {
    startDateISO: v.string(),
    tz: v.string(),
    source: v.string(),
    people: v.optional(v.number()),
    reasoning: v.optional(v.string()),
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
      people: args.people,
      reasoning: args.reasoning,
      active,
      createdAt: Date.now(),
    });

    return { planId };
  },
});

export const upsertBySource = mutation({
  args: {
    startDateISO: v.string(),
    tz: v.string(),
    source: v.string(),
    people: v.optional(v.number()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("dietPlans")
      .withIndex("by_source", (q) => q.eq("source", args.source))
      .unique();

    const active = args.active ?? true;
    if (active) {
      const existingActive = await ctx.db
        .query("dietPlans")
        .withIndex("by_active", (q) => q.eq("active", true))
        .collect();
      for (const plan of existingActive) {
        if (plan._id !== existing?._id) {
          await ctx.db.patch(plan._id, { active: false });
        }
      }
    }

    if (existing) {
      await ctx.db.patch(existing._id, {
        startDateISO: args.startDateISO,
        tz: args.tz,
        people: args.people,
        active,
      });
      return { planId: existing._id, created: false };
    }

    const planId = await ctx.db.insert("dietPlans", {
      startDateISO: args.startDateISO,
      tz: args.tz,
      source: args.source,
      people: args.people,
      active,
      createdAt: Date.now(),
    });

    return { planId, created: true };
  },
});
