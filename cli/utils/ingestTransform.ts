import { normalizeText, toSlug } from "../../convex/lib/normalize";
import type { MealType, ParsedDiet } from "./schemas";
import { MEAL_TYPES } from "./schemas";

export type FlattenedPlanEntry = {
  dayIndex: number;
  mealType: MealType;
  dishName: string;
  dishSlug: string;
};

const DAY_INDEX_MAP = new Map<string, number>([
  ["lunes", 0],
  ["monday", 0],
  ["martes", 1],
  ["tuesday", 1],
  ["miercoles", 2],
  ["miércoles", 2],
  ["wednesday", 2],
  ["jueves", 3],
  ["thursday", 3],
  ["viernes", 4],
  ["friday", 4],
  ["sabado", 5],
  ["sábado", 5],
  ["saturday", 5],
  ["domingo", 6],
  ["sunday", 6],
]);

export function dayLabelToIndex(label: string): number {
  const normalized = normalizeText(label);
  if (!normalized) {
    throw new Error("Invalid empty day label");
  }

  const numericDay = Number.parseInt(normalized, 10);
  if (Number.isFinite(numericDay)) {
    if (numericDay >= 0 && numericDay <= 6) {
      return numericDay;
    }
    if (numericDay >= 1 && numericDay <= 7) {
      return numericDay - 1;
    }
  }

  const mapped = DAY_INDEX_MAP.get(normalized);
  if (mapped !== undefined) {
    return mapped;
  }

  const noAccent = normalized
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  const noAccentMapped = DAY_INDEX_MAP.get(noAccent);
  if (noAccentMapped !== undefined) {
    return noAccentMapped;
  }

  throw new Error(`Unrecognized day label: ${label}`);
}

export function extractUniqueDishNames(parsed: ParsedDiet): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const dayGroup of parsed.dayGroups) {
    for (const mealType of MEAL_TYPES) {
      for (const dishName of dayGroup.meals[mealType]) {
        const slug = toSlug(dishName);
        if (!seen.has(slug)) {
          seen.add(slug);
          unique.push(dishName);
        }
      }
    }
  }

  return unique;
}

export function extractUniqueRules(rules: string[]): Array<{
  text: string;
  normalized: string;
}> {
  const seen = new Set<string>();
  const unique: Array<{ text: string; normalized: string }> = [];

  for (const rule of rules) {
    const normalized = normalizeText(rule);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    unique.push({ text: rule, normalized });
  }

  return unique;
}

export function flattenPlanEntries(parsed: ParsedDiet): FlattenedPlanEntry[] {
  const entries: FlattenedPlanEntry[] = [];

  for (const dayGroup of parsed.dayGroups) {
    const dayIndexes = dayGroup.days.map(dayLabelToIndex);

    for (const dayIndex of dayIndexes) {
      for (const mealType of MEAL_TYPES) {
        for (const dishName of dayGroup.meals[mealType]) {
          entries.push({
            dayIndex,
            mealType,
            dishName,
            dishSlug: toSlug(dishName),
          });
        }
      }
    }
  }

  return entries;
}
