import { normalizeText, toSlug } from "../../shared/normalize";
import type { PlanningDish } from "./generatePlanner";
import type { GeneratedPlan } from "./generateSchemas";
import { MEAL_TYPES, type MealType } from "./schemas";

const DESSERT_HINTS = [
  "fruta",
  "manzana",
  "naranja",
  "platano",
  "banana",
  "kiwi",
  "pina",
  "gelatina",
  "yogur",
  "kefir",
];

const PROTEIN_HINTS = [
  "pollo",
  "pechuga",
  "pavo",
  "ternera",
  "cerdo",
  "lomo",
  "atun",
  "salmon",
  "sardina",
  "huevo",
  "huevos",
  "legumbre",
  "lenteja",
  "garbanzo",
  "alubia",
  "proteina",
];

const CARB_HINTS = [
  "avena",
  "pan",
  "tortita",
  "arroz",
  "pasta",
  "patata",
  "fideos",
  "maiz",
  "wrap",
  "fajita",
];

const FAT_HINTS = [
  "nuez",
  "nueces",
  "almendra",
  "cacahuete",
  "aguacate",
  "aceite",
  "queso",
  "chocolate",
];

const PROCESSED_MEAT_HINTS = [
  "embuch",
  "jamon",
  "chorizo",
  "salchich",
  "bacon",
  "fiambre",
];

const SWEET_TREAT_HINTS = [
  "chocolate",
  "choco",
  "tortita",
  "tortitas",
  "galleta",
  "bizcocho",
  "bolleria",
];

const MAIN_MEAL_HINTS = [
  "menestra",
  "caldo",
  "sopa",
  "pure",
  "pimiento",
  "rellen",
  "hamburgues",
  "lomo",
  "judia",
  "lentej",
  "garbanz",
  "alub",
  "sushi",
  "fideos",
];

type ReviewIssuesParams = {
  plan: GeneratedPlan;
  candidates: PlanningDish[];
  freeSlots: MealType[];
  requireProteinShakeDaily: boolean;
  proteinShakeSlug?: string;
};

export function findProteinShakeCandidate(
  candidates: PlanningDish[],
): PlanningDish | null {
  const sorted = candidates
    .slice()
    .sort((left, right) => left.slug.localeCompare(right.slug));

  const ingredientMatch = sorted.find((dish) =>
    dish.ingredientSlugs.some((item) => isProteinPowderText(item)),
  );
  if (ingredientMatch) {
    return ingredientMatch;
  }

  const nameMatch = sorted.find((dish) => {
    const searchable = normalizeText(`${dish.slug} ${dish.nameOriginal}`);
    return (
      includesAll(searchable, ["batido", "proteina"]) ||
      includesAll(searchable, ["protein", "shake"])
    );
  });

  return nameMatch ?? null;
}

export function applyFreeSlots(plan: GeneratedPlan, freeSlots: MealType[]) {
  if (freeSlots.length === 0) {
    return false;
  }

  let changed = false;
  for (const day of plan.days) {
    for (const mealType of freeSlots) {
      if (day.meals[mealType].length === 0) {
        continue;
      }
      day.meals[mealType] = [];
      changed = true;
    }
  }

  return changed;
}

export function enforceDailyProteinShake(
  plan: GeneratedPlan,
  proteinShakeSlug: string,
) {
  const expectedSlug = toSlug(proteinShakeSlug);
  let changed = false;

  for (const day of plan.days) {
    const current = day.meals.merienda;
    if (current.length === 1 && toSlug(current[0]) === expectedSlug) {
      continue;
    }
    day.meals.merienda = [expectedSlug];
    changed = true;
  }

  return changed;
}

export function buildReviewIssues(params: ReviewIssuesParams): string[] {
  const issues: string[] = [];
  const candidateBySlug = new Map(
    params.candidates.map((dish) => [dish.slug, dish]),
  );
  const proteinShakeSlug = params.proteinShakeSlug
    ? toSlug(params.proteinShakeSlug)
    : undefined;

  const hasNonDessertAlternatives = params.candidates.some(
    (dish) => !isDessertDish(dish),
  );
  const hasNonFruitAlternatives = params.candidates.some(
    (dish) => !isFruitDish(dish),
  );
  const hasNonProcessedMeatAlternatives = params.candidates.some(
    (dish) => !isProcessedMeatDish(dish),
  );
  const hasFillingSnackAlternatives = params.candidates.some(
    (dish) => isFillingSnackDish(dish) && !isProcessedMeatDish(dish),
  );
  const hasFillingBreakfastAlternatives = params.candidates.some(
    (dish) => isFillingBreakfastDish(dish) && !isProcessedMeatDish(dish),
  );
  const hasCarbAlternatives = params.candidates.some((dish) =>
    isCarbDish(dish),
  );
  const hasBreakfastStyleAlternatives = params.candidates.some(
    (dish) => isBreakfastStyleDish(dish) && !isMainDish(dish),
  );
  const hasSnackStyleAlternatives = params.candidates.some(
    (dish) => isSnackStyleDish(dish) && !isMainDish(dish),
  );

  for (const day of params.plan.days) {
    for (const mealType of params.freeSlots) {
      if (day.meals[mealType].length > 0) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${mealType} must be empty per freeSlots preference.`,
        );
      }
    }
  }

  if (params.requireProteinShakeDaily) {
    if (!proteinShakeSlug) {
      issues.push(
        "No protein-shake candidate is available, but requireProteinShakeDaily is enabled.",
      );
    } else {
      for (const day of params.plan.days) {
        if (
          !day.meals.merienda.some((slug) => toSlug(slug) === proteinShakeSlug)
        ) {
          issues.push(
            `dayIndex ${day.dayIndex}: merienda must include protein shake (${proteinShakeSlug}).`,
          );
        }
      }
    }
  }

  const hasDessertAlternatives = params.candidates.some((dish) =>
    isDessertDish(dish),
  );
  if (hasDessertAlternatives) {
    for (const day of params.plan.days) {
      for (const mainMeal of ["comida", "cena"] as const) {
        if (day.meals[mainMeal].length < 2) {
          issues.push(
            `dayIndex ${day.dayIndex}: ${mainMeal} should include main dish + dessert when alternatives exist.`,
          );
        }
      }
    }
  }

  for (const day of params.plan.days) {
    const desayunoDishes = day.meals.desayuno
      .map((slug) => candidateBySlug.get(toSlug(slug)))
      .filter(Boolean);

    const desayunoHasMainDish = desayunoDishes.some(
      (dish) => dish && isMainDish(dish),
    );
    if (desayunoHasMainDish && hasBreakfastStyleAlternatives) {
      issues.push(
        `dayIndex ${day.dayIndex}: desayuno uses a main-meal dish; prefer breakfast-style options when alternatives exist.`,
      );
    }

    const desayunoOnlyProcessedAndFruit =
      desayunoDishes.length > 0 &&
      desayunoDishes.every(
        (dish) => dish && (isProcessedMeatDish(dish) || isFruitDish(dish)),
      );
    if (
      desayunoOnlyProcessedAndFruit &&
      hasNonProcessedMeatAlternatives &&
      hasFillingBreakfastAlternatives
    ) {
      issues.push(
        `dayIndex ${day.dayIndex}: desayuno is processed-meat + fruit; replace with a more filling breakfast (protein and/or complex carbs) when alternatives exist.`,
      );
    }

    const desayunoDessertOnly =
      desayunoDishes.length > 0 &&
      desayunoDishes.every((dish) => dish && isDessertDish(dish)) &&
      hasBreakfastStyleAlternatives;
    if (desayunoDessertOnly) {
      issues.push(
        `dayIndex ${day.dayIndex}: desayuno is dessert-only; add a more filling breakfast option when alternatives exist.`,
      );
    }

    if (
      desayunoDishes.length === 1 &&
      desayunoDishes[0] &&
      isProcessedMeatDish(desayunoDishes[0]) &&
      hasNonProcessedMeatAlternatives
    ) {
      issues.push(
        `dayIndex ${day.dayIndex}: desayuno is only processed meat; replace with a more filling breakfast using available alternatives.`,
      );
    }

    if (
      desayunoDishes.length >= 1 &&
      desayunoDishes.every((dish) => dish && isDairyDish(dish)) &&
      !desayunoDishes.some((dish) => dish && isCarbDish(dish)) &&
      hasNonDessertAlternatives
    ) {
      issues.push(
        `dayIndex ${day.dayIndex}: desayuno looks too light (dairy-only); add a carb or a more filling option when possible.`,
      );
    }

    for (const snackMeal of ["almuerzo", "merienda"] as const) {
      const snackDishes = day.meals[snackMeal]
        .map((slug) => candidateBySlug.get(toSlug(slug)))
        .filter(Boolean);
      if (snackDishes.length === 0) {
        continue;
      }

      const snackHasMainDish = snackDishes.some(
        (dish) => dish && isMainDish(dish),
      );
      if (snackHasMainDish && hasSnackStyleAlternatives) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${snackMeal} uses a main-meal dish; prefer snack-style options when alternatives exist.`,
        );
      }

      const snackOnlyProcessed =
        snackDishes.length > 0 &&
        snackDishes.every((dish) => dish && isProcessedMeatDish(dish));
      if (
        snackOnlyProcessed &&
        hasNonProcessedMeatAlternatives &&
        hasFillingSnackAlternatives
      ) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${snackMeal} is only processed meat; replace with a more filling snack when alternatives exist.`,
        );
      }

      const snackOnlyProcessedAndFruit =
        snackDishes.length > 0 &&
        snackDishes.every(
          (dish) => dish && (isProcessedMeatDish(dish) || isFruitDish(dish)),
        );
      if (
        snackOnlyProcessedAndFruit &&
        hasNonProcessedMeatAlternatives &&
        hasFillingSnackAlternatives
      ) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${snackMeal} is processed-meat + fruit; replace with a more filling snack (protein/fat/fiber) when alternatives exist.`,
        );
      }

      const snackOnlySweetTreat =
        snackDishes.length > 0 &&
        snackDishes.every((dish) => dish && isSweetTreatDish(dish)) &&
        hasSnackStyleAlternatives;
      if (snackOnlySweetTreat) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${snackMeal} is sweet-treat-only; prefer a more filling snack when alternatives exist.`,
        );
      }
    }

    for (const mainMeal of ["comida", "cena"] as const) {
      const dishes = day.meals[mainMeal]
        .map((slug) => candidateBySlug.get(toSlug(slug)))
        .filter(Boolean);

      const hasProtein = dishes.some((dish) => dish && isProteinDish(dish));
      const hasNonDessert = dishes.some((dish) => dish && !isDessertDish(dish));
      if (!hasProtein && hasNonDessertAlternatives) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${mainMeal} lacks a clear protein dish; adjust to improve satiety.`,
        );
      }
      if (!hasNonDessert && hasNonDessertAlternatives) {
        issues.push(
          `dayIndex ${day.dayIndex}: ${mainMeal} is dessert-only; include a real main dish.`,
        );
      }
    }

    const almuerzoAllFruit =
      day.meals.almuerzo.length > 0 &&
      day.meals.almuerzo.every((slug) => {
        const dish = candidateBySlug.get(toSlug(slug));
        return dish ? isFruitDish(dish) : false;
      });
    const meriendaAllFruit =
      day.meals.merienda.length > 0 &&
      day.meals.merienda.every((slug) => {
        const dish = candidateBySlug.get(toSlug(slug));
        return dish ? isFruitDish(dish) : false;
      });

    if (almuerzoAllFruit && meriendaAllFruit && hasNonFruitAlternatives) {
      issues.push(
        `dayIndex ${day.dayIndex}: almuerzo and merienda are fruit-only; make at least one snack more filling when alternatives exist.`,
      );
    }
  }

  let weeklyProcessedMeatSlots = 0;
  let weeklyCarbSlots = 0;
  let weeklySweetTreatSlots = 0;
  for (const day of params.plan.days) {
    for (const mealType of MEAL_TYPES) {
      const dishes = day.meals[mealType]
        .map((slug) => candidateBySlug.get(toSlug(slug)))
        .filter(Boolean);
      if (dishes.some((dish) => dish && isProcessedMeatDish(dish))) {
        weeklyProcessedMeatSlots += 1;
      }
      if (dishes.some((dish) => dish && isCarbDish(dish))) {
        weeklyCarbSlots += 1;
      }
      if (dishes.some((dish) => dish && isSweetTreatDish(dish))) {
        weeklySweetTreatSlots += 1;
      }
    }
  }

  if (weeklyProcessedMeatSlots > 4 && hasNonProcessedMeatAlternatives) {
    issues.push(
      `Weekly processed meat usage is high (${weeklyProcessedMeatSlots} slots). Reduce processed meats and prefer whole-food protein when alternatives exist.`,
    );
  }

  if (weeklyCarbSlots < 2 && hasCarbAlternatives) {
    issues.push(
      `Weekly complex-carb usage is very low (${weeklyCarbSlots} slots). Add some complex carbs (oats, rice, potatoes, whole grains) for satiety when alternatives exist.`,
    );
  }

  if (weeklySweetTreatSlots > 3 && hasSnackStyleAlternatives) {
    issues.push(
      `Weekly sweet-treat usage is high (${weeklySweetTreatSlots} slots). Reduce sweets and prefer whole-food snacks when alternatives exist.`,
    );
  }

  let weeklyKefirSlots = 0;
  const hasNonKefirAlternatives = params.candidates.some(
    (dish) => !isKefirDish(dish),
  );

  for (const day of params.plan.days) {
    let kefirSlotsInDay = 0;
    for (const mealType of MEAL_TYPES) {
      const mealHasKefir = day.meals[mealType].some((slug) => {
        const dish = candidateBySlug.get(toSlug(slug));
        return dish ? isKefirDish(dish) : false;
      });
      if (mealHasKefir) {
        kefirSlotsInDay += 1;
        weeklyKefirSlots += 1;
      }
    }

    if (kefirSlotsInDay > 1) {
      issues.push(
        `dayIndex ${day.dayIndex}: avoid using kefir in multiple meal slots on the same day.`,
      );
    }
  }

  if (weeklyKefirSlots > 4 && hasNonKefirAlternatives) {
    issues.push(
      `Weekly kefir usage is high (${weeklyKefirSlots} slots). Reduce kefir repetition using available alternatives.`,
    );
  }

  return issues;
}

function includesAll(searchable: string, terms: string[]) {
  return terms.every((term) => searchable.includes(term));
}

function isProteinPowderText(value: string) {
  const normalized = normalizeText(value);
  return (
    includesAll(normalized, ["proteina", "polvo"]) ||
    includesAll(normalized, ["protein", "powder"])
  );
}

function isDessertDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return DESSERT_HINTS.some((hint) => searchable.includes(hint));
}

function isFruitDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return (
    searchable.includes("fruta") ||
    searchable.includes("manzana") ||
    searchable.includes("naranja") ||
    searchable.includes("platano") ||
    searchable.includes("banana") ||
    searchable.includes("kiwi") ||
    searchable.includes("pina")
  );
}

function isKefirDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return searchable.includes("kefir");
}

function isProcessedMeatDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return PROCESSED_MEAT_HINTS.some((hint) => searchable.includes(hint));
}

function isSweetTreatDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return SWEET_TREAT_HINTS.some((hint) => searchable.includes(hint));
}

function isProteinDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return PROTEIN_HINTS.some((hint) => searchable.includes(hint));
}

function isCarbDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return CARB_HINTS.some((hint) => searchable.includes(hint));
}

function isMainDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return MAIN_MEAL_HINTS.some((hint) => searchable.includes(hint));
}

function isDairyDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return (
    searchable.includes("kefir") ||
    searchable.includes("yogur") ||
    searchable.includes("leche") ||
    searchable.includes("queso")
  );
}

function isFatDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return FAT_HINTS.some((hint) => searchable.includes(hint));
}

function isFillingSnackDish(dish: PlanningDish) {
  return isProteinDish(dish) || isDairyDish(dish) || isFatDish(dish);
}

function isFillingBreakfastDish(dish: PlanningDish) {
  // Breakfast satiety: prefer protein, or dairy+carb, or protein+carb.
  return (
    isProteinDish(dish) ||
    (isDairyDish(dish) && isCarbDish(dish)) ||
    (isProteinDish(dish) && isCarbDish(dish))
  );
}

function isBreakfastStyleDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return (
    searchable.includes("kefir") ||
    searchable.includes("yogur") ||
    searchable.includes("avena") ||
    searchable.includes("tost") ||
    searchable.includes("pan") ||
    searchable.includes("fruta")
  );
}

function isSnackStyleDish(dish: PlanningDish) {
  const searchable = normalizeText(
    `${dish.slug} ${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
  );
  return (
    searchable.includes("fruta") ||
    searchable.includes("kefir") ||
    searchable.includes("yogur") ||
    searchable.includes("nuez") ||
    searchable.includes("tortita") ||
    searchable.includes("arroz")
  );
}
