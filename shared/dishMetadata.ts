export const MEAL_TYPES = [
  "desayuno",
  "almuerzo",
  "post_almuerzo",
  "comida",
  "merienda",
  "cena",
] as const;

export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  desayuno: "Desayuno",
  almuerzo: "Almuerzo",
  post_almuerzo: "Post almuerzo",
  comida: "Comida",
  merienda: "Merienda",
  cena: "Cena",
};

export const DAY_NAMES_ES = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

export const DAY_NAMES_SHORT_ES = [
  "LUN",
  "MAR",
  "MIÉ",
  "JUE",
  "VIE",
  "SÁB",
] as const;

export const DISH_SEASONS = ["verano", "invierno", "any"] as const;
export type DishSeason = (typeof DISH_SEASONS)[number];
