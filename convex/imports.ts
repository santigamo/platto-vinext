import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
export const getByImportKey = query({
  args: { importKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("imports")
      .withIndex("by_import_key", (q) => q.eq("importKey", args.importKey))
      .unique();
  },
});

export const listRecent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const imports = await ctx.db.query("imports").collect();
    imports.sort((a, b) => b.createdAt - a.createdAt);
    const limit = args.limit && args.limit > 0 ? args.limit : 10;
    return imports.slice(0, limit);
  },
});

export const upsert = mutation({
  args: {
    importKey: v.string(),
    filePath: v.string(),
    provider: v.string(),
    promptVersion: v.string(),
    promptHash: v.optional(v.string()),
    rawOcrText: v.optional(v.string()),
    rawModelOutput: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("success"),
      v.literal("failed"),
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("imports")
      .withIndex("by_import_key", (q) => q.eq("importKey", args.importKey))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        filePath: args.filePath,
        provider: args.provider,
        promptVersion: args.promptVersion,
        promptHash: args.promptHash,
        rawOcrText: args.rawOcrText,
        rawModelOutput: args.rawModelOutput,
        status: args.status,
      });
      return { importId: existing._id, created: false };
    }

    const importId = await ctx.db.insert("imports", {
      ...args,
      createdAt: Date.now(),
    });
    return { importId, created: true };
  },
});
