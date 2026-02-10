import { v } from "convex/values";

import { normalizeText } from "../shared/normalize";
import { mutation, query } from "./_generated/server";

export const listActive = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("rules")
      .filter((q) => q.eq(q.field("active"), true))
      .collect();
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const rules = await ctx.db.query("rules").collect();
    rules.sort((a, b) => b.createdAt - a.createdAt);
    if (!args.limit || args.limit <= 0) {
      return rules;
    }
    return rules.slice(0, args.limit);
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
