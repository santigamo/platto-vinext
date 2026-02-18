import { MEAL_TYPES } from "../shared/dishMetadata";
import {
  filterCandidatesBySeason,
  inferTargetSeasonFromWeekStart,
  selectCandidatesForLlm,
  type TargetSeason,
} from "../shared/generateCandidates";
import {
  applyHardRuleFiltering,
  buildWeeklyPlan,
  classifyRules,
  type PlanningDish,
  validateGeneratedPlan,
} from "../shared/generatePlanner";
import {
  applyFreeSlots,
  buildReviewIssues,
  enforceDailyProteinShake,
  findProteinShakeCandidate,
} from "../shared/generateReview";
import {
  assertGeneratedPlanSlugsExist,
  flattenGeneratedPlan,
  type GeneratedPlan,
  generatedPlanSchema,
  validateGeneratedPlanShape,
} from "../shared/generateSchemas";
import { normalizeText, toSlug } from "../shared/normalize";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { askForConfirmation, parseGenerateArgs } from "./utils/io";
import { parseJsonObject } from "./utils/json";
import { runLlm } from "./utils/llm";
import {
  appendPreferencesToSystemPrompt,
  type GeneratePreferences,
  loadPreferences,
  preferencesContextFor,
} from "./utils/preferences";
import { loadPrompt } from "./utils/prompts";

const GENERATE_LLM_RETRIES = 2;
const MAX_LLM_CANDIDATES = 180;
const GENERATE_DAYS = 6;
const DAY_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 3],
  [1, 4],
  [2, 5],
] as const;

async function main() {
  const args = parseGenerateArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));
  const preferences = await loadPreferences({
    pathOverride: args.preferencesPath ?? env.NUTRIPLAN_PREFERENCES,
  });
  for (const warning of preferences.warnings) {
    console.log(`[preferences] ${warning}`);
  }
  if (Object.keys(preferences.generate.substitutions).length > 0) {
    console.log(
      "[preferences] Generate substitutions were loaded but are not yet applied in this iteration.",
    );
  }
  if (/\bdoming(?:o|os)\b/i.test(preferences.sections.generate)) {
    console.log(
      "[preferences] Warning: generate currently plans only Monday-Saturday; Sunday preferences are ignored.",
    );
  }

  const activeRules = await convex.query(convexFunctions.rules.listActive, {});
  const baseRules = classifyRules(activeRules.map((rule) => rule.text));
  const hardFromPreferences = [
    ...preferences.generate.hard,
    ...preferences.generate.avoid.map((item) => `evitar ${item}`),
  ];
  const hard = dedupeRules([...baseRules.hard, ...hardFromPreferences]);
  const soft = dedupeRules([...baseRules.soft, ...preferences.generate.soft]);

  const excludedIngredientSlugs = args.excludeIngredient.map(toSlug);
  const rawCandidates = (await convex.query(
    convexFunctions.dishes.listForPlanning,
    {
      allowUnmapped: args.allowUnmapped,
      excludedIngredientSlugs,
    },
  )) as PlanningDish[];

  if (rawCandidates.length === 0) {
    throw new Error(
      "No candidate dishes found for generation. Map dishes first with `cli/bootstrap` or use different exclusions.",
    );
  }

  console.log("[generate] Filtering candidates...");
  const hardFiltered = applyHardRuleFiltering(rawCandidates, hard);
  const candidatesAfterHardRules = hardFiltered.dishes;
  const targetSeason = inferTargetSeasonFromWeekStart(args.weekStart);
  const candidates = filterCandidatesBySeason(
    candidatesAfterHardRules,
    targetSeason,
  );
  if (candidates.length === 0) {
    throw new Error(
      `No candidate dishes remain after season filtering (${targetSeason}). Add season='any' for year-round dishes or bootstrap more dishes for this season.`,
    );
  }
  console.log(
    `[generate] ${rawCandidates.length} raw, ${candidatesAfterHardRules.length} after hard rules, ${candidates.length} after season filter (${targetSeason}).`,
  );
  console.log(
    `[generate] Day pairing: ${DAY_PAIRS.map(([a, b]) => `${a}=${b}`).join(", ")}`,
  );
  const candidateSeed = `${args.weekStart}|${args.goal}|${args.variety}|${args.people}`;

  const notes = [
    `goal=${args.goal}`,
    `variety=${args.variety}`,
    `people=${args.people}`,
    soft.length > 0 ? `soft_rules=${soft.length}` : "",
  ]
    .filter(Boolean)
    .join("; ");

  const generateResult = args.noLlm
    ? {
        entries: generateWithFallbackPlanner({
          candidates,
          args,
          notes,
          seed: candidateSeed,
        }),
        reasoning: undefined,
      }
    : await generateWithLlm({
        candidates,
        args,
        env,
        notes,
        seed: candidateSeed,
        hardRules: hard,
        softRules: soft,
        generatePreferences: preferences.generate,
        preferencesContext: preferencesContextFor("generate", preferences),
      });
  const generatedEntries = generateResult.entries;

  printSummary({
    args,
    mode: args.noLlm ? "algorithmic" : "llm",
    hardRulesCount: hard.length,
    softRulesCount: soft.length,
    preferenceHardRulesCount: hardFromPreferences.length,
    preferenceSoftRulesCount: preferences.generate.soft.length,
    preferenceAvoidCount: preferences.generate.avoid.length,
    preferenceFreeSlotsCount: preferences.generate.freeSlots.length,
    preferenceRequireProteinShakeDaily:
      preferences.generate.requireProteinShakeDaily,
    rawCandidates: rawCandidates.length,
    hardRuleFilteredCandidates: candidatesAfterHardRules.length,
    seasonFilteredCandidates: candidates.length,
    targetSeason,
    hardFilteringWarnings: hardFiltered.warnings,
  });

  if (!args.yes) {
    const confirmed = await askForConfirmation(
      "Save generated weekly plan as active plan?",
    );
    if (!confirmed) {
      console.log("Cancelled by user.");
      return;
    }
  }

  console.log("[generate] Saving plan...");
  const mode = args.noLlm ? "algo" : "llm";
  const source = `generate:${mode}:paired:${args.weekStart}:${args.goal}:${args.variety}:people:${args.people}`;
  const createdPlan = await convex.mutation(convexFunctions.dietPlans.create, {
    startDateISO: args.weekStart,
    tz: env.NUTRIPLAN_TZ,
    source,
    people: args.people,
    reasoning: generateResult.reasoning,
    active: true,
  });

  await convex.mutation(convexFunctions.dietPlanEntries.replaceForPlan, {
    planId: createdPlan.planId,
    entries: generatedEntries.map((entry) => ({
      dayIndex: entry.dayIndex,
      mealType: entry.mealType,
      dishId: entry.dishId,
      notes: entry.notes,
    })),
  });

  console.log(
    `[generate] Done. planId=${createdPlan.planId}, ${generatedEntries.length} entries.`,
  );
}

function printSummary(params: {
  args: ReturnType<typeof parseGenerateArgs>;
  mode: "algorithmic" | "llm";
  hardRulesCount: number;
  softRulesCount: number;
  preferenceHardRulesCount: number;
  preferenceSoftRulesCount: number;
  preferenceAvoidCount: number;
  preferenceFreeSlotsCount: number;
  preferenceRequireProteinShakeDaily: boolean;
  rawCandidates: number;
  hardRuleFilteredCandidates: number;
  seasonFilteredCandidates: number;
  targetSeason: TargetSeason;
  hardFilteringWarnings: string[];
}) {
  console.log(`Mode: ${params.mode}`);
  console.log(`Week start: ${params.args.weekStart}`);
  console.log(`Days: ${GENERATE_DAYS}`);
  console.log(
    `Day pairing: ${DAY_PAIRS.map(([a, b]) => `${a}=${b}`).join(", ")}`,
  );
  console.log(`People: ${params.args.people}`);
  console.log(`Goal: ${params.args.goal}`);
  console.log(`Variety: ${params.args.variety}`);
  console.log(`Allow unmapped: ${params.args.allowUnmapped ? "yes" : "no"}`);
  console.log(
    `Rules classified: hard=${params.hardRulesCount}, soft=${params.softRulesCount}`,
  );
  console.log(
    `Preferences (generate YAML): hard=${params.preferenceHardRulesCount}, soft=${params.preferenceSoftRulesCount}, avoid=${params.preferenceAvoidCount}, freeSlots=${params.preferenceFreeSlotsCount}, proteinShakeDaily=${params.preferenceRequireProteinShakeDaily ? "yes" : "no"}`,
  );
  console.log(
    `Candidates: raw=${params.rawCandidates}, after hard filters=${params.hardRuleFilteredCandidates}, after season (${params.targetSeason})=${params.seasonFilteredCandidates}`,
  );
  for (const warning of params.hardFilteringWarnings) {
    console.log(`Warning: ${warning}`);
  }
}

function generateWithFallbackPlanner(params: {
  candidates: PlanningDish[];
  args: ReturnType<typeof parseGenerateArgs>;
  notes: string;
  seed: string;
}) {
  const baseEntries = buildWeeklyPlan({
    dishes: params.candidates,
    days: 3,
    variety: params.args.variety,
    seed: params.seed,
    notes: params.notes,
  });
  const pairedEntries = applyDayPairingToEntries(baseEntries);
  validateGeneratedPlan(pairedEntries, GENERATE_DAYS);
  return pairedEntries;
}

async function generateWithLlm(params: {
  candidates: PlanningDish[];
  args: ReturnType<typeof parseGenerateArgs>;
  env: ReturnType<typeof loadEnv>;
  notes: string;
  seed: string;
  hardRules: string[];
  softRules: string[];
  generatePreferences: GeneratePreferences;
  preferencesContext: string;
}) {
  if (params.candidates.length === 0) {
    throw new Error("Cannot generate with LLM without candidate dishes.");
  }

  const composePrompt = appendPreferencesToSystemPrompt(
    await loadPrompt("generate-plan.txt"),
    params.preferencesContext,
  );
  const reviewPrompt = appendPreferencesToSystemPrompt(
    await loadPrompt("generate-plan-review.txt"),
    params.preferencesContext,
  );

  const candidateSelection = selectCandidatesForLlm({
    candidates: params.candidates,
    max: MAX_LLM_CANDIDATES,
    seed: params.seed,
  });
  if (candidateSelection.truncated) {
    console.log(
      `[generate] Candidate pool truncated for LLM context: ${candidateSelection.originalCount} -> ${MAX_LLM_CANDIDATES}`,
    );
  }
  const candidatePool = candidateSelection.selected;
  const dayRows = buildDayRows(
    params.args.weekStart,
    GENERATE_DAYS,
    params.env.NUTRIPLAN_TZ,
  );
  const userPrompt = buildGenerateUserPrompt({
    args: params.args,
    dayRows,
    candidates: candidatePool,
    hardRules: params.hardRules,
    softRules: params.softRules,
  });

  const { plan: generatedPlan, reasoning } = await parsePlanWithRetries({
    stage: "compose",
    retries: GENERATE_LLM_RETRIES,
    provider: params.env.LLM_PROVIDER,
    model: params.env.LLM_MODEL,
    systemPrompt: composePrompt,
    userPrompt,
  });

  const candidateSlugSet = new Set(
    candidatePool.map((candidate) => candidate.slug),
  );
  validateGeneratedPlanShape(generatedPlan, GENERATE_DAYS);
  assertGeneratedPlanSlugsExist(generatedPlan, candidateSlugSet);

  const proteinShakeCandidate = params.generatePreferences
    .requireProteinShakeDaily
    ? findProteinShakeCandidate(candidatePool)
    : null;
  if (
    params.generatePreferences.requireProteinShakeDaily &&
    !proteinShakeCandidate
  ) {
    throw new Error(
      "requireProteinShakeDaily is enabled but no protein-shake dish is available in candidates. Add one via ingest/bootstrap or disable this preference.",
    );
  }
  if (proteinShakeCandidate) {
    console.log(
      `[generate] Protein shake candidate: ${proteinShakeCandidate.slug}`,
    );
  }

  let finalPlan = generatedPlan;
  const reviewIssues = buildReviewIssues({
    plan: finalPlan,
    candidates: candidatePool,
    freeSlots: params.generatePreferences.freeSlots,
    requireProteinShakeDaily:
      params.generatePreferences.requireProteinShakeDaily,
    proteinShakeSlug: proteinShakeCandidate?.slug,
  });

  let reviewReasoning: string | undefined;
  if (reviewIssues.length > 0) {
    console.log(
      `[generate] Running review pass with ${reviewIssues.length} issue(s).`,
    );
    const reviewUserPrompt = buildGenerateReviewUserPrompt({
      args: params.args,
      dayRows,
      candidates: candidatePool,
      hardRules: params.hardRules,
      softRules: params.softRules,
      freeSlots: params.generatePreferences.freeSlots,
      requireProteinShakeDaily:
        params.generatePreferences.requireProteinShakeDaily,
      proteinShakeSlug: proteinShakeCandidate?.slug,
      issues: reviewIssues,
      currentPlan: finalPlan,
    });
    const reviewed = await parsePlanWithRetries({
      stage: "review",
      retries: GENERATE_LLM_RETRIES,
      provider: params.env.LLM_PROVIDER,
      model: params.env.LLM_MODEL,
      systemPrompt: reviewPrompt,
      userPrompt: reviewUserPrompt,
    });
    finalPlan = reviewed.plan;
    reviewReasoning = reviewed.reasoning;
    validateGeneratedPlanShape(finalPlan, GENERATE_DAYS);
    assertGeneratedPlanSlugsExist(finalPlan, candidateSlugSet);
  }

  const freeSlotsApplied = applyFreeSlots(
    finalPlan,
    params.generatePreferences.freeSlots,
  );
  if (freeSlotsApplied) {
    console.log(
      `[generate] Enforced freeSlots: ${params.generatePreferences.freeSlots.join(", ")}`,
    );
  }
  if (
    params.generatePreferences.requireProteinShakeDaily &&
    proteinShakeCandidate
  ) {
    const shakeApplied = enforceDailyProteinShake(
      finalPlan,
      proteinShakeCandidate.slug,
    );
    if (shakeApplied) {
      console.log("[generate] Enforced daily protein shake in merienda.");
    }
  }

  validateGeneratedPlanShape(finalPlan, GENERATE_DAYS);
  assertGeneratedPlanSlugsExist(finalPlan, candidateSlugSet);
  const pairedPlan = applyDayPairingToPlan(finalPlan);

  const candidateBySlug = new Map(
    candidatePool.map((candidate) => [candidate.slug, candidate]),
  );
  const assignments = flattenGeneratedPlan(pairedPlan);
  if (assignments.length === 0) {
    throw new Error("LLM produced an empty plan with no dish assignments.");
  }

  const entries = assignments.map((assignment) => {
    const matched = candidateBySlug.get(assignment.dishSlug);
    if (!matched) {
      throw new Error(
        `Generated plan references unknown slug "${assignment.dishSlug}" after validation.`,
      );
    }

    return {
      dayIndex: assignment.dayIndex,
      mealType: assignment.mealType,
      dishId: matched._id,
      dishSlug: matched.slug,
      dishName: matched.nameOriginal,
      notes: params.notes,
    };
  });

  const combinedReasoning = [reasoning, reviewReasoning]
    .filter((value) => value && value.trim().length > 0)
    .join("\n\n[review]\n\n");
  if (combinedReasoning) {
    console.log(`[generate] LLM reasoning:\n${combinedReasoning}`);
  }

  return { entries, reasoning: combinedReasoning || undefined };
}

async function parsePlanWithRetries(params: {
  stage: "compose" | "review";
  retries: number;
  provider: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ plan: GeneratedPlan; reasoning?: string }> {
  const attempts = params.retries + 1;
  let lastError = "none";
  let lastOutput = "";

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    console.log(
      `[generate] LLM ${params.stage} attempt ${attempt}/${attempts}...`,
    );
    const { text: rawModelOutput, reasoning } = await runLlm({
      provider: params.provider,
      model: params.model,
      systemPrompt: params.systemPrompt,
      reasoningEffort: "low",
      userPrompt: [
        params.userPrompt,
        attempt > 1 ? `Previous validation error: ${lastError}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    });
    lastOutput = rawModelOutput;

    try {
      const parsedJson = parseJsonObject(rawModelOutput);
      const plan = generatedPlanSchema.parse(parsedJson);
      return { plan, reasoning };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt === attempts) {
        break;
      }
    }
  }

  throw new Error(
    `Generate ${params.stage} LLM output validation failed after ${attempts} attempts: ${lastError}. Last output: ${lastOutput.slice(0, 500)}`,
  );
}

function buildGenerateUserPrompt(params: {
  args: ReturnType<typeof parseGenerateArgs>;
  dayRows: Array<{ dayIndex: number; dateISO: string; dayName: string }>;
  candidates: PlanningDish[];
  hardRules: string[];
  softRules: string[];
}) {
  const dayLines = params.dayRows.map(
    (day) => `${day.dayIndex} | ${day.dateISO} | ${day.dayName}`,
  );
  const candidateLines = buildCandidateLines(params.candidates);

  return [
    "PARAMS",
    `days=${GENERATE_DAYS}`,
    `goal=${params.args.goal}`,
    `people=${params.args.people}`,
    `variety=${params.args.variety}`,
    "",
    "CALENDAR (dayIndex | dateISO | dayName)",
    ...dayLines,
    "",
    "DAY_PAIRS (paired days must be identical for all meal types; same slugs, same order)",
    ...DAY_PAIRS.map(([a, b]) => `${a} = ${b}`),
    "NOTE: For dayIndex 2 and 5 (miercoles/sabado), aim for a more elaborate/richer dinner, but keep the pair identical.",
    "",
    "MEAL_TYPES",
    ...MEAL_TYPES,
    "",
    "HARD_RULES (must follow)",
    ...(params.hardRules.length > 0 ? params.hardRules : ["(none)"]),
    "",
    "SOFT_RULES (optimize for these when possible)",
    ...(params.softRules.length > 0 ? params.softRules : ["(none)"]),
    "",
    "CANDIDATE_DISHES (slug | name | mealTypes | mapped | macros)",
    ...candidateLines,
    "",
    "OUTPUT_INSTRUCTIONS",
    '- Return ONLY a JSON object with shape {"days":[...]}',
    "- Use only slugs from CANDIDATE_DISHES",
    "- Include all dayIndex values from 0 to days-1 exactly once",
    "- Include all MEAL_TYPES keys in each day object",
    "- For each slot, prioritize candidates that include that meal type in mealTypes; use other dishes only when necessary.",
    "- Use an empty array only when user preference explicitly requests free/no-plan meal slot",
  ].join("\n");
}

function buildGenerateReviewUserPrompt(params: {
  args: ReturnType<typeof parseGenerateArgs>;
  dayRows: Array<{ dayIndex: number; dateISO: string; dayName: string }>;
  candidates: PlanningDish[];
  hardRules: string[];
  softRules: string[];
  freeSlots: string[];
  requireProteinShakeDaily: boolean;
  proteinShakeSlug?: string;
  issues: string[];
  currentPlan: GeneratedPlan;
}) {
  const dayLines = params.dayRows.map(
    (day) => `${day.dayIndex} | ${day.dateISO} | ${day.dayName}`,
  );
  const candidateLines = buildCandidateLines(params.candidates);

  return [
    "PARAMS",
    `days=${GENERATE_DAYS}`,
    `goal=${params.args.goal}`,
    `people=${params.args.people}`,
    `variety=${params.args.variety}`,
    `free_slots=${params.freeSlots.length > 0 ? params.freeSlots.join(",") : "(none)"}`,
    `protein_shake_daily=${params.requireProteinShakeDaily ? "yes" : "no"}`,
    `protein_shake_slug=${params.proteinShakeSlug ?? "(not required)"}`,
    "",
    "CALENDAR (dayIndex | dateISO | dayName)",
    ...dayLines,
    "",
    "DAY_PAIRS (paired days must be identical for all meal types; same slugs, same order)",
    ...DAY_PAIRS.map(([a, b]) => `${a} = ${b}`),
    "",
    "MEAL_TYPES",
    ...MEAL_TYPES,
    "",
    "HARD_RULES (must follow)",
    ...(params.hardRules.length > 0 ? params.hardRules : ["(none)"]),
    "",
    "SOFT_RULES (optimize when possible)",
    ...(params.softRules.length > 0 ? params.softRules : ["(none)"]),
    "",
    "CANDIDATE_DISHES (slug | name | mealTypes | mapped | macros)",
    ...candidateLines,
    "",
    "CURRENT_PLAN_JSON",
    JSON.stringify(params.currentPlan),
    "",
    "ISSUES_TO_FIX",
    ...params.issues.map((issue, index) => `${index + 1}. ${issue}`),
    "",
    "OUTPUT_INSTRUCTIONS",
    '- Return ONLY a JSON object with shape {"days":[...]}',
    "- Keep all day indexes and meal keys.",
    "- Use only slugs from CANDIDATE_DISHES.",
    "- Fix all listed issues while preserving valid assignments when possible.",
  ].join("\n");
}

function buildCandidateLines(candidates: PlanningDish[]) {
  return candidates.map((dish) => {
    const macros = dish.totalMacros
      ? `${dish.totalMacros.calories}/${dish.totalMacros.protein}/${dish.totalMacros.carbs}/${dish.totalMacros.fat}`
      : "na/na/na/na";
    return `${dish.slug} | ${dish.nameOriginal} | mealTypes=${dish.mealTypes.join(",")} | mapped=${dish.mapped ? "yes" : "no"} | cal/pro/carb/fat=${macros}`;
  });
}

function buildDayRows(
  weekStartISO: string,
  days: number,
  timeZone: string,
): Array<{ dayIndex: number; dateISO: string; dayName: string }> {
  const [year, month, day] = weekStartISO.split("-").map(Number);
  const baseMs = Date.UTC(year, month - 1, day, 12, 0, 0);

  return Array.from({ length: days }, (_, dayIndex) => {
    const current = new Date(baseMs + dayIndex * 24 * 60 * 60 * 1000);
    return {
      dayIndex,
      dateISO: formatDateInTimeZone(current, timeZone),
      dayName: formatDayNameInTimeZone(current, timeZone),
    };
  });
}

function formatDateInTimeZone(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error(`Cannot format date in timezone ${timeZone}`);
  }
  return `${year}-${month}-${day}`;
}

function formatDayNameInTimeZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone,
    weekday: "long",
  })
    .format(date)
    .toLowerCase();
}

function applyDayPairingToEntries(entries: ReturnType<typeof buildWeeklyPlan>) {
  const pairedEntries = entries.slice();
  for (const entry of entries) {
    if (entry.dayIndex >= 3) {
      continue;
    }
    pairedEntries.push({ ...entry, dayIndex: entry.dayIndex + 3 });
  }
  return pairedEntries;
}

function applyDayPairingToPlan(plan: GeneratedPlan): GeneratedPlan {
  const byDayIndex = new Map(plan.days.map((day) => [day.dayIndex, day]));

  for (const [first, second] of DAY_PAIRS) {
    const source = byDayIndex.get(first);
    const target = byDayIndex.get(second);
    if (!source || !target) {
      throw new Error(
        `Cannot apply day pairing: missing dayIndex ${!source ? first : second}`,
      );
    }
    target.meals = cloneMeals(source.meals);
  }

  return plan;
}

function cloneMeals(meals: GeneratedPlan["days"][number]["meals"]) {
  return {
    desayuno: meals.desayuno.slice(),
    almuerzo: meals.almuerzo.slice(),
    post_almuerzo: meals.post_almuerzo.slice(),
    comida: meals.comida.slice(),
    merienda: meals.merienda.slice(),
    cena: meals.cena.slice(),
  };
}

function dedupeRules(rules: string[]): string[] {
  const seen = new Set<string>();
  const deduped: string[] = [];

  for (const rule of rules) {
    const normalized = normalizeText(rule);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    deduped.push(rule);
  }

  return deduped;
}

main().catch((error) => {
  console.error(
    "generate failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
