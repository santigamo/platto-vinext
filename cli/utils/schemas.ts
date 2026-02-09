import { z } from "zod";

export const MEAL_TYPES = [
  "desayuno",
  "almuerzo",
  "post_almuerzo",
  "comida",
  "merienda",
  "cena",
] as const;

export const mealTypeSchema = z.enum(MEAL_TYPES);

const mealsSchema = z
  .object({
    desayuno: z.array(z.string().min(1)),
    almuerzo: z.array(z.string().min(1)),
    post_almuerzo: z.array(z.string().min(1)),
    comida: z.array(z.string().min(1)),
    merienda: z.array(z.string().min(1)),
    cena: z.array(z.string().min(1)),
  })
  .strict();

export const parsedDietSchema = z
  .object({
    dayGroups: z
      .array(
        z
          .object({
            days: z.array(z.string().min(1)).min(1),
            meals: mealsSchema,
          })
          .strict(),
      )
      .min(1),
    rules: z.array(z.string().min(1)),
  })
  .strict();

export type MealType = z.infer<typeof mealTypeSchema>;
export type ParsedDiet = z.infer<typeof parsedDietSchema>;
