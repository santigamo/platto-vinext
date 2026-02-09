import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

import { toSlug } from "./lib/normalize";
import { totalMacrosValidator } from "./lib/validators";

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const slug = toSlug(args.slug);
    return await ctx.db
      .query("dishes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
  },
});

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const dishes = await ctx.db.query("dishes").collect();
    if (!args.limit || args.limit <= 0) {
      return dishes;
    }
    return dishes.slice(0, args.limit);
  },
});

export const listUnmapped = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit =
      args.limit && args.limit > 0 ? args.limit : Number.MAX_SAFE_INTEGER;
    const dishes = await ctx.db.query("dishes").collect();
    const unmapped = [];

    for (const dish of dishes) {
      const mapping = await ctx.db
        .query("dishIngredients")
        .withIndex("by_dish", (q) => q.eq("dishId", dish._id))
        .first();
      if (!mapping) {
        unmapped.push(dish);
      }
      if (unmapped.length >= limit) {
        break;
      }
    }

    return unmapped;
  },
});

export const upsert = mutation({
  args: {
    nameOriginal: v.string(),
    slug: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    totalMacros: v.optional(totalMacrosValidator),
  },
  handler: async (ctx, args) => {
    const slug = toSlug(args.slug ?? args.nameOriginal);
    if (slug.length === 0) {
      throw new Error("Dish slug cannot be empty");
    }

    const existing = await ctx.db
      .query("dishes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        nameOriginal: args.nameOriginal,
        tags: args.tags,
        totalMacros: args.totalMacros,
      });
      return { dishId: existing._id, slug, created: false };
    }

    const dishId = await ctx.db.insert("dishes", {
      nameOriginal: args.nameOriginal,
      slug,
      tags: args.tags,
      totalMacros: args.totalMacros,
      createdAt: Date.now(),
    });
    return { dishId, slug, created: true };
  },
});

export const setTotalMacros = mutation({
  args: {
    dishId: v.id("dishes"),
    totalMacros: totalMacrosValidator,
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.dishId, { totalMacros: args.totalMacros });
    return { dishId: args.dishId };
  },
});
