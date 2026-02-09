import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

export function createConvexClient(url: string): ConvexHttpClient {
  return new ConvexHttpClient(url);
}

export const convexFunctions = {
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
        rawOcrText?: string;
        rawModelOutput?: string;
        status: "pending" | "success" | "failed";
      },
      { importId: string; created: boolean }
    >("imports:upsert"),
  },
  dishes: {
    getBySlug: makeFunctionReference<
      "query",
      { slug: string },
      { _id: string; slug: string } | null
    >("dishes:getBySlug"),
    upsert: makeFunctionReference<
      "mutation",
      { nameOriginal: string; slug?: string },
      { dishId: string; slug: string; created: boolean }
    >("dishes:upsert"),
  },
  rules: {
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
    upsertBySource: makeFunctionReference<
      "mutation",
      { startDateISO: string; tz: string; source: string; active?: boolean },
      { planId: string; created: boolean }
    >("dietPlans:upsertBySource"),
  },
  dietPlanEntries: {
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
