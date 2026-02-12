import { describe, expect, it } from "vitest";

import {
  dayLabelToIndex,
  extractUniqueDishNames,
  flattenPlanEntries,
} from "./ingestTransform";
import type { ParsedDiet } from "./schemas";

const parsedDietFixture: ParsedDiet = {
  dayGroups: [
    {
      days: ["Lunes", "Jueves"],
      meals: {
        desayuno: ["Yogur natural con nueces"],
        almuerzo: ["Tortitas de arroz"],
        post_almuerzo: ["Pavo frio"],
        comida: ["Hamburguesa con champinones"],
        merienda: ["Batido"],
        cena: ["Pimiento relleno de pollo"],
      },
    },
  ],
  rules: ["Regla 1"],
};

describe("dayLabelToIndex", () => {
  it("supports Spanish and English day labels", () => {
    expect(dayLabelToIndex("Lunes")).toBe(0);
    expect(dayLabelToIndex("miércoles")).toBe(2);
    expect(dayLabelToIndex("Friday")).toBe(4);
  });

  it("accepts truncated OCR day labels", () => {
    expect(dayLabelToIndex("MIERCOL")).toBe(2);
    expect(dayLabelToIndex("Miercol")).toBe(2);
    expect(dayLabelToIndex("Sab")).toBe(5);
  });
});

describe("extractUniqueDishNames", () => {
  it("returns deduplicated dish names by slug", () => {
    const parsed: ParsedDiet = {
      ...parsedDietFixture,
      dayGroups: [
        parsedDietFixture.dayGroups[0],
        {
          ...parsedDietFixture.dayGroups[0],
          days: ["Martes"],
        },
      ],
    };

    expect(extractUniqueDishNames(parsed)).toHaveLength(6);
  });
});

describe("flattenPlanEntries", () => {
  it("expands entries per day and meal", () => {
    const entries = flattenPlanEntries(parsedDietFixture);
    expect(entries).toHaveLength(12);
    expect(entries[0]?.dayIndex).toBe(0);
    expect(entries[6]?.dayIndex).toBe(3);
  });
});
