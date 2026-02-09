import { v } from "convex/values";

import { mutation, query } from "./_generated/server";

import { toSlug } from "./lib/normalize";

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

export const upsert = mutation({
  args: {
    nameOriginal: v.string(),
    slug: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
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
      });
      return { dishId: existing._id, slug, created: false };
    }

    const dishId = await ctx.db.insert("dishes", {
      nameOriginal: args.nameOriginal,
      slug,
      tags: args.tags,
      createdAt: Date.now(),
    });
    return { dishId, slug, created: true };
  },
});
