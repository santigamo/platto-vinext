import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { normalizeText } from "./lib/normalize";

export const listActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("rules")
      .filter((q) => q.eq(q.field("active"), true))
      .collect();
  },
});

export const getByNormalized = query({
  args: { normalized: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rules")
      .withIndex("by_normalized", (q) => q.eq("normalized", args.normalized))
      .unique();
  },
});

export const upsert = mutation({
  args: {
    text: v.string(),
    normalized: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const normalized = normalizeText(args.normalized ?? args.text);
    if (normalized.length === 0) {
      throw new Error("Rule normalization cannot be empty");
    }

    const existing = await ctx.db
      .query("rules")
      .withIndex("by_normalized", (q) => q.eq("normalized", normalized))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        text: args.text,
        active: args.active ?? existing.active,
      });
      return { ruleId: existing._id, normalized, created: false };
    }

    const ruleId = await ctx.db.insert("rules", {
      text: args.text,
      normalized,
      active: args.active ?? true,
      createdAt: Date.now(),
    });
    return { ruleId, normalized, created: true };
  },
});
