import { spawn } from "node:child_process";

import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { parseShoppingArgs } from "./utils/io";
import {
  buildShoppingAggregation,
  formatShoppingListText,
} from "../shared/shoppingAggregator";

async function main() {
  const args = parseShoppingArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));

  console.log("[shopping] Loading active plan...");
  const activePlan = await convex.query(
    convexFunctions.dietPlans.getActive,
    {},
  );
  if (!activePlan) {
    throw new Error(
      "No active diet plan found. Generate a plan first with `cli/generate`.",
    );
  }

  const people = args.peopleOverride ?? activePlan.people ?? 1;

  const entries = await convex.query(
    convexFunctions.dietPlanEntries.listByPlan,
    {
      planId: activePlan._id,
    },
  );
  if (entries.length === 0) {
    throw new Error(
      "Active plan has no entries. Regenerate plan with `cli/generate`.",
    );
  }

  const uniqueDishIds = [...new Set(entries.map((entry) => entry.dishId))];
  const dishRows = [];

  for (const dishId of uniqueDishIds) {
    const dish = await convex.query(convexFunctions.dishes.getById, { dishId });
    if (!dish) {
      throw new Error(`Plan references missing dish id: ${dishId}`);
    }

    const dishIngredients = await convex.query(
      convexFunctions.dishIngredients.listByDishWithIngredient,
      { dishId },
    );

    const usageCount = entries.filter(
      (entry) => entry.dishId === dishId,
    ).length;
    for (let i = 0; i < usageCount; i += 1) {
      dishRows.push({
        dishId,
        dishName: dish.nameOriginal,
        ingredients: dishIngredients.map((relation) => ({
          quantity: relation.quantity,
          unit: relation.unit,
          ingredient: relation.ingredient
            ? {
                name: relation.ingredient.name,
                slug: relation.ingredient.slug,
                category: relation.ingredient.category,
              }
            : null,
        })),
      });
    }
  }

  console.log(`[shopping] Aggregating ${uniqueDishIds.length} dishes...`);
  const aggregation = buildShoppingAggregation({
    dishes: dishRows,
    people,
    roundGrams: args.roundGrams,
    roundMl: args.roundMl,
  });

  if (
    aggregation.missingDishMappings.length > 0 ||
    aggregation.missingIngredients.length > 0 ||
    aggregation.unitConflicts.length > 0
  ) {
    throw new Error(
      [
        "Cannot generate shopping list due to data issues.",
        aggregation.missingDishMappings.length > 0
          ? `Dishes without ingredients: ${aggregation.missingDishMappings.join(", ")}`
          : "",
        aggregation.missingIngredients.length > 0
          ? `Dishes with broken ingredient references: ${aggregation.missingIngredients.join(", ")}`
          : "",
        aggregation.unitConflicts.length > 0
          ? [
              "Ingredients with inconsistent units (same slug appears with multiple units):",
              ...aggregation.unitConflicts.map(
                (c) =>
                  `- ${c.ingredientName} [${c.ingredientSlug}] (${c.category}): ${c.units.join(" + ")}`,
              ),
            ].join("\n")
          : "",
        "Run `pnpm cli:bootstrap -- --unmapped` and retry.",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  if (aggregation.items.length === 0) {
    throw new Error("Shopping list is empty after aggregation.");
  }

  const text = formatShoppingListText({
    items: aggregation.items,
    people,
    planStartDateISO: activePlan.startDateISO,
  });

  console.log(
    `[shopping] Done. ${aggregation.items.length} items (plan=${activePlan._id}, source=${activePlan.source}).`,
  );

  if (args.export) {
    process.stdout.write(`${text}\n`);
  }

  if (args.copy) {
    const copied = await copyToClipboard(text);
    if (copied) {
      console.log(`Copied to clipboard using ${copied}.`);
    } else {
      console.log(
        "Clipboard command unavailable; list printed to stdout instead.",
      );
      if (!args.export) {
        process.stdout.write(`${text}\n`);
      }
    }
  }
}

async function copyToClipboard(text: string): Promise<string | null> {
  if (process.platform === "darwin") {
    const ok = await pipeToCommand("pbcopy", [], text);
    return ok ? "pbcopy" : null;
  }

  if (process.platform === "win32") {
    const ok = await pipeToCommand("cmd", ["/c", "clip"], text);
    return ok ? "clip" : null;
  }

  const xclip = await pipeToCommand("xclip", ["-selection", "clipboard"], text);
  if (xclip) {
    return "xclip";
  }
  return null;
}

function pipeToCommand(
  command: string,
  args: string[],
  inputText?: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["pipe", "ignore", "ignore"] });

    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));

    const text = inputText ?? "";
    child.stdin.write(text);
    child.stdin.end();
  });
}

main().catch((error) => {
  console.error(
    "shopping failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
