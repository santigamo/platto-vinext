import type { MealType } from "../../shared/dishMetadata";

export function getDayIndex(startDateISO: string): number {
  const start = new Date(`${startDateISO}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - start.getTime()) / 86400000);
}

export function getCurrentMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 10) return "desayuno";
  if (hour < 12) return "almuerzo";
  if (hour < 13) return "post_almuerzo";
  if (hour < 16) return "comida";
  if (hour < 19) return "merienda";
  return "cena";
}
