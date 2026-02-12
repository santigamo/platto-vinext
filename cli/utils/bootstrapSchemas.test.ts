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

  it("rejects mismatched unit for category", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "zanahoria",
            quantity: 1,
            unit: "unidad",
            category: "verduras",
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

  it("accepts bebidas in ml and huevos in unidad", () => {
    const payload = bootstrapDishSchema.parse({
      ingredients: [
        {
          name: "agua",
          quantity: 500,
          unit: "ml",
          category: "bebidas",
        },
        {
          name: "huevo",
          quantity: 2,
          unit: "unidad",
          category: "huevos",
        },
      ],
      totalMacros: {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      },
    });
    expect(payload.ingredients).toHaveLength(2);
  });

  it("accepts lacteos in ml or g", () => {
    const payload = bootstrapDishSchema.parse({
      ingredients: [
        {
          name: "leche sin lactosa",
          quantity: 250,
          unit: "ml",
          category: "lacteos",
        },
        {
          name: "kéfir",
          quantity: 200,
          unit: "ml",
          category: "lacteos",
        },
        {
          name: "queso fresco",
          quantity: 150,
          unit: "g",
          category: "lacteos",
        },
      ],
      totalMacros: {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      },
    });
    expect(payload.ingredients).toHaveLength(3);
  });

  it("rejects ml outside bebidas/lacteos", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "aceite de oliva",
            quantity: 10,
            unit: "ml",
            category: "grasas",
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

  it("rejects unrealistic sushi portions (rice, nori, soy sauce)", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "arroz para sushi",
            quantity: 250,
            unit: "g",
            category: "cereales",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Rice quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "alga nori",
            quantity: 25,
            unit: "g",
            category: "otros",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Nori quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "salsa de soja",
            quantity: 60,
            unit: "g",
            category: "condimentos",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Soy sauce quantity looks unrealistic/i);
  });

  it("rejects unrealistic treat portions (chocolate, gelatin, protein powder)", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "chocolate negro",
            quantity: 80,
            unit: "g",
            category: "otros",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Chocolate quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "gelatina neutra en polvo",
            quantity: 40,
            unit: "g",
            category: "otros",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Gelatin quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ingredients: [
          {
            name: "proteina en polvo",
            quantity: 90,
            unit: "g",
            category: "otros",
          },
        ],
        totalMacros: { calories: 0, protein: 0, carbs: 0, fat: 0 },
      }),
    ).toThrow(/Protein powder quantity looks unrealistic/i);
  });
});
