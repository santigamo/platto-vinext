import { describe, expect, it } from "vitest";

import { bootstrapDishSchema } from "./bootstrapSchemas";

describe("bootstrapDishSchema", () => {
  it("accepts valid payload", () => {
    const payload = bootstrapDishSchema.parse({
      ingredients: [
        {
          name: "carne picada de ternera",
          quantity: 150,
          unit: "g",
          category: "carnes",
        },
      ],
      totalMacros: {
        calories: 320,
        protein: 28,
        carbs: 3,
        fat: 22,
      },
    });

    expect(payload.ingredients).toHaveLength(1);
  });

  it("rejects unsupported unit and category", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "sal",
            quantity: 1,
            unit: "pinch",
            category: "especias",
          },
        ],
        totalMacros: {
          calories: 0,
          protein: 0,
          carbs: 0,
          fat: 0,
        },
      }),
    ).toThrowError();
  });
});
