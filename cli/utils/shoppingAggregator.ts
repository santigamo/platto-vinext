export type ShoppingUnit = "g" | "ml" | "unidad";

export type DishIngredientRow = {
  dishId: string;
  dishName: string;
  ingredients: Array<{
    quantity: number;
    unit: ShoppingUnit;
    ingredient: {
      name: string;
      slug: string;
      category: string;
    } | null;
  }>;
};

export type ShoppingItem = {
  ingredientName: string;
  ingredientSlug: string;
  category: string;
  quantity: number;
  unit: "g" | "kg" | "ml" | "L" | "unidad";
};

export type ShoppingUnitConflict = {
  ingredientName: string;
  ingredientSlug: string;
  category: string;
  units: ShoppingUnit[];
};

export function buildShoppingAggregation(params: {
  dishes: DishIngredientRow[];
  people: number;
  roundGrams: number;
  roundMl: number;
}) {
  const missingDishMappings: string[] = [];
  const missingIngredients: string[] = [];
  const unitsBySlug = new Map<
    string,
    {
      ingredientName: string;
      ingredientSlug: string;
      category: string;
      units: Set<ShoppingUnit>;
    }
  >();
  const buckets = new Map<
    string,
    {
      ingredientName: string;
      ingredientSlug: string;
      category: string;
      quantity: number;
      unit: ShoppingUnit;
    }
  >();

  for (const dish of params.dishes) {
    if (dish.ingredients.length === 0) {
      missingDishMappings.push(dish.dishName);
      continue;
    }

    for (const row of dish.ingredients) {
      if (!row.ingredient) {
        missingIngredients.push(dish.dishName);
        continue;
      }

      let unitBucket = unitsBySlug.get(row.ingredient.slug);
      if (!unitBucket) {
        unitBucket = {
          ingredientName: row.ingredient.name,
          ingredientSlug: row.ingredient.slug,
          category: row.ingredient.category,
          units: new Set<ShoppingUnit>(),
        };
        unitsBySlug.set(row.ingredient.slug, unitBucket);
      }
      unitBucket.units.add(row.unit);

      const bucketKey = `${row.ingredient.slug}|${row.unit}`;
      const existing = buckets.get(bucketKey);
      const increment = row.quantity * params.people;

      if (existing) {
        existing.quantity += increment;
      } else {
        buckets.set(bucketKey, {
          ingredientName: row.ingredient.name,
          ingredientSlug: row.ingredient.slug,
          category: row.ingredient.category,
          quantity: increment,
          unit: row.unit,
        });
      }
    }
  }

  const items = [...buckets.values()]
    .map((bucket) => normalizeItem(bucket, params.roundGrams, params.roundMl))
    .sort((a, b) => {
      const categoryCompare = a.category.localeCompare(b.category);
      if (categoryCompare !== 0) {
        return categoryCompare;
      }
      return a.ingredientName.localeCompare(b.ingredientName);
    });

  const unitConflicts: ShoppingUnitConflict[] = [];
  for (const bucket of unitsBySlug.values()) {
    const units = [...bucket.units.values()].sort();
    if (units.length > 1) {
      unitConflicts.push({
        ingredientName: bucket.ingredientName,
        ingredientSlug: bucket.ingredientSlug,
        category: bucket.category,
        units,
      });
    }
  }
  unitConflicts.sort((a, b) =>
    a.ingredientName.localeCompare(b.ingredientName),
  );

  return {
    items,
    missingDishMappings: [...new Set(missingDishMappings)].sort(),
    missingIngredients: [...new Set(missingIngredients)].sort(),
    unitConflicts,
  };
}

function normalizeItem(
  bucket: {
    ingredientName: string;
    ingredientSlug: string;
    category: string;
    quantity: number;
    unit: ShoppingUnit;
  },
  roundGrams: number,
  roundMl: number,
): ShoppingItem {
  if (bucket.unit === "g") {
    const rounded = roundToStep(bucket.quantity, roundGrams);
    if (rounded >= 1000) {
      return {
        ingredientName: bucket.ingredientName,
        ingredientSlug: bucket.ingredientSlug,
        category: bucket.category,
        quantity: roundToPrecision(rounded / 1000, 2),
        unit: "kg",
      };
    }
    return {
      ingredientName: bucket.ingredientName,
      ingredientSlug: bucket.ingredientSlug,
      category: bucket.category,
      quantity: rounded,
      unit: "g",
    };
  }

  if (bucket.unit === "ml") {
    const rounded = roundToStep(bucket.quantity, roundMl);
    if (rounded >= 1000) {
      return {
        ingredientName: bucket.ingredientName,
        ingredientSlug: bucket.ingredientSlug,
        category: bucket.category,
        quantity: roundToPrecision(rounded / 1000, 2),
        unit: "L",
      };
    }
    return {
      ingredientName: bucket.ingredientName,
      ingredientSlug: bucket.ingredientSlug,
      category: bucket.category,
      quantity: rounded,
      unit: "ml",
    };
  }

  return {
    ingredientName: bucket.ingredientName,
    ingredientSlug: bucket.ingredientSlug,
    category: bucket.category,
    quantity: roundToPrecision(bucket.quantity, 2),
    unit: "unidad",
  };
}

function roundToStep(value: number, step: number) {
  if (step <= 0) {
    return value;
  }
  return Math.round(value / step) * step;
}

function roundToPrecision(value: number, precision: number) {
  const pow = 10 ** precision;
  return Math.round(value * pow) / pow;
}

export function formatShoppingListText(params: {
  items: ShoppingItem[];
  people: number;
  planStartDateISO: string;
}): string {
  const lines: string[] = [];
  lines.push(
    `Shopping list (people=${params.people}, week_start=${params.planStartDateISO})`,
  );
  lines.push("");

  let currentCategory = "";
  for (const item of params.items) {
    if (item.category !== currentCategory) {
      currentCategory = item.category;
      lines.push(`[${currentCategory}]`);
    }
    lines.push(
      `- ${item.ingredientName}: ${trimNumber(item.quantity)} ${item.unit}`,
    );
  }

  return `${lines.join("\n")}\n`;
}

function trimNumber(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(2).replace(/\.?0+$/, "");
}
