import { z } from "zod";
import { MEAL_TYPES, type MealType } from "../../shared/dishMetadata";

export { MEAL_TYPES };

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

export type { MealType };
export type ParsedDiet = z.infer<typeof parsedDietSchema>;
