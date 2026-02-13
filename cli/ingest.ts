import { readFile } from "node:fs/promises";
import path from "node:path";

import type { ConvexHttpClient } from "convex/browser";

import { toSlug } from "../shared/normalize";
import { mapWithConcurrency, parseConcurrency } from "./utils/concurrency";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { buildImportKey } from "./utils/hash";
import {
  extractUniqueDishNames,
  extractUniqueRules,
  flattenPlanEntries,
} from "./utils/ingestTransform";
import { askForConfirmation, parseIngestArgs } from "./utils/io";
import { parseJsonObject } from "./utils/json";
import { runLlm } from "./utils/llm";
import { runOcr } from "./utils/ocr";
import {
  appendPreferencesToSystemPrompt,
  loadPreferences,
  preferencesContextFor,
} from "./utils/preferences";
import { loadVersionedPrompt } from "./utils/prompts";
import { type ParsedDiet, parsedDietSchema } from "./utils/schemas";

const DEFAULT_CONVEX_CONCURRENCY = 5;

type ParseDietResult = {
  parsedDiet: ParsedDiet;
  rawModelOutput: string;
};

async function main() {
  const args = parseIngestArgs(process.argv.slice(2).filter((a) => a !== "--"));
  const env = loadEnv();
  const convexConcurrency = parseConcurrency(
    env.NUTRIPLAN_INGEST_CONCURRENCY,
    DEFAULT_CONVEX_CONCURRENCY,
    "NUTRIPLAN_INGEST_CONCURRENCY",
  );
  const imagePath = path.resolve(args.imagePath);

  await assertFileExists(imagePath);

  if (args.ocrOnly) {
    console.log("[ingest] Running OCR (ocr-only)...");
    const ocrText = await runOcr({
      provider: env.OCR_PROVIDER,
      apiKey: requireEnv(env.MISTRAL_API_KEY, "MISTRAL_API_KEY"),
      model: env.MISTRAL_OCR_MODEL,
      imagePath,
    });

    console.log("--- OCR output ---");
    console.log(ocrText);
    console.log("--- End OCR output ---\n");
    return;
  }

  let ocrTextOverride: string | null = null;
  if (args.ocrTextPath) {
    const raw = (await readFile(args.ocrTextPath, "utf8")).trim();
    // Strip OCR output delimiters produced by --ocr-only
    const startTag = "--- OCR output ---";
    const endTag = "--- End OCR output ---";
    const si = raw.indexOf(startTag);
    const ei = raw.indexOf(endTag);
    ocrTextOverride =
      si !== -1 && ei !== -1 ? raw.slice(si + startTag.length, ei).trim() : raw;
    if (!ocrTextOverride) {
      throw new Error(`OCR text file is empty: ${args.ocrTextPath}`);
    }
    console.log(`[ingest] Using OCR text override from ${args.ocrTextPath}`);
  }

  const promptArtifact = await loadVersionedPrompt(
    "parse-diet-image",
    args.promptVersion,
  );
  const preferences = await loadPreferences({
    pathOverride: args.preferencesPath ?? env.NUTRIPLAN_PREFERENCES,
  });
  for (const warning of preferences.warnings) {
    console.log(`[preferences] ${warning}`);
  }
  const prompt = appendPreferencesToSystemPrompt(
    promptArtifact.prompt,
    preferencesContextFor("ingest", preferences),
  );
  const importKey = await buildImportKey({
    imagePath,
    ocrProvider: env.OCR_PROVIDER,
    promptVersion: args.promptVersion,
  });

  const convex = buildConvexClient(env.CONVEX_URL, args.dryRun);
  const existingImport = convex
    ? await convex.query(convexFunctions.imports.getByImportKey, { importKey })
    : null;

  if (existingImport && !args.force) {
    console.log(
      `Import already exists for key ${importKey} with status "${existingImport.status}". Use --force to re-ingest.`,
    );
    return;
  }

  const ocrText = ocrTextOverride
    ? ocrTextOverride
    : await (async () => {
        console.log("[ingest] Running OCR...");
        return await runOcr({
          provider: env.OCR_PROVIDER,
          apiKey: requireEnv(env.MISTRAL_API_KEY, "MISTRAL_API_KEY"),
          model: env.MISTRAL_OCR_MODEL,
          imagePath,
        });
      })();

  console.log("--- OCR output ---");
  console.log(ocrText);
  console.log("--- End OCR output ---\n");

  const parseResult = await parseDietWithRetries({
    ocrText,
    prompt,
    retries: args.maxRetries,
    provider: env.LLM_PROVIDER,
    model: env.LLM_MODEL,
  });

  const uniqueDishes = extractUniqueDishNames(parseResult.parsedDiet).map(
    (dishName) => ({
      nameOriginal: dishName,
      slug: toSlug(dishName),
    }),
  );
  const uniqueRules = extractUniqueRules(parseResult.parsedDiet.rules);

  const previewStartedAt = Date.now();
  const preview = convex
    ? await buildPreview(convex, uniqueDishes, uniqueRules, convexConcurrency)
    : null;
  if (convex) {
    console.log(
      `[ingest] Preview checks done in ${Date.now() - previewStartedAt}ms (concurrency=${convexConcurrency}).`,
    );
  }
  printPreview({
    importKey,
    dryRun: args.dryRun,
    uniqueDishes,
    uniqueRules,
    parsedDiet: parseResult.parsedDiet,
    preview,
  });

  if (args.dryRun) {
    console.log("Dry-run complete. No DB changes were applied.");
    return;
  }

  if (!convex) {
    throw new Error("CONVEX_URL is required when --dry-run is not used.");
  }

  if (!args.yes) {
    const confirmed = await askForConfirmation(
      "Apply ingestion and write to Convex now?",
    );
    if (!confirmed) {
      console.log("Cancelled by user.");
      return;
    }
  }

  console.log("[ingest] Persisting to DB...");
  const persistStartedAt = Date.now();
  await persistIngestion({
    convex,
    imagePath,
    importKey,
    provider: env.OCR_PROVIDER,
    promptVersion: args.promptVersion,
    promptHash: promptArtifact.hash,
    parsedDiet: parseResult.parsedDiet,
    uniqueDishes,
    uniqueRules,
    storeRaw: args.storeRaw,
    rawOcrText: ocrText,
    rawModelOutput: parseResult.rawModelOutput,
    tz: env.NUTRIPLAN_TZ,
    convexConcurrency,
  });
  console.log(
    `[ingest] Persisting done in ${Date.now() - persistStartedAt}ms (concurrency=${convexConcurrency}).`,
  );

  const dishCount = extractUniqueDishNames(parseResult.parsedDiet).length;
  const ruleCount = extractUniqueRules(parseResult.parsedDiet.rules).length;
  console.log(`[ingest] Done. ${dishCount} dishes, ${ruleCount} rules.`);
}

function buildConvexClient(
  convexUrl: string | undefined,
  dryRun: boolean,
): ConvexHttpClient | null {
  if (!convexUrl) {
    if (dryRun) {
      console.log("CONVEX_URL is not set. Running dry-run without DB checks.");
      return null;
    }
    throw new Error("CONVEX_URL is required for non dry-run execution.");
  }
  return createConvexClient(convexUrl);
}

async function parseDietWithRetries(params: {
  ocrText: string;
  prompt: string;
  retries: number;
  provider: string;
  model: string;
}): Promise<ParseDietResult> {
  let lastError = "none";
  let lastModelOutput = "";
  const attempts = params.retries + 1;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    console.log(`[ingest] LLM attempt ${attempt}/${attempts}...`);
    const userPrompt = [
      "OCR text:",
      params.ocrText,
      "",
      "Return ONLY the required JSON object. No markdown.",
      attempt > 1 ? `Previous validation error: ${lastError}` : "",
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
        `[ingest] LLM call failed (attempt ${attempt}/${attempts}): ${lastError}`,
      );
      if (attempt === attempts) {
        throw new Error(
          `LLM call failed after ${attempts} attempts: ${lastError}`,
        );
      }
      continue;
    }
    lastModelOutput = rawModelOutput;

    try {
      const parsedJson = parseJsonObject(rawModelOutput);
      const parsedDiet = parsedDietSchema.parse(parsedJson);
      return { parsedDiet, rawModelOutput };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.error(
        `[ingest] Validation failed (attempt ${attempt}/${attempts}): ${lastError}`,
      );
      if (attempt === attempts) {
        throw new Error(
          `LLM output validation failed after ${attempts} attempts: ${lastError}`,
        );
      }
    }
  }

  throw new Error(
    `LLM output validation failed after ${attempts} attempts: ${lastError}\nLast model output: ${lastModelOutput}`,
  );
}

async function buildPreview(
  convex: ConvexHttpClient,
  uniqueDishes: Array<{ nameOriginal: string; slug: string }>,
  uniqueRules: Array<{ text: string; normalized: string }>,
  convexConcurrency: number,
): Promise<{
  existingDishCount: number;
  existingRuleCount: number;
}> {
  const [existingDishes, existingRules] = await Promise.all([
    mapWithConcurrency(uniqueDishes, convexConcurrency, async (dish) => {
      const existing = await convex.query(convexFunctions.dishes.getBySlug, {
        slug: dish.slug,
      });
      return Boolean(existing);
    }),
    mapWithConcurrency(uniqueRules, convexConcurrency, async (rule) => {
      const existing = await convex.query(
        convexFunctions.rules.getByNormalized,
        {
          normalized: rule.normalized,
        },
      );
      return Boolean(existing);
    }),
  ]);

  const existingDishCount = existingDishes.filter(Boolean).length;
  const existingRuleCount = existingRules.filter(Boolean).length;

  return { existingDishCount, existingRuleCount };
}

function printPreview(params: {
  importKey: string;
  dryRun: boolean;
  uniqueDishes: Array<{ nameOriginal: string; slug: string }>;
  uniqueRules: Array<{ text: string; normalized: string }>;
  parsedDiet: ParsedDiet;
  preview: { existingDishCount: number; existingRuleCount: number } | null;
}) {
  const totalDayGroups = params.parsedDiet.dayGroups.length;
  const totalEntries = flattenPlanEntries(params.parsedDiet).length;

  console.log(`Import key: ${params.importKey}`);
  console.log(`Mode: ${params.dryRun ? "dry-run" : "write"}`);
  console.log(`Day groups: ${totalDayGroups}`);
  console.log(`Plan entries: ${totalEntries}`);
  console.log(`Unique dishes: ${params.uniqueDishes.length}`);
  console.log(`Unique rules: ${params.uniqueRules.length}`);
  if (params.preview) {
    console.log(
      `Existing dishes: ${params.preview.existingDishCount}; new dishes: ${params.uniqueDishes.length - params.preview.existingDishCount}`,
    );
    console.log(
      `Existing rules: ${params.preview.existingRuleCount}; new rules: ${params.uniqueRules.length - params.preview.existingRuleCount}`,
    );
  }
}

async function persistIngestion(params: {
  convex: ConvexHttpClient;
  imagePath: string;
  importKey: string;
  provider: string;
  promptVersion: string;
  promptHash?: string;
  parsedDiet: ParsedDiet;
  uniqueDishes: Array<{ nameOriginal: string; slug: string }>;
  uniqueRules: Array<{ text: string; normalized: string }>;
  storeRaw: boolean;
  rawOcrText: string;
  rawModelOutput: string;
  tz: string;
  convexConcurrency: number;
}) {
  const importArgs = {
    importKey: params.importKey,
    filePath: params.imagePath,
    provider: params.provider,
    promptVersion: params.promptVersion,
    promptHash: params.promptHash,
    rawOcrText: params.storeRaw ? params.rawOcrText : undefined,
    rawModelOutput: params.storeRaw ? params.rawModelOutput : undefined,
  };

  await params.convex.mutation(convexFunctions.imports.upsert, {
    ...importArgs,
    status: "pending",
  });

  try {
    await mapWithConcurrency(
      params.uniqueRules,
      params.convexConcurrency,
      async (rule) => {
        await params.convex.mutation(convexFunctions.rules.upsert, {
          text: rule.text,
          normalized: rule.normalized,
          active: true,
        });
      },
    );

    const upsertedDishes = await mapWithConcurrency(
      params.uniqueDishes,
      params.convexConcurrency,
      async (dish) => {
        const upsertedDish = await params.convex.mutation(
          convexFunctions.dishes.upsert,
          {
            nameOriginal: dish.nameOriginal,
            slug: dish.slug,
          },
        );
        return { slug: dish.slug, dishId: upsertedDish.dishId };
      },
    );

    const dishIdBySlug = new Map<string, string>();
    for (const upsertedDish of upsertedDishes) {
      dishIdBySlug.set(upsertedDish.slug, upsertedDish.dishId);
    }

    const startDateISO = currentDateInTz(params.tz);
    const source = `import:${params.importKey}`;
    const upsertedPlan = await params.convex.mutation(
      convexFunctions.dietPlans.upsertBySource,
      {
        startDateISO,
        tz: params.tz,
        source,
        active: true,
      },
    );

    const flattenedEntries = flattenPlanEntries(params.parsedDiet);
    await params.convex.mutation(
      convexFunctions.dietPlanEntries.replaceForPlan,
      {
        planId: upsertedPlan.planId,
        entries: flattenedEntries.map((entry) => {
          const dishId = dishIdBySlug.get(entry.dishSlug);
          if (!dishId) {
            throw new Error(
              `Missing dish id for slug "${entry.dishSlug}" (${entry.dishName})`,
            );
          }
          return {
            dayIndex: entry.dayIndex,
            mealType: entry.mealType,
            dishId,
          };
        }),
      },
    );

    await params.convex.mutation(convexFunctions.imports.upsert, {
      ...importArgs,
      status: "success",
    });
  } catch (error) {
    await params.convex.mutation(convexFunctions.imports.upsert, {
      ...importArgs,
      status: "failed",
    });
    throw error;
  }
}

function currentDateInTz(tz: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

async function assertFileExists(filePath: string) {
  try {
    await readFile(filePath);
  } catch {
    throw new Error(`Image file not found or unreadable: ${filePath}`);
  }
}

main().catch((error) => {
  console.error(
    "ingest failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
