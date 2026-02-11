import { z } from "zod";
import { toSlug } from "../../shared/normalize";
import { MEAL_TYPES, type MealType } from "./schemas";

const generatedMealsSchema = z
  .object({
    desayuno: z.array(z.string().min(1)).max(3),
    almuerzo: z.array(z.string().min(1)).max(3),
    post_almuerzo: z.array(z.string().min(1)).max(3),
    comida: z.array(z.string().min(1)).max(3),
    merienda: z.array(z.string().min(1)).max(3),
    cena: z.array(z.string().min(1)).max(3),
  })
  .strict();

const generatedDaySchema = z
  .object({
    dayIndex: z.number().int().min(0),
    meals: generatedMealsSchema,
  })
  .strict();

export const generatedPlanSchema = z.object({
  reasoning: z.string().optional(),
  days: z.array(generatedDaySchema).min(1),
});

export type GeneratedPlan = z.infer<typeof generatedPlanSchema>;

export type GeneratedDishAssignment = {
  dayIndex: number;
  mealType: MealType;
  dishSlug: string;
};

export function validateGeneratedPlanShape(plan: GeneratedPlan, days: number) {
  if (plan.days.length !== days) {
    throw new Error(
      `Generated plan days mismatch. expected=${days}, got=${plan.days.length}`,
    );
  }

  const seenDayIndexes = new Set<number>();
  for (const day of plan.days) {
    if (day.dayIndex >= days) {
      throw new Error(
        `Generated plan dayIndex out of range: dayIndex=${day.dayIndex}, days=${days}`,
      );
    }
    if (seenDayIndexes.has(day.dayIndex)) {
      throw new Error(`Generated plan has duplicate dayIndex=${day.dayIndex}`);
    }
    seenDayIndexes.add(day.dayIndex);
  }

  for (let dayIndex = 0; dayIndex < days; dayIndex += 1) {
    if (!seenDayIndexes.has(dayIndex)) {
      throw new Error(
        `Generated plan is incomplete: missing dayIndex=${dayIndex}`,
      );
    }
  }
}

export function assertGeneratedPlanSlugsExist(
  plan: GeneratedPlan,
  candidateSlugs: Set<string>,
) {
  for (const day of plan.days) {
    for (const mealType of MEAL_TYPES) {
      const slugs = day.meals[mealType];
      for (const slug of slugs) {
        const normalized = toSlug(slug);
        if (!candidateSlugs.has(normalized)) {
          throw new Error(
            `Generated plan references unknown slug "${slug}" at day=${day.dayIndex}, meal=${mealType}`,
          );
        }
      }
    }
  }
}

export function flattenGeneratedPlan(
  plan: GeneratedPlan,
): GeneratedDishAssignment[] {
  return plan.days
    .slice()
    .sort((a, b) => a.dayIndex - b.dayIndex)
    .flatMap((day) =>
      MEAL_TYPES.flatMap((mealType) =>
        day.meals[mealType].map((dishSlug) => ({
          dayIndex: day.dayIndex,
          mealType,
          dishSlug: toSlug(dishSlug),
        })),
      ),
    );
}
