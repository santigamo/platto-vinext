import { describe, expect, it } from "vitest";

import { convertQuantity } from "./units";

describe("convertQuantity", () => {
  it("keeps same unit", () => {
    const result = convertQuantity({
      quantity: 10,
      fromUnit: "g",
      toUnit: "g",
      conversions: {},
    });
    expect(result).toEqual({ ok: true, quantity: 10 });
  });

  it("converts unidad -> g with gramsPerUnit", () => {
    const result = convertQuantity({
      quantity: 2,
      fromUnit: "unidad",
      toUnit: "g",
      conversions: { gramsPerUnit: 120 },
    });
    expect(result).toEqual({ ok: true, quantity: 240 });
  });

  it("rejects unidad -> g without gramsPerUnit", () => {
    const result = convertQuantity({
      quantity: 2,
      fromUnit: "unidad",
      toUnit: "g",
      conversions: {},
    });
    expect(result.ok).toBe(false);
  });

  it("converts ml -> g with gramsPerMl", () => {
    const result = convertQuantity({
      quantity: 500,
      fromUnit: "ml",
      toUnit: "g",
      conversions: { gramsPerMl: 1.0 },
    });
    expect(result).toEqual({ ok: true, quantity: 500 });
  });
});
