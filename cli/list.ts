import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { parseListArgs } from "./utils/io";

async function main() {
  const args = parseListArgs(
    process.argv.slice(2).filter((a) => a !== "--"),
  );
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
      }
      return;
    }

    case "ingredients": {
      const ingredients = await convex.query(convexFunctions.ingredients.list, {
        limit: args.limit,
      });

      console.log(`ingredients (${ingredients.length})`);
      for (const ingredient of ingredients) {
        console.log(
          `- ${ingredient.name} [${ingredient.slug}] (${ingredient.category})`,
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

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`list failed: ${message}`);
  process.exitCode = 1;
});
