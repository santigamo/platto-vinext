import { toSlug } from "../shared/normalize";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import {
  applyHardRuleFiltering,
  buildWeeklyPlan,
  classifyRules,
  type PlanningDish,
  validateGeneratedPlan,
} from "./utils/generatePlanner";
import { askForConfirmation, parseGenerateArgs } from "./utils/io";

async function main() {
  const args = parseGenerateArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));

  const activeRules = await convex.query(convexFunctions.rules.listActive, {});
  const { hard, soft } = classifyRules(activeRules.map((rule) => rule.text));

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

  const hardFiltered = applyHardRuleFiltering(rawCandidates, hard);
  const candidates = hardFiltered.dishes;

  const notes = [
    `goal=${args.goal}`,
    `variety=${args.variety}`,
    `people=${args.people}`,
    soft.length > 0 ? `soft_rules=${soft.length}` : "",
  ]
    .filter(Boolean)
    .join("; ");

  const generatedEntries = buildWeeklyPlan({
    dishes: candidates,
    days: args.days,
    variety: args.variety,
    seed: `${args.weekStart}|${args.goal}|${args.variety}|${args.people}`,
    notes,
  });
  validateGeneratedPlan(generatedEntries, args.days);

  printSummary({
    args,
    hardRulesCount: hard.length,
    softRulesCount: soft.length,
    rawCandidates: rawCandidates.length,
    filteredCandidates: candidates.length,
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

  const source = `generate:${args.weekStart}:${args.goal}:${args.variety}:people:${args.people}`;
  const createdPlan = await convex.mutation(convexFunctions.dietPlans.create, {
    startDateISO: args.weekStart,
    tz: env.NUTRIPLAN_TZ,
    source,
    people: args.people,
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
    `Plan generated and saved. planId=${createdPlan.planId}, entries=${generatedEntries.length}`,
  );
}

function printSummary(params: {
  args: ReturnType<typeof parseGenerateArgs>;
  hardRulesCount: number;
  softRulesCount: number;
  rawCandidates: number;
  filteredCandidates: number;
  hardFilteringWarnings: string[];
}) {
  console.log(`Week start: ${params.args.weekStart}`);
  console.log(`Days: ${params.args.days}`);
  console.log(`People: ${params.args.people}`);
  console.log(`Goal: ${params.args.goal}`);
  console.log(`Variety: ${params.args.variety}`);
  console.log(`Allow unmapped: ${params.args.allowUnmapped ? "yes" : "no"}`);
  console.log(
    `Rules classified: hard=${params.hardRulesCount}, soft=${params.softRulesCount}`,
  );
  console.log(
    `Candidates: raw=${params.rawCandidates}, after hard filters=${params.filteredCandidates}`,
  );
  for (const warning of params.hardFilteringWarnings) {
    console.log(`Warning: ${warning}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`generate failed: ${message}`);
  process.exitCode = 1;
});
