import { describe, expect, it } from "vitest";

import { MEAL_TYPES } from "../../shared/dishMetadata";
import type { PlanningDish } from "../../shared/generatePlanner";
import {
  applyFreeSlots,
  buildReviewIssues,
  enforceDailyProteinShake,
  findProteinShakeCandidate,
} from "../../shared/generateReview";
import { generatedPlanSchema } from "../../shared/generateSchemas";

function makeDish(
  slug: string,
  nameOriginal: string,
  ingredientSlugs: string[] = [],
): PlanningDish {
  return {
    _id: `dish-${slug}`,
    slug,
    nameOriginal,
    mapped: true,
    ingredientSlugs,
    mealTypes: [...MEAL_TYPES],
  };
}

describe("findProteinShakeCandidate", () => {
  it("prioritizes dish with protein powder ingredient", () => {
    const result = findProteinShakeCandidate([
      makeDish("kefir-con-nueces", "kefir con nueces", ["kefir", "nueces"]),
      makeDish("batido", "batido", ["leche", "proteina-en-polvo"]),
    ]);

    expect(result?.slug).toBe("batido");
  });
});

describe("generate review helpers", () => {
  it("applies free slots and daily protein shake", () => {
    const plan = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["kefir-con-nueces"],
            almuerzo: ["fruta"],
            post_almuerzo: ["manzana"],
            comida: ["pollo", "kiwi"],
            merienda: ["nueces"],
            cena: ["crema", "gelatina"],
          },
        },
        {
          dayIndex: 1,
          meals: {
            desayuno: ["tostadas"],
            almuerzo: ["fruta"],
            post_almuerzo: ["naranja"],
            comida: ["huevos", "kiwi"],
            merienda: ["kefir-con-nueces"],
            cena: ["sopa", "gelatina"],
          },
        },
      ],
    });

    const changedFreeSlots = applyFreeSlots(plan, ["post_almuerzo"]);
    const changedProtein = enforceDailyProteinShake(plan, "batido-proteina");

    expect(changedFreeSlots).toBe(true);
    expect(changedProtein).toBe(true);
    expect(plan.days[0].meals.post_almuerzo).toEqual([]);
    expect(plan.days[1].meals.post_almuerzo).toEqual([]);
    expect(plan.days[0].meals.merienda).toEqual(["batido-proteina"]);
    expect(plan.days[1].meals.merienda).toEqual(["batido-proteina"]);
  });

  it("builds review issues for free slot, protein shake and kefir repetition", () => {
    const candidates = [
      makeDish("kefir-con-nueces", "kefir con nueces", ["kefir", "nueces"]),
      makeDish("kefir", "kefir", ["kefir"]),
      makeDish("batido-proteina", "batido proteina", [
        "proteina-en-polvo",
        "leche",
      ]),
      makeDish("manzana", "manzana", ["manzana"]),
      makeDish("huevos", "huevos", ["huevo"]),
      makeDish("pollo", "pollo", ["pechuga-de-pollo"]),
      makeDish("sopa", "sopa", ["caldo"]),
    ];

    const plan = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["kefir"],
            almuerzo: ["kefir-con-nueces"],
            post_almuerzo: ["manzana"],
            comida: ["pollo"],
            merienda: ["manzana"],
            cena: ["sopa"],
          },
        },
      ],
    });

    const issues = buildReviewIssues({
      plan,
      candidates,
      freeSlots: ["post_almuerzo"],
      requireProteinShakeDaily: true,
      proteinShakeSlug: "batido-proteina",
    });

    expect(
      issues.some((item) => item.includes("post_almuerzo must be empty")),
    ).toBe(true);
    expect(
      issues.some((item) =>
        item.includes("merienda must include protein shake"),
      ),
    ).toBe(true);
    expect(
      issues.some((item) =>
        item.includes("multiple meal slots on the same day"),
      ),
    ).toBe(true);
  });

  it("flags light breakfasts, missing protein in main meals, and fruit-only snacks", () => {
    const candidates = [
      makeDish("lomo-embuchado-30g", "30 gr lomo embuchado", [
        "lomo-embuchado",
      ]),
      makeDish("kefir", "kefir", ["kefir"]),
      makeDish("avena", "avena", ["avena"]),
      makeDish("manzana", "manzana", ["manzana"]),
      makeDish("naranja", "naranja", ["naranja"]),
      makeDish("gelatina", "gelatina sin azucar", ["gelatina-sin-azucar"]),
      makeDish("pure-verduras", "pure de verduras", ["pure-de-verduras"]),
      makeDish("pollo", "pechuga de pollo", ["pechuga-de-pollo"]),
    ];

    const plan = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["lomo-embuchado-30g"],
            almuerzo: ["manzana"],
            post_almuerzo: [],
            comida: ["pure-verduras", "gelatina"],
            merienda: ["naranja"],
            cena: ["pure-verduras", "gelatina"],
          },
        },
      ],
    });

    const issues = buildReviewIssues({
      plan,
      candidates,
      freeSlots: [],
      requireProteinShakeDaily: false,
    });

    expect(issues.some((item) => item.includes("processed meat"))).toBe(true);
    expect(issues.some((item) => item.includes("lacks a clear protein"))).toBe(
      true,
    );
    expect(
      issues.some((item) =>
        item.includes("almuerzo and merienda are fruit-only"),
      ),
    ).toBe(true);
  });

  it("flags processed-meat + fruit snacks when filling alternatives exist", () => {
    const candidates = [
      makeDish("lomo-embuchado-30g", "30 gr lomo embuchado", [
        "lomo-embuchado",
      ]),
      makeDish("manzana", "manzana", ["manzana"]),
      makeDish("kefir-con-nueces", "kefir con nueces", ["kefir", "nueces"]),
      makeDish("pollo", "pechuga de pollo", ["pechuga-de-pollo"]),
      makeDish("arroz", "arroz", ["arroz"]),
    ];

    const plan = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["lomo-embuchado-30g", "manzana"],
            almuerzo: ["lomo-embuchado-30g", "manzana"],
            post_almuerzo: [],
            comida: ["pollo"],
            merienda: ["lomo-embuchado-30g"],
            cena: ["pollo"],
          },
        },
        {
          dayIndex: 1,
          meals: {
            desayuno: ["lomo-embuchado-30g", "manzana"],
            almuerzo: ["lomo-embuchado-30g", "manzana"],
            post_almuerzo: [],
            comida: ["pollo"],
            merienda: ["lomo-embuchado-30g"],
            cena: ["pollo"],
          },
        },
      ],
    });

    const issues = buildReviewIssues({
      plan,
      candidates,
      freeSlots: [],
      requireProteinShakeDaily: false,
    });

    expect(issues.some((item) => item.includes("processed-meat + fruit"))).toBe(
      true,
    );
    expect(
      issues.some((item) =>
        item.includes("Weekly processed meat usage is high"),
      ),
    ).toBe(true);
    expect(
      issues.some((item) =>
        item.includes("Weekly complex-carb usage is very low"),
      ),
    ).toBe(true);
  });

  it("flags main-meal dishes used as desayuno when breakfast alternatives exist", () => {
    const candidates = [
      makeDish("menestra", "menestra de verduras con huevo duro y atun", [
        "atun",
        "huevo",
      ]),
      makeDish("kefir-con-avena", "kefir con avena", ["kefir", "avena"]),
      makeDish("manzana", "manzana", ["manzana"]),
      makeDish("pollo", "pechuga de pollo", ["pechuga-de-pollo"]),
    ];

    const plan = generatedPlanSchema.parse({
      days: [
        {
          dayIndex: 0,
          meals: {
            desayuno: ["menestra"],
            almuerzo: ["manzana"],
            post_almuerzo: [],
            comida: ["pollo"],
            merienda: ["manzana"],
            cena: ["pollo"],
          },
        },
      ],
    });

    const issues = buildReviewIssues({
      plan,
      candidates,
      freeSlots: [],
      requireProteinShakeDaily: false,
    });

    expect(
      issues.some((item) => item.includes("desayuno uses a main-meal dish")),
    ).toBe(true);
  });
});
