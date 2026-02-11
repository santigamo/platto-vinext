import { v } from "convex/values";

import { toSlug } from "../shared/normalize";
import { mutation, query } from "./_generated/server";
import { macrosPer100Validator } from "./lib/validators";

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const slug = toSlug(args.slug);
    return await ctx.db
      .query("ingredients")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const ingredients = await ctx.db.query("ingredients").collect();
    ingredients.sort((a, b) => a.name.localeCompare(b.name));
    if (!args.limit || args.limit <= 0) {
      return ingredients;
    }
    return ingredients.slice(0, args.limit);
  },
});

export const deleteAll = mutation({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("ingredients").collect();
    for (const doc of all) {
      await ctx.db.delete(doc._id);
    }
    return { deleted: all.length };
  },
});

export const upsert = mutation({
  args: {
    name: v.string(),
    slug: v.optional(v.string()),
    category: v.string(),
    macrosPer100: v.optional(macrosPer100Validator),
  },
  handler: async (ctx, args) => {
    const slug = toSlug(args.slug ?? args.name);
    if (slug.length === 0) {
      throw new Error("Ingredient slug cannot be empty");
    }

    const existing = await ctx.db
      .query("ingredients")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name,
        category: args.category,
        macrosPer100: args.macrosPer100,
      });
      return { ingredientId: existing._id, slug, created: false };
    }

    const ingredientId = await ctx.db.insert("ingredients", {
      name: args.name,
      slug,
      category: args.category,
      macrosPer100: args.macrosPer100,
      createdAt: Date.now(),
    });
    return { ingredientId, slug, created: true };
  },
});
