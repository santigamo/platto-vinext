import type { ConvexHttpClient } from "convex/browser";

import { toSlug } from "../shared/normalize";
import { convertQuantity } from "../shared/units";
import {
  type BootstrapDishPayload,
  bootstrapDishSchema,
} from "./utils/bootstrapSchemas";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { askForConfirmation, parseBootstrapArgs, promptText } from "./utils/io";
import { parseJsonObject } from "./utils/json";
import { runLlm } from "./utils/llm";
import {
  appendPreferencesToSystemPrompt,
  loadPreferences,
  preferencesContextFor,
} from "./utils/preferences";
import { loadPrompt } from "./utils/prompts";

type BootstrapTargetDish = {
  _id: string;
  nameOriginal: string;
  slug: string;
};

async function main() {
  const args = parseBootstrapArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
  const env = loadEnv();
  const convexUrl = requireEnv(env.CONVEX_URL, "CONVEX_URL");
  const convex = createConvexClient(convexUrl);
  const preferences = await loadPreferences({
    pathOverride: args.preferencesPath ?? env.NUTRIPLAN_PREFERENCES,
  });

  for (const warning of preferences.warnings) {
    console.log(`[preferences] ${warning}`);
  }

  const targets = await resolveTargetDishes(
    convex,
    args.dish,
    args.unmapped,
    args.max,
  );
  if (targets.length === 0) {
    console.log("No dishes to process.");
    return;
  }

  console.log(`[bootstrap] ${targets.length} dishes to process.`);
  if (!args.yes) {
    const confirmed = await askForConfirmation("Proceed with bootstrap now?");
    if (!confirmed) {
      console.log("Cancelled by user.");
      return;
    }
  }

  const activeRules = await convex.query(convexFunctions.rules.listActive, {});
  const rulesContext =
    activeRules.length > 0
      ? `\n\nDiet rules (must be respected when choosing ingredients):\n${activeRules.map((r) => `- ${r.text}`).join("\n")}`
      : "";

  const prompt = await loadPrompt("bootstrap-dish.txt");
  const promptWithPreferences = appendPreferencesToSystemPrompt(
    prompt + rulesContext,
    preferencesContextFor("bootstrap", preferences),
  );
  let processed = 0;
  let failures = 0;

  for (let i = 0; i < targets.length; i += 1) {
    const dish = targets[i];
    const progress = `(${i + 1}/${targets.length})`;
    console.log(`[bootstrap] ${progress} "${dish.nameOriginal}"...`);
    try {
      const payload = await bootstrapDishWithRetries({
        dishName: dish.nameOriginal,
        prompt: promptWithPreferences,
        retries: args.maxRetries,
        provider: env.LLM_PROVIDER,
        model: env.LLM_MODEL,
      });

      const finalPayload = await maybeEditPayload(payload, args.edit);
      await persistDishBootstrap(convex, dish, finalPayload);

      processed += 1;
      console.log(
        `[bootstrap] ${progress} OK (${finalPayload.ingredients.length} ingredients)`,
      );
    } catch (error) {
      failures += 1;
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        `[bootstrap] ${progress} FAILED "${dish.nameOriginal}": ${message}`,
      );
    }
  }

  console.log(`[bootstrap] Done. Processed=${processed}, Failed=${failures}.`);
  if (failures > 0) {
    process.exitCode = 1;
  }
}

async function resolveTargetDishes(
  convex: ConvexHttpClient,
  dishName: string | undefined,
  unmapped: boolean,
  max: number | undefined,
): Promise<BootstrapTargetDish[]> {
  if (dishName) {
    const slug = toSlug(dishName);
    const dish = await convex.query(convexFunctions.dishes.getBySlug, { slug });
    if (!dish) {
      throw new Error(`Dish not found: ${dishName}`);
    }
    return [dish];
  }

  if (unmapped) {
    return await convex.query(convexFunctions.dishes.listUnmapped, {
      limit: max,
    });
  }

  return await convex.query(convexFunctions.dishes.list, { limit: max });
}

async function bootstrapDishWithRetries(params: {
  dishName: string;
  prompt: string;
  retries: number;
  provider: string;
  model: string;
}): Promise<BootstrapDishPayload> {
  const attempts = params.retries + 1;
  let lastError = "none";
  let lastOutput = "";

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    console.log(
      `  [bootstrap] LLM attempt ${attempt}/${attempts} for "${params.dishName}"...`,
    );
    const userPrompt = [
      `Dish: ${params.dishName}`,
      "Return ONLY JSON with ingredients, totalMacros, mealTypes, and season.",
      attempt > 1 ? `Validation error from previous attempt: ${lastError}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    let rawModelOutput: string;
    try {
      const result = await runLlm({
        provider: params.provider,
        model: params.model,
        systemPrompt: params.prompt,
        userPrompt,
      });
      rawModelOutput = result.text;
    } catch (llmError) {
      lastError =
        llmError instanceof Error ? llmError.message : String(llmError);
      console.error(
        `  [bootstrap] LLM call failed (attempt ${attempt}/${attempts}): ${lastError}`,
      );
      if (attempt === attempts) {
        break;
      }
      continue;
    }
    lastOutput = rawModelOutput;

    try {
      const parsed = parseJsonObject(rawModelOutput);
      return bootstrapDishSchema.parse(parsed);
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.error(
        `  [bootstrap] Validation failed (attempt ${attempt}/${attempts}): ${lastError}`,
      );
      if (attempt === attempts) {
        break;
      }
    }
  }

  throw new Error(
    `Bootstrap LLM output validation failed after ${attempts} attempts: ${lastError}. Last output: ${lastOutput.slice(0, 500)}`,
  );
}

async function maybeEditPayload(
  payload: BootstrapDishPayload,
  editEnabled: boolean,
): Promise<BootstrapDishPayload> {
  if (!editEnabled) {
    return payload;
  }

  console.log("Suggested payload:");
  console.log(JSON.stringify(payload, null, 2));
  const answer = await promptText(
    "Press Enter to accept, or paste a replacement JSON payload: ",
  );
  if (!answer.trim()) {
    return payload;
  }
  const edited = parseJsonObject(answer);
  return bootstrapDishSchema.parse(edited);
}

async function persistDishBootstrap(
  convex: ConvexHttpClient,
  dish: BootstrapTargetDish,
  payload: BootstrapDishPayload,
) {
  const normalizedPayload = await normalizeUnitsAgainstCanonical(
    convex,
    payload,
  );
  for (const ingredient of normalizedPayload.ingredients) {
    const ingredientResult = await convex.mutation(
      convexFunctions.ingredients.upsert,
      {
        name: ingredient.name,
        slug: toSlug(ingredient.name),
        category: ingredient.category,
        canonicalUnit: ingredient.unit,
      },
    );

    await convex.mutation(convexFunctions.dishIngredients.upsert, {
      dishId: dish._id,
      ingredientId: ingredientResult.ingredientId,
      quantity: ingredient.quantity,
      unit: ingredient.unit,
    });
  }

  await convex.mutation(convexFunctions.dishes.setTotalMacros, {
    dishId: dish._id,
    totalMacros: normalizedPayload.totalMacros,
  });

  await convex.mutation(convexFunctions.dishes.setMetadata, {
    dishId: dish._id,
    mealTypes: normalizedPayload.mealTypes,
    season: normalizedPayload.season,
  });
}

async function normalizeUnitsAgainstCanonical(
  convex: ConvexHttpClient,
  payload: BootstrapDishPayload,
): Promise<BootstrapDishPayload> {
  const nextIngredients: BootstrapDishPayload["ingredients"] = [];
  for (const ingredient of payload.ingredients) {
    const slug = toSlug(ingredient.name);
    const existing = await convex.query(convexFunctions.ingredients.getBySlug, {
      slug,
    });

    if (
      !existing?.canonicalUnit ||
      existing.canonicalUnit === ingredient.unit
    ) {
      nextIngredients.push(ingredient);
      continue;
    }

    const converted = convertQuantity({
      quantity: ingredient.quantity,
      fromUnit: ingredient.unit,
      toUnit: existing.canonicalUnit,
      conversions: {
        gramsPerUnit: existing.gramsPerUnit,
        gramsPerMl: existing.gramsPerMl,
      },
    });

    if (!converted.ok) {
      throw new Error(
        [
          "Bootstrap produced an ingredient with a unit that conflicts with the ingredient canonicalUnit.",
          `Ingredient: ${existing.name} [${existing.slug}]`,
          `Incoming: ${ingredient.quantity} ${ingredient.unit}`,
          `Expected canonicalUnit: ${existing.canonicalUnit}`,
          `Conversion failed: ${converted.reason}`,
          "Fix by re-running bootstrap with the correct unit, or set conversions via `ingredients:setConversions`.",
        ].join("\n"),
      );
    }

    nextIngredients.push({
      ...ingredient,
      unit: existing.canonicalUnit,
      quantity: converted.quantity,
    });
  }

  return {
    ...payload,
    ingredients: nextIngredients,
  };
}

main().catch((error) => {
  console.error(
    "bootstrap failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
