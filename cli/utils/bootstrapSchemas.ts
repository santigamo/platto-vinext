import { z } from "zod";
import { DISH_SEASONS, MEAL_TYPES } from "../../shared/dishMetadata";
import { normalizeText } from "../../shared/normalize";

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
    const nameNormalized = normalizeText(value.name);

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

    // Portion sanity guardrails (per person, per serving). Keep these minimal and
    // targeted to prevent inflated shopping lists from obviously wrong servings.
    if (value.unit === "g") {
      if (
        (nameNormalized.includes("arroz") && value.quantity > 200) ||
        (nameNormalized.includes("arroz") &&
          nameNormalized.includes("sushi") &&
          value.quantity > 150)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Rice quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }

      if (
        (nameNormalized.includes("nori") ||
          nameNormalized.includes("alga nori")) &&
        value.quantity > 15
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Nori quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }

      if (
        (nameNormalized.includes("salsa de soja") ||
          (nameNormalized.includes("soja") &&
            (nameNormalized.includes("salsa") ||
              nameNormalized.includes("salsa-soja")))) &&
        value.quantity > 40
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Soy sauce quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }

      if (nameNormalized.includes("chocolate") && value.quantity > 40) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Chocolate quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }

      if (
        (nameNormalized.includes("proteina en polvo") ||
          nameNormalized.includes("protein powder")) &&
        value.quantity > 60
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Protein powder quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }

      if (nameNormalized.includes("gelatina") && value.quantity > 25) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Gelatin quantity looks unrealistic for one serving: ${value.quantity} g`,
          path: ["quantity"],
        });
      }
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
    mealTypes: z.array(z.enum(MEAL_TYPES)).min(1),
    season: z.enum(DISH_SEASONS),
  })
  .strict();

export type BootstrapDishPayload = z.infer<typeof bootstrapDishSchema>;
