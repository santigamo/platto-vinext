import { describe, expect, it } from "vitest";

import { parseShoppingArgs } from "./io";

describe("parseShoppingArgs", () => {
  it("uses defaults", () => {
    const args = parseShoppingArgs([]);
    expect(args.peopleOverride).toBeUndefined();
    expect(args.roundGrams).toBe(5);
    expect(args.roundMl).toBe(10);
    expect(args.export).toBe(false);
    expect(args.copy).toBe(false);
  });

  it("parses people/export/copy/round flags", () => {
    const args = parseShoppingArgs([
      "--people",
      "2",
      "--export",
      "--copy",
      "--round",
      "grams=10,ml=25",
    ]);

    expect(args.peopleOverride).toBe(2);
    expect(args.export).toBe(true);
    expect(args.copy).toBe(true);
    expect(args.roundGrams).toBe(10);
    expect(args.roundMl).toBe(25);
  });
});
