import { z } from "zod";

export const BOOTSTRAP_UNITS = ["g", "ml", "unidad"] as const;
export const BOOTSTRAP_CATEGORIES = [
  "carnes",
  "pescados",
  "huevos",
  "lacteos",
  "legumbres",
  "cereales",
  "tuberculos",
  "verduras",
  "frutas",
  "frutos_secos",
  "semillas",
  "grasas",
  "condimentos",
  "bebidas",
  "otros",
] as const;

const ingredientSchema = z
  .object({
    name: z.string().min(1),
    quantity: z.number().positive(),
    unit: z.enum(BOOTSTRAP_UNITS),
    category: z.enum(BOOTSTRAP_CATEGORIES),
  })
  .strict();

export const bootstrapDishSchema = z
  .object({
    ingredients: z.array(ingredientSchema).min(1),
    totalMacros: z
      .object({
        calories: z.number().nonnegative(),
        protein: z.number().nonnegative(),
        carbs: z.number().nonnegative(),
        fat: z.number().nonnegative(),
      })
      .strict(),
  })
  .strict();

export type BootstrapDishPayload = z.infer<typeof bootstrapDishSchema>;
