import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import { dishSeasonValidator, mealTypesValidator } from "./lib/dishMetadata";
import {
  macrosPer100Validator,
  totalMacrosValidator,
  unitValidator,
} from "./lib/validators";

export default defineSchema({
  dishes: defineTable({
    nameOriginal: v.string(),
    slug: v.string(),
    tags: v.optional(v.array(v.string())),
    mealTypes: mealTypesValidator,
    season: v.optional(dishSeasonValidator),
    totalMacros: v.optional(totalMacrosValidator),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  ingredients: defineTable({
    name: v.string(),
    slug: v.string(),
    category: v.string(),
    canonicalUnit: v.optional(unitValidator),
    gramsPerUnit: v.optional(v.number()),
    gramsPerMl: v.optional(v.number()),
    macrosPer100: v.optional(macrosPer100Validator),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  dishIngredients: defineTable({
    dishId: v.id("dishes"),
    ingredientId: v.id("ingredients"),
    quantity: v.number(),
    unit: unitValidator,
  })
    .index("by_dish", ["dishId"])
    .index("by_dish_ingredient", ["dishId", "ingredientId"]),

  rules: defineTable({
    text: v.string(),
    normalized: v.string(),
    active: v.boolean(),
    createdAt: v.number(),
  }).index("by_normalized", ["normalized"]),

  dietPlans: defineTable({
    startDateISO: v.string(),
    tz: v.string(),
    source: v.string(),
    people: v.optional(v.number()),
    reasoning: v.optional(v.string()),
    active: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_active", ["active"])
    .index("by_source", ["source"]),

  dietPlanEntries: defineTable({
    planId: v.id("dietPlans"),
    dayIndex: v.number(),
    mealType: v.string(),
    dishId: v.id("dishes"),
    notes: v.optional(v.string()),
  }).index("by_plan", ["planId"]),

  waitlistEntries: defineTable({
    email: v.string(),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  imports: defineTable({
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
    createdAt: v.number(),
  }).index("by_import_key", ["importKey"]),
});
