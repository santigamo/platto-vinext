import { MEAL_TYPES, type MealType } from "./dishMetadata";
import { normalizeText } from "./normalize";

export type PlanningDish = {
  _id: string;
  nameOriginal: string;
  slug: string;
  mapped: boolean;
  ingredientSlugs: string[];
  mealTypes: MealType[];
  season?: "verano" | "invierno" | "any";
  totalMacros?: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
};

export type PlanVariety = "conservative" | "balanced" | "aggressive";

export type GeneratedEntry = {
  dayIndex: number;
  mealType: MealType;
  dishId: string;
  dishSlug: string;
  dishName: string;
  notes?: string;
};

const HARD_RULE_REGEX = /\b(sin|evitar|no|alerg|intoler|prohib)\b/i;
const SOFT_STOPWORDS = new Set([
  "de",
  "la",
  "el",
  "los",
  "las",
  "y",
  "o",
  "que",
  "a",
  "por",
  "para",
  "con",
  "del",
  "al",
  "se",
  "una",
  "un",
  "unos",
  "unas",
]);

export function classifyRules(rules: string[]) {
  const hard: string[] = [];
  const soft: string[] = [];

  for (const rule of rules) {
    if (HARD_RULE_REGEX.test(rule)) {
      hard.push(rule);
    } else {
      soft.push(rule);
    }
  }

  return { hard, soft };
}

export function extractForbiddenTerms(hardRules: string[]): string[] {
  const terms = new Set<string>();

  for (const rule of hardRules) {
    const normalized = normalizeText(rule);
    const explicitMatch =
      normalized.match(/\b(?:sin|evitar|no)\s+([a-z0-9\s]+)/) ??
      normalized.match(/\b(?:alergia|intolerancia)\s+(?:a\s+)?([a-z0-9\s]+)/);

    const source = explicitMatch?.[1] ?? normalized;
    for (const token of source.split(/[^a-z0-9]+/)) {
      if (token.length < 3 || SOFT_STOPWORDS.has(token)) {
        continue;
      }
      terms.add(token);
    }
  }

  return [...terms];
}

export function applyHardRuleFiltering(
  dishes: PlanningDish[],
  hardRules: string[],
): {
  dishes: PlanningDish[];
  hardForbiddenTerms: string[];
  warnings: string[];
} {
  const hardForbiddenTerms = extractForbiddenTerms(hardRules);
  if (hardForbiddenTerms.length === 0) {
    return { dishes, hardForbiddenTerms, warnings: [] };
  }

  const filtered = dishes.filter((dish) => {
    const searchable = normalizeText(
      `${dish.nameOriginal} ${dish.ingredientSlugs.join(" ")}`,
    );
    return !hardForbiddenTerms.some((term) => searchable.includes(term));
  });

  if (filtered.length === 0) {
    return {
      dishes,
      hardForbiddenTerms,
      warnings: [
        "Hard-rule filtering removed all dishes; using unfiltered candidate pool.",
      ],
    };
  }

  return { dishes: filtered, hardForbiddenTerms, warnings: [] };
}

export function buildWeeklyPlan(params: {
  dishes: PlanningDish[];
  days: number;
  variety: PlanVariety;
  seed: string;
  notes?: string;
}): GeneratedEntry[] {
  if (params.dishes.length === 0) {
    throw new Error("Cannot build plan without candidate dishes");
  }

  const usageByDish = new Map<string, number>();
  const lastDayByDish = new Map<string, number>();
  const entries: GeneratedEntry[] = [];

  for (let dayIndex = 0; dayIndex < params.days; dayIndex += 1) {
    const usedToday = new Set<string>();
    for (const mealType of MEAL_TYPES) {
      const chosen = chooseDish({
        dishes: params.dishes,
        dayIndex,
        mealType,
        variety: params.variety,
        seed: params.seed,
        usageByDish,
        lastDayByDish,
        usedToday,
      });

      usedToday.add(chosen._id);
      usageByDish.set(chosen._id, (usageByDish.get(chosen._id) ?? 0) + 1);
      lastDayByDish.set(chosen._id, dayIndex);

      entries.push({
        dayIndex,
        mealType,
        dishId: chosen._id,
        dishSlug: chosen.slug,
        dishName: chosen.nameOriginal,
        notes: params.notes,
      });
    }
  }

  return entries;
}

function chooseDish(params: {
  dishes: PlanningDish[];
  dayIndex: number;
  mealType: MealType;
  variety: PlanVariety;
  seed: string;
  usageByDish: Map<string, number>;
  lastDayByDish: Map<string, number>;
  usedToday: Set<string>;
}): PlanningDish {
  const slotMatched = params.dishes.filter((dish) =>
    dish.mealTypes.includes(params.mealType),
  );
  if (slotMatched.length === 0) {
    throw new Error(
      `No candidate dishes available for meal slot "${params.mealType}". Bootstrap more dishes for this slot or mark existing dishes as all-meal (mealTypes=MEAL_TYPES).`,
    );
  }

  const pool = slotMatched.filter((dish) => !params.usedToday.has(dish._id));
  const candidates = pool.length > 0 ? pool : slotMatched;

  const usageWeightByVariety: Record<PlanVariety, number> = {
    conservative: 1.2,
    balanced: 2.0,
    aggressive: 3.0,
  };
  const recencyWeightByVariety: Record<PlanVariety, number> = {
    conservative: 2.0,
    balanced: 4.0,
    aggressive: 6.0,
  };

  const scored = candidates.map((dish) => {
    const usageCount = params.usageByDish.get(dish._id) ?? 0;
    const lastDay = params.lastDayByDish.get(dish._id);
    const dayGap = lastDay === undefined ? 999 : params.dayIndex - lastDay;
    const recencyPenalty = dayGap > 0 ? 1 / dayGap : 10;

    const noise = seededNoise(
      `${params.seed}|${params.dayIndex}|${params.mealType}|${dish.slug}`,
    );
    const score =
      usageCount * usageWeightByVariety[params.variety] +
      recencyPenalty * recencyWeightByVariety[params.variety] +
      noise;

    return { dish, score };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored[0].dish;
}

export function validateGeneratedPlan(entries: GeneratedEntry[], days: number) {
  const expected = days * MEAL_TYPES.length;
  if (entries.length !== expected) {
    throw new Error(
      `Generated entries mismatch. expected=${expected}, got=${entries.length}`,
    );
  }

  for (let dayIndex = 0; dayIndex < days; dayIndex += 1) {
    const dayEntries = entries.filter((entry) => entry.dayIndex === dayIndex);
    const meals = new Set(dayEntries.map((entry) => entry.mealType));
    for (const mealType of MEAL_TYPES) {
      if (!meals.has(mealType)) {
        throw new Error(
          `Plan is incomplete: missing meal ${mealType} for day ${dayIndex}`,
        );
      }
    }
  }
}

function seededNoise(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}
