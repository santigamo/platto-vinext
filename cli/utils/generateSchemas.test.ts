import { describe, expect, it } from "vitest";

import {
  assertGeneratedPlanSlugsExist,
  flattenGeneratedPlan,
  generatedPlanSchema,
  validateGeneratedPlanShape,
} from "../../shared/generateSchemas";

describe("generatedPlanSchema", () => {
  it("accepts valid generated payload and flattens assignments", () => {
    const parsed = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["huevos-revueltos"],
            almuerzo: ["fruta"],
            post_almuerzo: [],
            comida: ["arroz-pollo"],
            merienda: ["yogur"],
            cena: ["ensalada", "fruta"],
          },
        },
      ],
    });

    validateGeneratedPlanShape(parsed, 1);
    assertGeneratedPlanSlugsExist(
      parsed,
      new Set([
        "huevos-revueltos",
        "fruta",
        "arroz-pollo",
        "yogur",
        "ensalada",
      ]),
    );

    const assignments = flattenGeneratedPlan(parsed);
    expect(assignments).toHaveLength(6);
    expect(assignments[0]).toEqual({
      dayIndex: 0,
      mealType: "desayuno",
      dishSlug: "huevos-revueltos",
    });
  });

  it("rejects payload missing meal types", () => {
    const result = generatedPlanSchema.safeParse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["huevos"],
            almuerzo: ["fruta"],
            post_almuerzo: ["cafe"],
            comida: ["pollo"],
            merienda: ["yogur"],
          },
        },
      ],
    });

    expect(result.success).toBe(false);
  });
});

describe("generated plan semantic validation", () => {
  it("fails on unknown slug", () => {
    const parsed = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["huevos"],
            almuerzo: ["fruta"],
            post_almuerzo: ["cafe"],
            comida: ["pollo"],
            merienda: ["yogur"],
            cena: ["sopa"],
          },
        },
      ],
    });

    expect(() =>
      assertGeneratedPlanSlugsExist(parsed, new Set(["huevos", "fruta"])),
    ).toThrow(/unknown slug/i);
  });

  it("fails when day count does not match request", () => {
    const parsed = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["a"],
            almuerzo: ["b"],
            post_almuerzo: ["c"],
            comida: ["d"],
            merienda: ["e"],
            cena: ["f"],
          },
        },
      ],
    });

    expect(() => validateGeneratedPlanShape(parsed, 2)).toThrow(
      /days mismatch/i,
    );
  });
});
