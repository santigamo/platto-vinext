import { describe, expect, it } from "vitest";

import { MEAL_TYPES } from "../../shared/dishMetadata";
import {
  inferTargetSeasonFromWeekStart,
  selectCandidatesForLlm,
} from "../../shared/generateCandidates";
import type { PlanningDish } from "../../shared/generatePlanner";

function createDish(slug: string): PlanningDish {
  return {
    _id: slug,
    slug,
    nameOriginal: slug,
    mapped: true,
    ingredientSlugs: [],
    mealTypes: [...MEAL_TYPES],
  };
}

describe("inferTargetSeasonFromWeekStart", () => {
  it("maps winter months to invierno", () => {
    expect(inferTargetSeasonFromWeekStart("2026-01-05")).toBe("invierno");
  });

  it("maps summer months to verano", () => {
    expect(inferTargetSeasonFromWeekStart("2026-07-06")).toBe("verano");
  });

  it("maps transition months to transition", () => {
    expect(inferTargetSeasonFromWeekStart("2026-04-06")).toBe("transition");
    expect(inferTargetSeasonFromWeekStart("2026-10-05")).toBe("transition");
  });
});

describe("selectCandidatesForLlm", () => {
  it("does not depend on alphabetical prefixes", () => {
    const skewed = [
      ...Array.from({ length: 240 }, (_, index) =>
        createDish(`aaa-${String(index).padStart(3, "0")}`),
      ),
      ...Array.from({ length: 80 }, (_, index) =>
        createDish(`zzz-${String(index).padStart(3, "0")}`),
      ),
    ];

    const selected = selectCandidatesForLlm({
      candidates: skewed,
      max: 180,
      seed: "2026-02-16|maintain|balanced|1",
    }).selected;

    const alphabetical = skewed
      .slice()
      .sort((left, right) => left.slug.localeCompare(right.slug))
      .slice(0, 180)
      .map((dish) => dish.slug);
    const selectedSlugs = selected.map((dish) => dish.slug);

    expect(selectedSlugs).not.toEqual(alphabetical);
    expect(selectedSlugs.some((slug) => slug.startsWith("zzz-"))).toBe(true);
  });

  it("is deterministic for the same seed", () => {
    const dishes = Array.from({ length: 210 }, (_, index) =>
      createDish(`dish-${String(index).padStart(3, "0")}`),
    );

    const first = selectCandidatesForLlm({
      candidates: dishes,
      max: 180,
      seed: "2026-02-16|cut|aggressive|2",
    }).selected;
    const second = selectCandidatesForLlm({
      candidates: dishes,
      max: 180,
      seed: "2026-02-16|cut|aggressive|2",
    }).selected;

    expect(second.map((dish) => dish.slug)).toEqual(
      first.map((dish) => dish.slug),
    );
  });
});
