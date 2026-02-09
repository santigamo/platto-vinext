import { describe, expect, it } from "vitest";

import { parsedDietSchema } from "./schemas";

describe("parsedDietSchema", () => {
  it("accepts a valid structured payload", () => {
    const parsed = parsedDietSchema.parse({
      dayGroups: [
        {
          days: ["Lunes", "Jueves"],
          meals: {
            desayuno: ["Yogur natural con nueces"],
            almuerzo: ["Tortitas de arroz"],
            post_almuerzo: ["30 g pavo frio"],
            comida: ["Hamburguesa con champinones"],
            merienda: ["Batido x 1.5 cazos"],
            cena: ["Pimiento relleno de pollo"],
          },
        },
      ],
      rules: ["Intentar beber 3 litros de agua al dia"],
    });

    expect(parsed.dayGroups).toHaveLength(1);
  });

  it("rejects invalid meal shapes (string instead of array)", () => {
    expect(() =>
      parsedDietSchema.parse({
        dayGroups: [
          {
            days: ["Lunes"],
            meals: {
              desayuno: "Yogur",
              almuerzo: [],
              post_almuerzo: [],
              comida: [],
              merienda: [],
              cena: [],
            },
          },
        ],
        rules: [],
      }),
    ).toThrowError();
  });
});
