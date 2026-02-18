import { describe, expect, it } from "vitest";

import { bootstrapDishSchema } from "./bootstrapSchemas";

const basePayload = {
  ingredients: [
    {
      name: "carne picada de ternera",
      quantity: 150,
      unit: "g" as const,
      category: "carnes" as const,
    },
  ],
  totalMacros: {
    calories: 320,
    protein: 28,
    carbs: 3,
    fat: 22,
  },
  mealTypes: ["comida", "cena"] as const,
  season: "invierno" as const,
};

describe("bootstrapDishSchema", () => {
  it("accepts valid payload with mealTypes and season", () => {
    const payload = bootstrapDishSchema.parse(basePayload);
    expect(payload.ingredients).toHaveLength(1);
    expect(payload.mealTypes).toEqual(["comida", "cena"]);
    expect(payload.season).toBe("invierno");
  });

  it("rejects unsupported unit and category", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "sal",
            quantity: 1,
            unit: "pinch",
            category: "especias",
          },
        ],
      }),
    ).toThrowError();
  });

  it("rejects mismatched unit for category", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "zanahoria",
            quantity: 1,
            unit: "unidad",
            category: "verduras",
          },
        ],
      }),
    ).toThrowError();
  });

  it("accepts bebidas in ml and huevos in unidad", () => {
    const payload = bootstrapDishSchema.parse({
      ...basePayload,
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
    });
    expect(payload.ingredients).toHaveLength(2);
  });

  it("accepts lacteos in ml or g", () => {
    const payload = bootstrapDishSchema.parse({
      ...basePayload,
      ingredients: [
        {
          name: "leche sin lactosa",
          quantity: 250,
          unit: "ml",
          category: "lacteos",
        },
        {
          name: "kefir",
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
    });
    expect(payload.ingredients).toHaveLength(3);
  });

  it("rejects ml outside bebidas/lacteos", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "aceite de oliva",
            quantity: 10,
            unit: "ml",
            category: "grasas",
          },
        ],
      }),
    ).toThrowError();
  });

  it("rejects empty mealTypes", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        mealTypes: [],
      }),
    ).toThrowError();
  });

  it("rejects invalid season and invalid mealType", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        mealTypes: ["brunch"],
      }),
    ).toThrowError();

    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        season: "primavera",
      }),
    ).toThrowError();
  });

  it("rejects unrealistic sushi portions (rice, nori, soy sauce)", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "arroz para sushi",
            quantity: 250,
            unit: "g",
            category: "cereales",
          },
        ],
      }),
    ).toThrow(/Rice quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "alga nori",
            quantity: 25,
            unit: "g",
            category: "otros",
          },
        ],
      }),
    ).toThrow(/Nori quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "salsa de soja",
            quantity: 60,
            unit: "g",
            category: "condimentos",
          },
        ],
      }),
    ).toThrow(/Soy sauce quantity looks unrealistic/i);
  });

  it("rejects unrealistic treat portions (chocolate, gelatin, protein powder)", () => {
    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "chocolate negro",
            quantity: 80,
            unit: "g",
            category: "otros",
          },
        ],
      }),
    ).toThrow(/Chocolate quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "gelatina neutra en polvo",
            quantity: 40,
            unit: "g",
            category: "otros",
          },
        ],
      }),
    ).toThrow(/Gelatin quantity looks unrealistic/i);

    expect(() =>
      bootstrapDishSchema.parse({
        ...basePayload,
        ingredients: [
          {
            name: "proteina en polvo",
            quantity: 90,
            unit: "g",
            category: "otros",
          },
        ],
      }),
    ).toThrow(/Protein powder quantity looks unrealistic/i);
  });
});
