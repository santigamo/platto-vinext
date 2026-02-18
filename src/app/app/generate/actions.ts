"use server";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@clerk/nextjs/server";
import { generateText } from "ai";
import { ConvexHttpClient } from "convex/browser";
import { loadPreferences } from "../../../../cli/utils/preferences";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { MEAL_TYPES } from "../../../../shared/dishMetadata";
import {
  filterCandidatesBySeason,
  inferTargetSeasonFromWeekStart,
  selectCandidatesForLlm,
} from "../../../../shared/generateCandidates";
import {
  applyHardRuleFiltering,
  classifyRules,
  type PlanningDish,
} from "../../../../shared/generatePlanner";
import {
  applyFreeSlots,
  buildReviewIssues,
  enforceDailyProteinShake,
  findProteinShakeCandidate,
} from "../../../../shared/generateReview";
import {
  assertGeneratedPlanSlugsExist,
  flattenGeneratedPlan,
  type GeneratedPlan,
  generatedPlanSchema,
  validateGeneratedPlanShape,
} from "../../../../shared/generateSchemas";
import { normalizeText } from "../../../../shared/normalize";

const GENERATE_LLM_RETRIES = 2;
const MAX_LLM_CANDIDATES = 180;
const GENERATE_DAYS = 6;
const DAY_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 3],
  [1, 4],
  [2, 5],
];

function getConvexClient() {
  const url =
    process.env.CONVEX_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
  if (!url) throw new Error("Missing CONVEX_URL");
  return new ConvexHttpClient(url);
}

async function loadPrompt(fileName: string): Promise<string> {
  const promptPath = path.join(process.cwd(), "prompts", fileName);
  return await readFile(promptPath, "utf8");
}

function parseJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = codeBlockMatch?.[1]?.trim() ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace < 0 || lastBrace <= firstBrace) {
      throw new Error("No JSON object found in model output.");
    }
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
}

function appendPreferencesToSystemPrompt(
  basePrompt: string,
  preferencesContext: string,
): string {
  if (!preferencesContext.trim()) return basePrompt;
  return `${basePrompt}\n\n${preferencesContext}`;
}

export type GenerateInput = {
  weekStart: string;
  people: number;
  goal: string;
};

export type GenerateResult = { ok: true } | { ok: false; reason: string };

export async function generatePlan(
  input: GenerateInput,
): Promise<GenerateResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, reason: "Not authenticated" };

  try {
    const convex = getConvexClient();
    const model = process.env.LLM_MODEL ?? "openai/gpt-5.2";
    const tz = process.env.NUTRIPLAN_TZ ?? "Europe/Madrid";

    // Load preferences
    const preferences = await loadPreferences({});

    // Load rules and classify
    const activeRules = await convex.query(api.rules.listActive, {});
    const baseRules = classifyRules(activeRules.map((r) => r.text));
    const hardFromPreferences = [
      ...preferences.generate.hard,
      ...preferences.generate.avoid.map((item) => `evitar ${item}`),
    ];
    const hard = dedupeRules([...baseRules.hard, ...hardFromPreferences]);
    const soft = dedupeRules([...baseRules.soft, ...preferences.generate.soft]);

    // Load candidates
    const rawCandidates = (await convex.query(api.dishes.listForPlanning, {
      allowUnmapped: false,
      excludedIngredientSlugs: [],
    })) as PlanningDish[];

    if (rawCandidates.length === 0) {
      return {
        ok: false,
        reason: "No candidate dishes found. Run bootstrap first.",
      };
    }

    // Filter candidates
    const hardFiltered = applyHardRuleFiltering(rawCandidates, hard);
    const targetSeason = inferTargetSeasonFromWeekStart(input.weekStart);
    const candidates = filterCandidatesBySeason(
      hardFiltered.dishes,
      targetSeason,
    );
    if (candidates.length === 0) {
      return {
        ok: false,
        reason: `No dishes available for season "${targetSeason}".`,
      };
    }

    const candidateSeed = `${input.weekStart}|${input.goal}|balanced|${input.people}`;
    const notes = `goal=${input.goal}; people=${input.people}`;

    // Load prompts
    const composePrompt = appendPreferencesToSystemPrompt(
      await loadPrompt("generate-plan.txt"),
      buildPreferencesContext(preferences),
    );
    const reviewPrompt = appendPreferencesToSystemPrompt(
      await loadPrompt("generate-plan-review.txt"),
      buildPreferencesContext(preferences),
    );

    // Select candidates for LLM
    const candidateSelection = selectCandidatesForLlm({
      candidates,
      max: MAX_LLM_CANDIDATES,
      seed: candidateSeed,
    });
    const candidatePool = candidateSelection.selected;
    const dayRows = buildDayRows(input.weekStart, GENERATE_DAYS, tz);
    const userPrompt = buildGenerateUserPrompt({
      weekStart: input.weekStart,
      people: input.people,
      goal: input.goal,
      variety: "balanced",
      dayRows,
      candidates: candidatePool,
      hardRules: hard,
      softRules: soft,
    });

    // Compose plan with LLM
    const { plan: composedPlan, reasoning } = await parsePlanWithRetries({
      stage: "compose",
      retries: GENERATE_LLM_RETRIES,
      model,
      systemPrompt: composePrompt,
      userPrompt,
    });

    const candidateSlugSet = new Set(candidatePool.map((c) => c.slug));
    validateGeneratedPlanShape(composedPlan, GENERATE_DAYS);
    assertGeneratedPlanSlugsExist(composedPlan, candidateSlugSet);

    // Review pass
    const proteinShakeCandidate = preferences.generate.requireProteinShakeDaily
      ? findProteinShakeCandidate(candidatePool)
      : null;

    let finalPlan = composedPlan;
    const reviewIssues = buildReviewIssues({
      plan: finalPlan,
      candidates: candidatePool,
      freeSlots: preferences.generate.freeSlots,
      requireProteinShakeDaily: preferences.generate.requireProteinShakeDaily,
      proteinShakeSlug: proteinShakeCandidate?.slug,
    });

    let reviewReasoning: string | undefined;
    if (reviewIssues.length > 0) {
      const reviewUserPrompt = buildGenerateReviewUserPrompt({
        weekStart: input.weekStart,
        people: input.people,
        goal: input.goal,
        variety: "balanced",
        dayRows,
        candidates: candidatePool,
        hardRules: hard,
        softRules: soft,
        freeSlots: preferences.generate.freeSlots,
        requireProteinShakeDaily: preferences.generate.requireProteinShakeDaily,
        proteinShakeSlug: proteinShakeCandidate?.slug,
        issues: reviewIssues,
        currentPlan: finalPlan,
      });
      const reviewed = await parsePlanWithRetries({
        stage: "review",
        retries: GENERATE_LLM_RETRIES,
        model,
        systemPrompt: reviewPrompt,
        userPrompt: reviewUserPrompt,
      });
      finalPlan = reviewed.plan;
      reviewReasoning = reviewed.reasoning;
      validateGeneratedPlanShape(finalPlan, GENERATE_DAYS);
      assertGeneratedPlanSlugsExist(finalPlan, candidateSlugSet);
    }

    // Post-enforcement
    applyFreeSlots(finalPlan, preferences.generate.freeSlots);
    if (
      preferences.generate.requireProteinShakeDaily &&
      proteinShakeCandidate
    ) {
      enforceDailyProteinShake(finalPlan, proteinShakeCandidate.slug);
    }

    // Apply day pairing
    validateGeneratedPlanShape(finalPlan, GENERATE_DAYS);
    assertGeneratedPlanSlugsExist(finalPlan, candidateSlugSet);
    const pairedPlan = applyDayPairingToPlan(finalPlan);

    // Flatten to entries
    const candidateBySlug = new Map(candidatePool.map((c) => [c.slug, c]));
    const assignments = flattenGeneratedPlan(pairedPlan);
    if (assignments.length === 0) {
      return { ok: false, reason: "LLM produced an empty plan." };
    }

    const entries = assignments.map((a) => {
      const matched = candidateBySlug.get(a.dishSlug);
      if (!matched) throw new Error(`Unknown slug: ${a.dishSlug}`);
      return {
        dayIndex: a.dayIndex,
        mealType: a.mealType,
        dishId: matched._id as Id<"dishes">,
        notes,
      };
    });

    // Persist
    const combinedReasoning = [reasoning, reviewReasoning]
      .filter((v) => v && v.trim().length > 0)
      .join("\n\n[review]\n\n");

    const source = `generate:llm:paired:${input.weekStart}:${input.goal}:balanced:people:${input.people}`;
    const createdPlan = await convex.mutation(api.dietPlans.create, {
      startDateISO: input.weekStart,
      tz,
      source,
      people: input.people,
      reasoning: combinedReasoning || undefined,
      active: true,
    });

    await convex.mutation(api.dietPlanEntries.replaceForPlan, {
      planId: createdPlan.planId,
      entries,
    });

    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("generatePlan failed:", message);
    return { ok: false, reason: message };
  }
}

// --- Helpers ---

async function parsePlanWithRetries(params: {
  stage: string;
  retries: number;
  model: string;
  systemPrompt: string;
  userPrompt: string;
}): Promise<{ plan: GeneratedPlan; reasoning?: string }> {
  const attempts = params.retries + 1;
  let lastError = "none";

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const { text: rawOutput, reasoningText } = await generateText({
      model: params.model,
      temperature: 0,
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(120_000),
      providerOptions: { openai: { reasoningEffort: "low" } },
      messages: [
        { role: "system", content: params.systemPrompt },
        {
          role: "user",
          content: [
            params.userPrompt,
            attempt > 1 ? `Previous validation error: ${lastError}` : "",
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
    });

    try {
      const parsedJson = parseJsonObject(rawOutput);
      const plan = generatedPlanSchema.parse(parsedJson);
      return { plan, reasoning: reasoningText || undefined };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt === attempts) break;
    }
  }

  throw new Error(
    `Generate ${params.stage} failed after ${attempts} attempts: ${lastError}`,
  );
}

function buildPreferencesContext(
  preferences: Awaited<ReturnType<typeof loadPreferences>>,
): string {
  const blocks: string[] = [];
  if (preferences.sections.global)
    blocks.push(`Global\n${preferences.sections.global}`);
  if (preferences.sections.generate)
    blocks.push(`Generate\n${preferences.sections.generate}`);
  if (blocks.length === 0) return "";
  return [
    "[USER_PREFERENCES_BEGIN]",
    "Context: generate. Honor these preferences unless they conflict with strict schema/output constraints.",
    ...blocks,
    "[USER_PREFERENCES_END]",
  ].join("\n\n");
}

function buildGenerateUserPrompt(params: {
  weekStart: string;
  people: number;
  goal: string;
  variety: string;
  dayRows: Array<{ dayIndex: number; dateISO: string; dayName: string }>;
  candidates: PlanningDish[];
  hardRules: string[];
  softRules: string[];
}) {
  const dayLines = params.dayRows.map(
    (d) => `${d.dayIndex} | ${d.dateISO} | ${d.dayName}`,
  );
  const candidateLines = params.candidates.map((dish) => {
    const macros = dish.totalMacros
      ? `${dish.totalMacros.calories}/${dish.totalMacros.protein}/${dish.totalMacros.carbs}/${dish.totalMacros.fat}`
      : "na/na/na/na";
    return `${dish.slug} | ${dish.nameOriginal} | mealTypes=${dish.mealTypes.join(",")} | mapped=${dish.mapped ? "yes" : "no"} | cal/pro/carb/fat=${macros}`;
  });

  return [
    "PARAMS",
    `days=${GENERATE_DAYS}`,
    `goal=${params.goal}`,
    `people=${params.people}`,
    `variety=${params.variety}`,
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
  weekStart: string;
  people: number;
  goal: string;
  variety: string;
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
    (d) => `${d.dayIndex} | ${d.dateISO} | ${d.dayName}`,
  );
  const candidateLines = params.candidates.map((dish) => {
    const macros = dish.totalMacros
      ? `${dish.totalMacros.calories}/${dish.totalMacros.protein}/${dish.totalMacros.carbs}/${dish.totalMacros.fat}`
      : "na/na/na/na";
    return `${dish.slug} | ${dish.nameOriginal} | mealTypes=${dish.mealTypes.join(",")} | mapped=${dish.mapped ? "yes" : "no"} | cal/pro/carb/fat=${macros}`;
  });

  return [
    "PARAMS",
    `days=${GENERATE_DAYS}`,
    `goal=${params.goal}`,
    `people=${params.people}`,
    `variety=${params.variety}`,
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
    ...params.issues.map((issue, i) => `${i + 1}. ${issue}`),
    "",
    "OUTPUT_INSTRUCTIONS",
    '- Return ONLY a JSON object with shape {"days":[...]}',
    "- Keep all day indexes and meal keys.",
    "- Use only slugs from CANDIDATE_DISHES.",
    "- Fix all listed issues while preserving valid assignments when possible.",
  ].join("\n");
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
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(current);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    const dateISO = `${y}-${m}-${d}`;
    const dayName = new Intl.DateTimeFormat("es-ES", {
      timeZone,
      weekday: "long",
    })
      .format(current)
      .toLowerCase();
    return { dayIndex, dateISO, dayName };
  });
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
    target.meals = {
      desayuno: source.meals.desayuno.slice(),
      almuerzo: source.meals.almuerzo.slice(),
      post_almuerzo: source.meals.post_almuerzo.slice(),
      comida: source.meals.comida.slice(),
      merienda: source.meals.merienda.slice(),
      cena: source.meals.cena.slice(),
    };
  }
  return plan;
}

function dedupeRules(rules: string[]): string[] {
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const rule of rules) {
    const normalized = normalizeText(rule);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    deduped.push(rule);
  }
  return deduped;
}
