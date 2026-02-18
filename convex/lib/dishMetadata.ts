import { v } from "convex/values";
import {
  DISH_SEASONS,
  type DishSeason,
  MEAL_TYPES,
  type MealType,
} from "../../shared/dishMetadata";

export { DISH_SEASONS, MEAL_TYPES };
export type { DishSeason, MealType };

export const mealTypeValidator = v.union(
  v.literal(MEAL_TYPES[0]),
  v.literal(MEAL_TYPES[1]),
  v.literal(MEAL_TYPES[2]),
  v.literal(MEAL_TYPES[3]),
  v.literal(MEAL_TYPES[4]),
  v.literal(MEAL_TYPES[5]),
);

export const mealTypesValidator = v.array(mealTypeValidator);

export const dishSeasonValidator = v.union(
  v.literal(DISH_SEASONS[0]),
  v.literal(DISH_SEASONS[1]),
  v.literal(DISH_SEASONS[2]),
);

export function normalizeMealTypes(mealTypes: MealType[]): MealType[] {
  const set = new Set(mealTypes);
  return MEAL_TYPES.filter((mealType) => set.has(mealType));
}
