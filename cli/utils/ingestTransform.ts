import { normalizeText, toSlug } from "../../shared/normalize";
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
  const normalizedRaw = normalizeText(label);
  if (!normalizedRaw) {
    throw new Error("Invalid empty day label");
  }

  const numericDay = Number.parseInt(normalizedRaw, 10);
  if (Number.isFinite(numericDay)) {
    if (numericDay >= 0 && numericDay <= 6) {
      return numericDay;
    }
    if (numericDay >= 1 && numericDay <= 7) {
      return numericDay - 1;
    }
  }

  const mapped = DAY_INDEX_MAP.get(normalizedRaw);
  if (mapped !== undefined) {
    return mapped;
  }

  const normalized = normalizedRaw
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
  const normalizedKey = normalized.replace(/[^a-z]/g, "");
  if (!normalizedKey) {
    throw new Error(`Unrecognized day label: ${label}`);
  }

  const noAccentMapped = DAY_INDEX_MAP.get(normalizedKey);
  if (noAccentMapped !== undefined) {
    return noAccentMapped;
  }

  const prefixRules: Array<[string, number]> = [
    ["lunes", 0],
    ["lun", 0],
    ["monday", 0],
    ["mon", 0],
    ["martes", 1],
    ["mar", 1],
    ["tuesday", 1],
    ["tue", 1],
    ["miercoles", 2],
    ["miercol", 2],
    ["mierc", 2],
    ["mier", 2],
    ["mie", 2],
    ["wednesday", 2],
    ["wed", 2],
    ["jueves", 3],
    ["jue", 3],
    ["thursday", 3],
    ["thu", 3],
    ["viernes", 4],
    ["vie", 4],
    ["friday", 4],
    ["fri", 4],
    ["sabado", 5],
    ["saba", 5],
    ["sab", 5],
    ["saturday", 5],
    ["sat", 5],
    ["domingo", 6],
    ["dom", 6],
    ["sunday", 6],
    ["sun", 6],
  ];

  for (const [prefix, dayIndex] of prefixRules) {
    if (normalizedKey.startsWith(prefix)) {
      return dayIndex;
    }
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
