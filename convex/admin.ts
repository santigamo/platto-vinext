import { mutation } from "./_generated/server";

const TABLES = [
  "dietPlanEntries",
  "dietPlans",
  "dishIngredients",
  "ingredients",
  "dishes",
  "rules",
  "imports",
] as const;

export const wipeAll = mutation({
  args: {},
  handler: async (ctx) => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      const docs = await ctx.db.query(table).collect();
      for (const doc of docs) {
        await ctx.db.delete(doc._id);
      }
      counts[table] = docs.length;
    }
    return counts;
  },
});
