import { v } from "convex/values";

export const unitValidator = v.union(
  v.literal("g"),
  v.literal("ml"),
  v.literal("unidad"),
);

export const macrosPer100Validator = v.object({
  calories: v.number(),
  protein: v.number(),
  carbs: v.number(),
  fat: v.number(),
});

export const totalMacrosValidator = v.object({
  calories: v.number(),
  protein: v.number(),
  carbs: v.number(),
  fat: v.number(),
});
