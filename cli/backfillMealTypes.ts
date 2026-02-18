import { makeFunctionReference } from "convex/server";
import { MEAL_TYPES, type MealType } from "../shared/dishMetadata";
import { mapWithConcurrency, parseConcurrency } from "./utils/concurrency";
import { convexFunctions, createConvexClient } from "./utils/convex";
import { loadEnv, requireEnv } from "./utils/env";
import { askForConfirmation } from "./utils/io";

type CliArgs = {
  dryRun: boolean;
  yes: boolean;
  force: boolean;
  concurrency: number;
};

function parseArgs(argv: string[]): CliArgs {
  const parsed: CliArgs = {
    dryRun: false,
    yes: false,
    force: false,
    concurrency: parseConcurrency(
      process.env.NUTRIPLAN_METADATA_CONCURRENCY,
      5,
      "NUTRIPLAN_METADATA_CONCURRENCY",
    ),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected positional arg: ${token}`);
    }

    const [flag, inlineValue] = token.split("=", 2);
    switch (flag) {
      case "--dry-run":
        parsed.dryRun = true;
        break;
      case "--yes":
        parsed.yes = true;
        break;
      case "--force":
        parsed.force = true;
        break;
      case "--concurrency": {
        const value = inlineValue ?? argv[i + 1];
        if (!value) {
          throw new Error("Missing value for --concurrency");
        }
        if (!inlineValue) {
          i += 1;
        }
        parsed.concurrency = parseConcurrency(
          value,
          5,
          "NUTRIPLAN_METADATA_CONCURRENCY",
        );
        break;
      }
      default:
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  return parsed;
}

function normalizeText(raw: string | undefined | null): string {
  return (raw ?? "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}+/gu, "");
}

function normalizeMealTypes(mealTypes: MealType[]): MealType[] {
  const set = new Set(mealTypes);
  return MEAL_TYPES.filter((mealType) => set.has(mealType));
}

function inferMealTypesFromText(rawText: string): MealType[] {
  const text = normalizeText(rawText);

  // Hard override: lentils are always a main dish (user: "lentejas siempre comida o cena")
  if (/\blentejas?\b/.test(text)) {
    return ["comida", "cena"];
  }

  // 1) Always lunch/dinner for cold/salad dishes (user decision #1)
  const isAlwaysComidaOCena =
    /\b(ensalada|ensaladilla|gazpacho|salmorejo|sushi)\b/.test(text);
  if (isAlwaysComidaOCena) {
    return ["comida", "cena"];
  }

  // 2) Eggs/tortilla variants are treated as main dish (user decision #3)
  const isEggMainDish =
    /\b(huevos?\s+estrellad\w*|tortilla\s+de\s+(jamon|queso)|tortilla\s+de\s+jamon\s+dulce|tortilla\s+de\s+patatas)\b/.test(
      text,
    );
  if (isEggMainDish) {
    return ["comida", "cena"];
  }

  // 3) Sandwich/toast are breakfast/snack only (user decision #2)
  const isSandwichOrToast =
    /\b(bocadillo|sandwich|sanduich|wrap|bikini|tosta(das)?)\b/.test(text);
  if (isSandwichOrToast) {
    return ["desayuno", "almuerzo", "merienda"];
  }

  const looksLikeMeasuredPortion = /^\s*\d+\s*[-]?\s*(g|gr|ml)\b/.test(text);
  if (looksLikeMeasuredPortion) {
    return ["almuerzo", "post_almuerzo", "merienda"];
  }

  const isFruit =
    /\b(frutas?|manzanas?|platanos?|bananas?|naranjas?|narnajas?|mandarinas?|kiwis?|kivis?|arandanos?|brandanos?|sandia(s)?|melon(es)?|cerezas?|fresas?|uvas?|peras?|melocoton(es)?|nectarinas?|ciruelas?|granadas?|higos?|mangos?|pinas?|pomelos?|clementinas?|castanas?)\b/.test(
      text,
    );
  if (isFruit) {
    return ["desayuno", "almuerzo", "post_almuerzo", "merienda"];
  }

  const isShake =
    /\b(batido|shake|smoothie|prote|proteina|protein|whey|cazo|cazos)\b/.test(
      text,
    );
  if (isShake) {
    return ["desayuno", "almuerzo", "post_almuerzo", "merienda"];
  }

  const isBreakfastLike =
    /\b(kefir|yogur|yogurt|avena|muesli|tostad|cereales|leche|cafe|te|infusion|gachas|tortitas|queso\s+fresco)\b/.test(
      text,
    );
  if (isBreakfastLike) {
    return ["desayuno", "almuerzo", "merienda", "post_almuerzo"];
  }

  const isSnackDessert =
    /\b(gelatina|natilla|choco|chocolate|tortitas\s+de\s+arroz|barrita|galletas)\b/.test(
      text,
    );
  if (isSnackDessert) {
    return ["almuerzo", "post_almuerzo", "merienda"];
  }

  // Hummus with palitos is typically a side for a main dish (user request #2)
  const isHummusSide =
    /\bhummus\b/.test(text) && /\b(palitos|zanahoria|nachos)\b/.test(text);
  if (isHummusSide) {
    return ["comida", "cena"];
  }

  const isSnackSavory = /\b(hummus)\b/.test(text);
  if (isSnackSavory) {
    return ["almuerzo", "post_almuerzo", "merienda"];
  }

  const hasPeanut = /\b(acahuete)\b/.test(text);
  if (hasPeanut) {
    return ["desayuno", "almuerzo", "merienda", "post_almuerzo"];
  }

  const isGenericSalty = /\b(salado)\b/.test(text);
  if (isGenericSalty) {
    return ["almuerzo", "post_almuerzo", "merienda"];
  }

  const isPlainCuredMeat = /\b(jamon\s+serrano)\b/.test(text);
  if (isPlainCuredMeat) {
    return ["almuerzo", "post_almuerzo", "merienda"];
  }

  const isSoupOrStew =
    /\b(caldos?|sopas?|guisos?|estofad\w*|cocid\w*|potaj\w*|fabada\w*|callos?|crema\s+de|pure\w*|lentejas?|garbanzos?|alubias?|judias?)\b/.test(
      text,
    );
  if (isSoupOrStew) {
    return ["comida", "cena"];
  }

  const isSaladOrCold =
    /\b(ensalada|ensaladilla|gazpacho|salmorejo|sushi)\b/.test(text);
  if (isSaladOrCold) {
    return ["comida", "cena"];
  }

  const isMainDish =
    /\b(a\s+la\s+plancha|al\s+horno|saltead\w*|brasead\w*|hamburguesa|albondig\w*|menestra|paella|fajitas?|wok|pulled\s+pork|ravioli|risotto|quinoa|lasan\w*|spaghett?i|spaguetti|espaguetis?|huevos?|tortilla\s+de\s+patatas|patatas?\s+cocidas?|patatas?\s+y\s+pimientos|pollo|pavo|ternera|cerdo|lomo|secreto|pescado|dorada|merluza|atun|at[úu]n|salmon|salm[óo]n|arroz|pasta|macarrones|pizza|champinones?|esparragos?|guisantes?|alcachofas?|verduras)\b/.test(
      text,
    );
  if (isMainDish) {
    return ["comida", "cena"];
  }

  return [...MEAL_TYPES];
}

function mealTypesKey(mealTypes: MealType[]): string {
  return normalizeMealTypes(mealTypes).join(",");
}

async function main() {
  const args = parseArgs(process.argv.slice(2).filter((a) => a !== "--"));
  const env = loadEnv();
  const convex = createConvexClient(requireEnv(env.CONVEX_URL, "CONVEX_URL"));

  const listDishes = makeFunctionReference<
    "query",
    { limit?: number },
    Array<{
      _id: string;
      slug: string;
      nameOriginal: string;
      mealTypes?: unknown;
      season?: unknown;
    }>
  >("dishes:list");

  const dishes = await convex.query(listDishes, {});
  if (dishes.length === 0) {
    console.log("No dishes found.");
    return;
  }

  const fullMealTypesKey = MEAL_TYPES.join(",");
  const updates: Array<{
    dishId: string;
    slug: string;
    nameOriginal: string;
    fromKey: string;
    toMealTypes: MealType[];
    toKey: string;
    season?: "verano" | "invierno" | "any";
  }> = [];

  const beforeDist: Record<string, number> = {};
  const afterDist: Record<string, number> = {};
  const stillAnySlotSamples: Array<{ slug: string; nameOriginal: string }> = [];
  const changedSamples: Array<{
    slug: string;
    fromKey: string;
    toKey: string;
    nameOriginal: string;
  }> = [];

  for (const dish of dishes) {
    const rawMealTypes = dish.mealTypes;
    const currentMealTypes = Array.isArray(rawMealTypes)
      ? normalizeMealTypes(
          rawMealTypes.filter(
            (v): v is MealType =>
              typeof v === "string" &&
              (MEAL_TYPES as readonly string[]).includes(v),
          ),
        )
      : [];
    const fromKey = mealTypesKey(currentMealTypes);
    beforeDist[fromKey] = (beforeDist[fromKey] ?? 0) + 1;

    const shouldUpdate =
      args.force || fromKey === "" || fromKey === fullMealTypesKey;
    if (!shouldUpdate) {
      afterDist[fromKey] = (afterDist[fromKey] ?? 0) + 1;
      continue;
    }

    const inferred = normalizeMealTypes(
      inferMealTypesFromText(`${dish.slug} ${dish.nameOriginal}`),
    );
    const toKey = mealTypesKey(inferred);
    afterDist[toKey] = (afterDist[toKey] ?? 0) + 1;

    if (toKey === fullMealTypesKey && stillAnySlotSamples.length < 30) {
      stillAnySlotSamples.push({
        slug: dish.slug,
        nameOriginal: dish.nameOriginal,
      });
    }

    if (toKey === fromKey) {
      continue;
    }

    const season =
      dish.season === "verano" ||
      dish.season === "invierno" ||
      dish.season === "any"
        ? dish.season
        : undefined;

    updates.push({
      dishId: dish._id,
      slug: dish.slug,
      nameOriginal: dish.nameOriginal,
      fromKey,
      toMealTypes: inferred,
      toKey,
      season,
    });

    if (changedSamples.length < 25) {
      changedSamples.push({
        slug: dish.slug,
        nameOriginal: dish.nameOriginal,
        fromKey,
        toKey,
      });
    }
  }

  console.log(`[metadata] Fetched ${dishes.length} dishes`);
  console.log(`[metadata] Proposed updates: ${updates.length}`);

  function printTopDist(title: string, dist: Record<string, number>) {
    const sorted = Object.entries(dist).sort((a, b) => b[1] - a[1]);
    console.log(`\n${title}`);
    for (const [key, count] of sorted.slice(0, 12)) {
      const label = key.length === 0 ? "(invalid/missing)" : key;
      console.log(`  ${count.toString().padStart(4, " ")}  ${label}`);
    }
  }

  printTopDist("[metadata] Before mealTypes distribution (top)", beforeDist);
  printTopDist("[metadata] After (inferred) distribution (top)", afterDist);

  const stillAnySlot = afterDist[fullMealTypesKey] ?? 0;
  console.log(
    `\n[metadata] Would remain as MEAL_TYPES (any-slot): ${stillAnySlot}`,
  );

  if (stillAnySlotSamples.length > 0) {
    const sorted = stillAnySlotSamples.sort((a, b) =>
      a.slug.localeCompare(b.slug),
    );
    console.log("\n[metadata] Examples that would remain any-slot (sample):");
    for (const dish of sorted.slice(0, 20)) {
      console.log(`  - ${dish.slug} — ${dish.nameOriginal}`);
    }
  }

  if (changedSamples.length > 0) {
    const sorted = changedSamples.sort((a, b) => a.slug.localeCompare(b.slug));
    console.log("\n[metadata] Examples of changes (sample):");
    for (const dish of sorted.slice(0, 15)) {
      console.log(`  - ${dish.slug}: ${dish.fromKey} → ${dish.toKey}`);
    }
  }

  if (args.dryRun) {
    console.log("\n--dry-run: no changes applied.");
    return;
  }

  if (updates.length === 0) {
    console.log("No changes to apply.");
    return;
  }

  if (!args.yes) {
    const confirmed = await askForConfirmation(
      `\nApply ${updates.length} dish metadata update(s)?`,
    );
    if (!confirmed) {
      console.log("Aborted.");
      return;
    }
  }

  let applied = 0;
  let failed = 0;

  await mapWithConcurrency(updates, args.concurrency, async (update, index) => {
    try {
      await convex.mutation(convexFunctions.dishes.setMetadata, {
        dishId: update.dishId,
        mealTypes: update.toMealTypes,
        season: update.season,
      });
      applied += 1;
    } catch (error) {
      failed += 1;
      console.error(
        `[metadata] Failed (${update.slug}):`,
        error instanceof Error ? error.message : error,
      );
    }

    if ((index + 1) % 25 === 0 || index === updates.length - 1) {
      console.log(`[metadata] Progress: ${index + 1}/${updates.length}`);
    }
  });

  console.log(`\n[metadata] Done. applied=${applied} failed=${failed}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
