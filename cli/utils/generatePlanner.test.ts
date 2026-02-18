import { describe, expect, it } from "vitest";

import { MEAL_TYPES } from "../../shared/dishMetadata";
import {
  applyHardRuleFiltering,
  buildWeeklyPlan,
  classifyRules,
  validateGeneratedPlan,
} from "../../shared/generatePlanner";

const DISHES = [
  {
    _id: "d1",
    nameOriginal: "Pollo con arroz",
    slug: "pollo-con-arroz",
    mapped: true,
    ingredientSlugs: ["pollo", "arroz"],
    mealTypes: [...MEAL_TYPES],
  },
  {
    _id: "d2",
    nameOriginal: "Ternera con verduras",
    slug: "ternera-con-verduras",
    mapped: true,
    ingredientSlugs: ["ternera", "verduras"],
    mealTypes: [...MEAL_TYPES],
  },
  {
    _id: "d3",
    nameOriginal: "Merluza al horno",
    slug: "merluza-al-horno",
    mapped: true,
    ingredientSlugs: ["merluza"],
    mealTypes: [...MEAL_TYPES],
  },
];

describe("classifyRules", () => {
  it("splits hard and soft rules", () => {
    const classified = classifyRules([
      "Sin lactosa",
      "Intentar beber 3 litros de agua",
    ]);

    expect(classified.hard).toHaveLength(1);
    expect(classified.soft).toHaveLength(1);
  });
});

describe("applyHardRuleFiltering", () => {
  it("filters dishes by forbidden terms derived from hard rules", () => {
    const filtered = applyHardRuleFiltering(DISHES, ["Sin merluza"]);
    expect(
      filtered.dishes.some((dish) => dish.slug === "merluza-al-horno"),
    ).toBe(false);
  });
});

describe("buildWeeklyPlan", () => {
  it("builds a complete plan with all meals for all days", () => {
    const entries = buildWeeklyPlan({
      dishes: DISHES,
      days: 5,
      variety: "balanced",
      seed: "2026-02-10|maintain|balanced|1",
    });

    expect(entries.length).toBe(5 * 6);
    expect(() => validateGeneratedPlan(entries, 5)).not.toThrow();
  });
});
