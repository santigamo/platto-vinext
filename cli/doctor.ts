import { z } from "zod";
import { toSlug } from "../shared/normalize";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { askForConfirmation, parseDoctorArgs } from "./utils/io";
import { parseJsonObject } from "./utils/json";
import { runLlm } from "./utils/llm";

const SYSTEM_PROMPT = `You are a Spanish dish name proofreader. Fix OCR errors only: misspellings, truncated words, doubled/garbled characters, missing words. Return JSON: { "fixes": [{ "original": "...", "corrected": "..." }] }. Only include names that need fixing. Preserve original casing style. Do not translate, rephrase, or embellish. If unsure about a name, omit it.`;

const FixesSchema = z.object({
  fixes: z.array(
    z.object({
      original: z.string(),
      corrected: z.string(),
    }),
  ),
});

async function main() {
  const args = parseDoctorArgs(process.argv.slice(2).filter((a) => a !== "--"));
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));

  // 1. Fetch all dishes
  const dishes = await convex.query(convexFunctions.dishes.list, {});
  if (dishes.length === 0) {
    console.log("No dishes found.");
    return;
  }
  console.log(`Fetched ${dishes.length} dishes`);

  // 2. LLM batch call
  const names = dishes.map((d) => d.nameOriginal);
  const llmResult = await runLlm({
    provider: env.LLM_PROVIDER,
    model: env.LLM_MODEL,
    systemPrompt: SYSTEM_PROMPT,
    userPrompt: JSON.stringify(names),
  });

  // 3. Parse + validate
  const parsed = FixesSchema.parse(parseJsonObject(llmResult.text));
  if (parsed.fixes.length === 0) {
    console.log("No fixes suggested.");
    return;
  }

  // 4. Build lookup and filter
  const dishByName = new Map(dishes.map((d) => [d.nameOriginal, d]));
  const existingSlugs = new Set(dishes.map((d) => d.slug));

  type Fix = {
    dishId: string;
    original: string;
    corrected: string;
    newSlug: string;
    collision: boolean;
  };

  const fixes: Fix[] = [];
  for (const fix of parsed.fixes) {
    const dish = dishByName.get(fix.original);
    if (!dish) continue;
    if (fix.original === fix.corrected) continue;

    const newSlug = toSlug(fix.corrected);
    const collision = newSlug !== dish.slug && existingSlugs.has(newSlug);

    fixes.push({
      dishId: dish._id,
      original: fix.original,
      corrected: fix.corrected,
      newSlug,
      collision,
    });
  }

  if (fixes.length === 0) {
    console.log("No actionable fixes after filtering.");
    return;
  }

  // 5. Preview
  console.log(`\nProposed fixes (${fixes.length}):\n`);
  for (const fix of fixes) {
    const tag = fix.collision ? " [COLLISION - skip]" : "";
    console.log(`  "${fix.original}" → "${fix.corrected}"${tag}`);
  }

  const applicable = fixes.filter((f) => !f.collision);
  const skipped = fixes.length - applicable.length;
  if (skipped > 0) {
    console.log(`\n${skipped} fix(es) skipped due to slug collision.`);
  }

  if (applicable.length === 0) {
    console.log("No fixes to apply.");
    return;
  }

  if (args.dryRun) {
    console.log("\n--dry-run: no changes applied.");
    return;
  }

  // 6. Confirm
  if (!args.yes) {
    const confirmed = await askForConfirmation(
      `\nApply ${applicable.length} fix(es)?`,
    );
    if (!confirmed) {
      console.log("Aborted.");
      return;
    }
  }

  // 7. Apply
  let applied = 0;
  let failed = 0;
  for (const fix of applicable) {
    const result = await convex.mutation(convexFunctions.dishes.rename, {
      dishId: fix.dishId,
      nameOriginal: fix.corrected,
    });
    if (result.ok) {
      applied++;
    } else {
      failed++;
      console.error(
        `  Failed: "${fix.original}" → "${fix.corrected}" (${(result as { reason: string }).reason})`,
      );
    }
  }

  console.log(`\nDone: ${applied} applied, ${failed} failed.`);
}

main().catch((error) => {
  console.error(
    "doctor failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
