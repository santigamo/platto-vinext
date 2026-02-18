import { describe, expect, it } from "vitest";

import {
  buildShoppingAggregation,
  formatShoppingListText,
} from "../../shared/shoppingAggregator";

describe("buildShoppingAggregation", () => {
  it("aggregates by ingredient+unit and applies conversion thresholds", () => {
    const result = buildShoppingAggregation({
      dishes: [
        {
          dishId: "d1",
          dishName: "Pollo con arroz",
          ingredients: [
            {
              quantity: 500,
              unit: "g",
              ingredient: {
                name: "Pechuga de pollo",
                slug: "pechuga-de-pollo",
                category: "carnes",
              },
            },
            {
              quantity: 300,
              unit: "g",
              ingredient: {
                name: "Arroz",
                slug: "arroz",
                category: "cereales",
              },
            },
          ],
        },
        {
          dishId: "d2",
          dishName: "Arroz con pollo",
          ingredients: [
            {
              quantity: 600,
              unit: "g",
              ingredient: {
                name: "Pechuga de pollo",
                slug: "pechuga-de-pollo",
                category: "carnes",
              },
            },
          ],
        },
      ],
      people: 1,
      roundGrams: 5,
      roundMl: 10,
    });

    expect(result.missingDishMappings).toEqual([]);
    expect(result.missingIngredients).toEqual([]);
    expect(result.unitConflicts).toEqual([]);

    const pollo = result.items.find(
      (item) => item.ingredientSlug === "pechuga-de-pollo",
    );
    expect(pollo?.unit).toBe("kg");
    expect(pollo?.quantity).toBe(1.1);
  });

  it("reports dishes with missing mappings", () => {
    const result = buildShoppingAggregation({
      dishes: [
        { dishId: "d1", dishName: "Sin mapear", ingredients: [] },
        {
          dishId: "d2",
          dishName: "Con hueco",
          ingredients: [{ quantity: 50, unit: "g", ingredient: null }],
        },
      ],
      people: 2,
      roundGrams: 5,
      roundMl: 10,
    });

    expect(result.missingDishMappings).toEqual(["Sin mapear"]);
    expect(result.missingIngredients).toEqual(["Con hueco"]);
    expect(result.unitConflicts).toEqual([]);
  });

  it("reports unit conflicts for same ingredient slug", () => {
    const result = buildShoppingAggregation({
      dishes: [
        {
          dishId: "d1",
          dishName: "Ensalada",
          ingredients: [
            {
              quantity: 100,
              unit: "g",
              ingredient: {
                name: "Pimiento rojo",
                slug: "pimiento-rojo",
                category: "verduras",
              },
            },
          ],
        },
        {
          dishId: "d2",
          dishName: "Otro",
          ingredients: [
            {
              quantity: 2,
              unit: "unidad",
              ingredient: {
                name: "Pimiento rojo",
                slug: "pimiento-rojo",
                category: "verduras",
              },
            },
          ],
        },
      ],
      people: 1,
      roundGrams: 5,
      roundMl: 10,
    });

    expect(result.unitConflicts).toEqual([
      {
        ingredientName: "Pimiento rojo",
        ingredientSlug: "pimiento-rojo",
        category: "verduras",
        units: ["g", "unidad"],
      },
    ]);
  });
});

describe("formatShoppingListText", () => {
  it("prints plain text grouped by category", () => {
    const text = formatShoppingListText({
      people: 2,
      planStartDateISO: "2026-02-10",
      items: [
        {
          ingredientName: "Arroz",
          ingredientSlug: "arroz",
          category: "cereales",
          quantity: 600,
          unit: "g",
        },
      ],
    });

    expect(text).toContain("Shopping list (people=2, week_start=2026-02-10)");
    expect(text).toContain("[cereales]");
    expect(text).toContain("- Arroz: 600 g");
  });
});
