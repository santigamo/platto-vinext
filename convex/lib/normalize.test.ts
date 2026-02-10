import { describe, expect, it } from "vitest";

import { normalizeText, toSlug } from "../../shared/normalize";

describe("normalizeText", () => {
  it("collapses whitespace and lowercases", () => {
    expect(normalizeText("  Intentar   Beber  Agua  ")).toBe(
      "intentar beber agua",
    );
  });
});

describe("toSlug", () => {
  it("normalizes accents, punctuation, and spacing", () => {
    expect(toSlug("Pimiento al horno, relleno de pollo y queso")).toBe(
      "pimiento-al-horno-relleno-de-pollo-y-queso",
    );
  });

  it("removes apostrophes and repeated separators", () => {
    expect(toSlug("  Yogur  natural d'oveja  ")).toBe("yogur-natural-doveja");
  });
});
