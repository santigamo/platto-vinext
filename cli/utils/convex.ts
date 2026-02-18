import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

export function createConvexClient(url: string): ConvexHttpClient {
  return new ConvexHttpClient(url);
}

export const convexFunctions = {
  admin: {
    wipeAll: makeFunctionReference<
      "mutation",
      Record<string, never>,
      Record<string, number>
    >("admin:wipeAll"),
    normalizeIngredientUnits: makeFunctionReference<
      "mutation",
      { dryRun?: boolean; maxConflicts?: number },
      {
        dryRun: boolean;
        scannedRelations: number;
        patchedIngredients: number;
        patchedRelations: number;
        conflictsCount: number;
        conflicts: Array<{
          dishId: string;
          dishName: string;
          ingredientId: string;
          ingredientSlug: string;
          from: string;
          to: string;
          reason: string;
        }>;
      }
    >("admin:normalizeIngredientUnits"),
    backfillDishMetadataDefaults: makeFunctionReference<
      "mutation",
      { dryRun?: boolean },
      { dryRun: boolean; scanned: number; patched: number }
    >("admin:backfillDishMetadataDefaults"),
  },
  imports: {
    getByImportKey: makeFunctionReference<
      "query",
      { importKey: string },
      { _id: string; status: string } | null
    >("imports:getByImportKey"),
    upsert: makeFunctionReference<
      "mutation",
      {
        importKey: string;
        filePath: string;
        provider: string;
        promptVersion: string;
        promptHash?: string;
        rawOcrText?: string;
        rawModelOutput?: string;
        status: "pending" | "success" | "failed";
      },
      { importId: string; created: boolean }
    >("imports:upsert"),
    listRecent: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{
        _id: string;
        importKey: string;
        filePath: string;
        provider: string;
        promptVersion: string;
        promptHash?: string;
        status: "pending" | "success" | "failed";
        createdAt: number;
      }>
    >("imports:listRecent"),
  },
  dishes: {
    getById: makeFunctionReference<
      "query",
      { dishId: string },
      { _id: string; nameOriginal: string; slug: string } | null
    >("dishes:getById"),
    getBySlug: makeFunctionReference<
      "query",
      { slug: string },
      { _id: string; nameOriginal: string; slug: string } | null
    >("dishes:getBySlug"),
    list: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{ _id: string; nameOriginal: string; slug: string }>
    >("dishes:list"),
    listUnmapped: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{ _id: string; nameOriginal: string; slug: string }>
    >("dishes:listUnmapped"),
    listForPlanning: makeFunctionReference<
      "query",
      { allowUnmapped: boolean; excludedIngredientSlugs: string[] },
      Array<{
        _id: string;
        nameOriginal: string;
        slug: string;
        mapped: boolean;
        ingredientSlugs: string[];
        mealTypes: Array<
          | "desayuno"
          | "almuerzo"
          | "post_almuerzo"
          | "comida"
          | "merienda"
          | "cena"
        >;
        season?: "verano" | "invierno" | "any";
        totalMacros?: {
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
        };
      }>
    >("dishes:listForPlanning"),
    upsert: makeFunctionReference<
      "mutation",
      {
        nameOriginal: string;
        slug?: string;
        totalMacros?: {
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
        };
      },
      { dishId: string; slug: string; created: boolean }
    >("dishes:upsert"),
    rename: makeFunctionReference<
      "mutation",
      { dishId: string; nameOriginal: string },
      { ok: true } | { ok: false; reason: string }
    >("dishes:rename"),
    setTotalMacros: makeFunctionReference<
      "mutation",
      {
        dishId: string;
        totalMacros: {
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
        };
      },
      { dishId: string }
    >("dishes:setTotalMacros"),
    setMetadata: makeFunctionReference<
      "mutation",
      {
        dishId: string;
        mealTypes: Array<
          | "desayuno"
          | "almuerzo"
          | "post_almuerzo"
          | "comida"
          | "merienda"
          | "cena"
        >;
        season?: "verano" | "invierno" | "any";
      },
      { dishId: string }
    >("dishes:setMetadata"),
  },
  ingredients: {
    getBySlug: makeFunctionReference<
      "query",
      { slug: string },
      {
        _id: string;
        name: string;
        slug: string;
        category: string;
        canonicalUnit?: "g" | "ml" | "unidad";
        gramsPerUnit?: number;
        gramsPerMl?: number;
        createdAt: number;
      } | null
    >("ingredients:getBySlug"),
    list: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{
        _id: string;
        name: string;
        slug: string;
        category: string;
        canonicalUnit?: "g" | "ml" | "unidad";
        gramsPerUnit?: number;
        gramsPerMl?: number;
        createdAt: number;
      }>
    >("ingredients:list"),
    upsert: makeFunctionReference<
      "mutation",
      {
        name: string;
        slug?: string;
        category: string;
        canonicalUnit?: "g" | "ml" | "unidad";
      },
      { ingredientId: string; slug: string; created: boolean }
    >("ingredients:upsert"),
    setConversions: makeFunctionReference<
      "mutation",
      {
        slug: string;
        canonicalUnit?: "g" | "ml" | "unidad";
        gramsPerUnit?: number;
        gramsPerMl?: number;
      },
      { ingredientId: string }
    >("ingredients:setConversions"),
    deleteAll: makeFunctionReference<
      "mutation",
      Record<string, never>,
      { deleted: number }
    >("ingredients:deleteAll"),
  },
  dishIngredients: {
    listByDishWithIngredient: makeFunctionReference<
      "query",
      { dishId: string },
      Array<{
        relationId: string;
        dishId: string;
        ingredientId: string;
        quantity: number;
        unit: "g" | "ml" | "unidad";
        ingredient: {
          _id: string;
          name: string;
          slug: string;
          category: string;
          canonicalUnit?: "g" | "ml" | "unidad";
          gramsPerUnit?: number;
          gramsPerMl?: number;
        } | null;
      }>
    >("dishIngredients:listByDishWithIngredient"),
    upsert: makeFunctionReference<
      "mutation",
      {
        dishId: string;
        ingredientId: string;
        quantity: number;
        unit: "g" | "ml" | "unidad";
      },
      { relationId: string; created: boolean }
    >("dishIngredients:upsert"),
    deleteAllForDish: makeFunctionReference<
      "mutation",
      { dishId: string },
      { deleted: number }
    >("dishIngredients:deleteAllForDish"),
  },
  rules: {
    list: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{
        _id: string;
        text: string;
        normalized: string;
        active: boolean;
        createdAt: number;
      }>
    >("rules:list"),
    listActive: makeFunctionReference<
      "query",
      Record<string, never>,
      Array<{ _id: string; text: string; normalized: string; active: boolean }>
    >("rules:listActive"),
    getByNormalized: makeFunctionReference<
      "query",
      { normalized: string },
      { _id: string; normalized: string } | null
    >("rules:getByNormalized"),
    upsert: makeFunctionReference<
      "mutation",
      { text: string; normalized?: string; active?: boolean },
      { ruleId: string; normalized: string; created: boolean }
    >("rules:upsert"),
  },
  dietPlans: {
    list: makeFunctionReference<
      "query",
      { limit?: number },
      Array<{
        _id: string;
        startDateISO: string;
        tz: string;
        source: string;
        people?: number;
        reasoning?: string;
        active: boolean;
        createdAt: number;
      }>
    >("dietPlans:list"),
    getActive: makeFunctionReference<
      "query",
      Record<string, never>,
      {
        _id: string;
        startDateISO: string;
        tz: string;
        source: string;
        people?: number;
        reasoning?: string;
        active: boolean;
      } | null
    >("dietPlans:getActive"),
    create: makeFunctionReference<
      "mutation",
      {
        startDateISO: string;
        tz: string;
        source: string;
        people?: number;
        reasoning?: string;
        active?: boolean;
      },
      { planId: string }
    >("dietPlans:create"),
    upsertBySource: makeFunctionReference<
      "mutation",
      {
        startDateISO: string;
        tz: string;
        source: string;
        people?: number;
        active?: boolean;
      },
      { planId: string; created: boolean }
    >("dietPlans:upsertBySource"),
  },
  dietPlanEntries: {
    listByPlan: makeFunctionReference<
      "query",
      { planId: string },
      Array<{
        _id: string;
        planId: string;
        dayIndex: number;
        mealType: string;
        dishId: string;
        notes?: string;
      }>
    >("dietPlanEntries:listByPlan"),
    replaceForPlan: makeFunctionReference<
      "mutation",
      {
        planId: string;
        entries: Array<{
          dayIndex: number;
          mealType: string;
          dishId: string;
          notes?: string;
        }>;
      },
      { replaced: number; removed: number }
    >("dietPlanEntries:replaceForPlan"),
  },
};
