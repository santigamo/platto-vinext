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
  .superRefine((value, ctx) => {
    if (value.category === "bebidas" && value.unit !== "ml") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `unit must be "ml" for category "${value.category}"`,
        path: ["unit"],
      });
    }

    if (value.category === "huevos" && value.unit !== "unidad") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `unit must be "unidad" for category "${value.category}"`,
        path: ["unit"],
      });
    }

    const allowsUnidad = value.category === "huevos";
    if (!allowsUnidad && value.unit === "unidad") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `"unidad" is only allowed for category "huevos"`,
        path: ["unit"],
      });
    }

    const allowsMl =
      value.category === "bebidas" || value.category === "lacteos";
    if (!allowsMl && value.unit === "ml") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `"ml" is only allowed for categories "bebidas" and "lacteos"`,
        path: ["unit"],
      });
    }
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
