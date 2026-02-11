import type { ConvexHttpClient } from "convex/browser";

import { toSlug } from "../shared/normalize";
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
        apiKey: requireEnv(env.AI_GATEWAY_API_KEY, "AI_GATEWAY_API_KEY"),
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
      console.error(`[bootstrap] ${progress} FAILED "${dish.nameOriginal}": ${message}`);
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
  apiKey: string;
  model: string;
}): Promise<BootstrapDishPayload> {
  const attempts = params.retries + 1;
  let lastError = "none";
  let lastOutput = "";

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    console.log(`  [bootstrap] LLM attempt ${attempt}/${attempts} for "${params.dishName}"...`);
    const userPrompt = [
      `Dish: ${params.dishName}`,
      "Return ONLY JSON with ingredients and totalMacros.",
      attempt > 1 ? `Validation error from previous attempt: ${lastError}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    let rawModelOutput: string;
    try {
      rawModelOutput = await runLlm({
        provider: params.provider,
        apiKey: params.apiKey,
        model: params.model,
        systemPrompt: params.prompt,
        userPrompt,
      });
    } catch (llmError) {
      lastError =
        llmError instanceof Error ? llmError.message : String(llmError);
      console.error(`  [bootstrap] LLM call failed (attempt ${attempt}/${attempts}): ${lastError}`);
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
      console.error(`  [bootstrap] Validation failed (attempt ${attempt}/${attempts}): ${lastError}`);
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
  for (const ingredient of payload.ingredients) {
    const ingredientResult = await convex.mutation(
      convexFunctions.ingredients.upsert,
      {
        name: ingredient.name,
        slug: toSlug(ingredient.name),
        category: ingredient.category,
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
    totalMacros: payload.totalMacros,
  });
}

main().catch((error) => {
  console.error("bootstrap failed:", error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
