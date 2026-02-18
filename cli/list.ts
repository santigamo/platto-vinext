import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { parseListArgs } from "./utils/io";
import { MEAL_TYPES } from "./utils/schemas";

async function main() {
  const args = parseListArgs(process.argv.slice(2).filter((a) => a !== "--"));
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));

  switch (args.resource) {
    case "dishes": {
      const dishes = args.unmapped
        ? await convex.query(convexFunctions.dishes.listUnmapped, {
            limit: args.limit,
          })
        : await convex.query(convexFunctions.dishes.list, {
            limit: args.limit,
          });

      console.log(
        `dishes (${dishes.length})${args.unmapped ? " [unmapped]" : ""}`,
      );
      for (const dish of dishes) {
        console.log(`- ${dish.nameOriginal} [${dish.slug}]`);
        if (args.detail) {
          const relations = await convex.query(
            convexFunctions.dishIngredients.listByDishWithIngredient,
            { dishId: dish._id },
          );
          if (relations.length === 0) {
            console.log("    (no ingredients)");
          }
          for (const rel of relations) {
            const name = rel.ingredient?.name ?? "?";
            console.log(`    ${rel.quantity} ${rel.unit} ${name}`);
          }
          const fullDish = (await convex.query(convexFunctions.dishes.getById, {
            dishId: dish._id,
          })) as {
            mealTypes?: string[];
            season?: "verano" | "invierno" | "any";
            totalMacros?: {
              calories: number;
              protein: number;
              carbs: number;
              fat: number;
            };
          } | null;
          if (fullDish?.mealTypes && fullDish.mealTypes.length > 0) {
            console.log(`    mealTypes: ${fullDish.mealTypes.join(", ")}`);
          }
          if (fullDish?.season) {
            console.log(`    season: ${fullDish.season}`);
          }
          if (fullDish?.totalMacros) {
            const m = fullDish.totalMacros;
            console.log(
              `    macros: ${m.calories} kcal | P:${m.protein} C:${m.carbs} F:${m.fat}`,
            );
          }
        }
      }
      return;
    }

    case "ingredients": {
      const ingredients = await convex.query(convexFunctions.ingredients.list, {
        limit: args.limit,
      });

      console.log(`ingredients (${ingredients.length})`);
      for (const ingredient of ingredients) {
        if (!args.detail) {
          console.log(
            `- ${ingredient.name} [${ingredient.slug}] (${ingredient.category})`,
          );
          continue;
        }

        const unit = ingredient.canonicalUnit ?? "?";
        const conversions: string[] = [];
        if (ingredient.gramsPerUnit !== undefined) {
          conversions.push(`g_per_unidad=${ingredient.gramsPerUnit}`);
        }
        if (ingredient.gramsPerMl !== undefined) {
          conversions.push(`g_per_ml=${ingredient.gramsPerMl}`);
        }
        const conversionsSuffix =
          conversions.length > 0 ? ` conversions=${conversions.join(",")}` : "";

        console.log(
          `- ${ingredient.name} [${ingredient.slug}] (${ingredient.category}) unit=${unit}${conversionsSuffix}`,
        );
      }
      return;
    }

    case "rules": {
      const rules = await convex.query(convexFunctions.rules.list, {
        limit: args.limit,
      });

      console.log(`rules (${rules.length})`);
      for (const rule of rules) {
        console.log(`- [${rule.active ? "active" : "inactive"}] ${rule.text}`);
      }
      return;
    }

    case "plans": {
      const plans = await convex.query(convexFunctions.dietPlans.list, {
        limit: args.limit,
      });

      console.log(`plans (${plans.length})`);
      for (const plan of plans) {
        console.log(
          `- [${plan.active ? "active" : "inactive"}] ${plan.startDateISO} ${plan.tz} source=${plan.source}`,
        );
        if (plan.reasoning) {
          console.log(`  reasoning: ${plan.reasoning}`);
        }
        if (!args.detail) {
          continue;
        }
        await printPlanDetail(convex, {
          planId: plan._id,
          source: plan.source,
        });
      }
      return;
    }

    case "stats": {
      const [dishes, unmappedDishes, plans, activeRules, recentImports] =
        await Promise.all([
          convex.query(convexFunctions.dishes.list, {
            limit: Number.MAX_SAFE_INTEGER,
          }),
          convex.query(convexFunctions.dishes.listUnmapped, {
            limit: Number.MAX_SAFE_INTEGER,
          }),
          convex.query(convexFunctions.dietPlans.list, {
            limit: Number.MAX_SAFE_INTEGER,
          }),
          convex.query(convexFunctions.rules.listActive, {}),
          convex.query(convexFunctions.imports.listRecent, { limit: 10 }),
        ]);

      const mappedCount = dishes.length - unmappedDishes.length;
      const mappedPercent =
        dishes.length === 0
          ? 0
          : Math.round((mappedCount / dishes.length) * 100);

      console.log("stats");
      console.log(`- dishes: ${dishes.length}`);
      console.log(
        `- dishes mapped: ${mappedCount}/${dishes.length} (${mappedPercent}%)`,
      );
      console.log(`- plans: ${plans.length}`);
      console.log(`- active rules: ${activeRules.length}`);

      if (args.detail) {
        const unitsBySlug = new Map<
          string,
          { name: string; units: Set<string> }
        >();
        await Promise.all(
          dishes.map(async (dish) => {
            const relations = await convex.query(
              convexFunctions.dishIngredients.listByDishWithIngredient,
              { dishId: dish._id },
            );
            for (const rel of relations) {
              const ingredient = rel.ingredient;
              if (!ingredient) {
                continue;
              }
              let bucket = unitsBySlug.get(ingredient.slug);
              if (!bucket) {
                bucket = { name: ingredient.name, units: new Set<string>() };
                unitsBySlug.set(ingredient.slug, bucket);
              }
              bucket.units.add(rel.unit);
            }
          }),
        );

        const conflicts = [...unitsBySlug.entries()]
          .map(([slug, data]) => ({
            slug,
            name: data.name,
            units: [...data.units.values()].sort(),
          }))
          .filter((c) => c.units.length > 1)
          .sort((a, b) => a.name.localeCompare(b.name));

        console.log(`- unit conflicts: ${conflicts.length}`);
        if (conflicts.length > 0) {
          for (const c of conflicts) {
            console.log(`  - ${c.name} [${c.slug}]: ${c.units.join(" + ")}`);
          }
        }
      } else {
        console.log("- unit conflicts: (run with --detail)");
      }

      console.log("- recent imports:");

      if (recentImports.length === 0) {
        console.log("  - none");
      } else {
        for (const item of recentImports) {
          console.log(
            `  - ${item.status} ${item.filePath} prompt=${item.promptVersion}`,
          );
        }
      }
      return;
    }
  }
}

const DAY_NAMES_ES = [
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
  "domingo",
] as const;

async function printPlanDetail(
  convex: ReturnType<typeof createConvexClient>,
  params: { planId: string; source: string },
) {
  const entries = await convex.query(
    convexFunctions.dietPlanEntries.listByPlan,
    {
      planId: params.planId,
    },
  );

  if (entries.length === 0) {
    console.log("  detail: no entries");
    return;
  }

  const dishIds = [...new Set(entries.map((entry) => entry.dishId))];
  const dishes = await Promise.all(
    dishIds.map((dishId) =>
      convex.query(convexFunctions.dishes.getById, { dishId }),
    ),
  );
  const dishNameById = new Map(
    dishes
      .filter((dish): dish is NonNullable<typeof dish> => dish !== null)
      .map((dish) => [dish._id, dish.nameOriginal]),
  );

  const dayIndexes = [...new Set(entries.map((entry) => entry.dayIndex))].sort(
    (a, b) => a - b,
  );
  const dayIndexSet = new Set(dayIndexes);
  const isPairedGenerate = params.source.includes(":paired:");

  for (const dayIndex of dayIndexes) {
    const dayName = DAY_NAMES_ES[dayIndex] ?? "dia_desconocido";
    const pairedSuffix =
      isPairedGenerate && dayIndex >= 3 && dayIndexSet.has(dayIndex - 3)
        ? ` [= day ${dayIndex - 3}]`
        : "";
    console.log(`  day ${dayIndex} (${dayName})${pairedSuffix}`);

    for (const mealType of MEAL_TYPES) {
      const mealEntries = entries.filter(
        (entry) => entry.dayIndex === dayIndex && entry.mealType === mealType,
      );

      const dishNames = mealEntries.map(
        (entry) =>
          dishNameById.get(entry.dishId) ?? `[missing:${entry.dishId}]`,
      );
      const rendered = dishNames.length > 0 ? dishNames.join(" | ") : "(empty)";
      console.log(`    - ${mealType}: ${rendered}`);
    }
  }
}

main().catch((error) => {
  console.error(
    "list failed:",
    error instanceof Error ? (error.stack ?? error.message) : String(error),
  );
  process.exitCode = 1;
});
