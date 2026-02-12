import { v } from "convex/values";

import { toSlug } from "../shared/normalize";
import { mutation, query } from "./_generated/server";
import { macrosPer100Validator, unitValidator } from "./lib/validators";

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
    canonicalUnit: v.optional(unitValidator),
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
      const patch: Record<string, unknown> = {
        name: args.name,
        category: args.category,
        macrosPer100: args.macrosPer100,
      };
      if (
        existing.canonicalUnit === undefined &&
        args.canonicalUnit !== undefined
      ) {
        patch.canonicalUnit = args.canonicalUnit;
      }
      await ctx.db.patch(existing._id, patch);
      return { ingredientId: existing._id, slug, created: false };
    }

    const ingredientId = await ctx.db.insert("ingredients", {
      name: args.name,
      slug,
      category: args.category,
      canonicalUnit: args.canonicalUnit,
      macrosPer100: args.macrosPer100,
      createdAt: Date.now(),
    });
    return { ingredientId, slug, created: true };
  },
});

export const setConversions = mutation({
  args: {
    slug: v.string(),
    canonicalUnit: v.optional(unitValidator),
    gramsPerUnit: v.optional(v.number()),
    gramsPerMl: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const slug = toSlug(args.slug);
    const ingredient = await ctx.db
      .query("ingredients")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!ingredient) {
      throw new Error(`Ingredient not found: ${slug}`);
    }

    const patch: Record<string, unknown> = {};
    if (args.canonicalUnit !== undefined) {
      patch.canonicalUnit = args.canonicalUnit;
    }
    if (args.gramsPerUnit !== undefined) {
      if (!Number.isFinite(args.gramsPerUnit) || args.gramsPerUnit <= 0) {
        throw new Error("gramsPerUnit must be a positive number");
      }
      patch.gramsPerUnit = args.gramsPerUnit;
    }
    if (args.gramsPerMl !== undefined) {
      if (!Number.isFinite(args.gramsPerMl) || args.gramsPerMl <= 0) {
        throw new Error("gramsPerMl must be a positive number");
      }
      patch.gramsPerMl = args.gramsPerMl;
    }

    if (Object.keys(patch).length === 0) {
      throw new Error("No fields provided to setConversions");
    }

    await ctx.db.patch(ingredient._id, patch);
    return { ingredientId: ingredient._id };
  },
});
