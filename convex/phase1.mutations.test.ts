import { describe, expect, it } from "vitest";
import { setMetadata, upsert as upsertDish } from "./dishes";
import { upsert as upsertDishIngredient } from "./dishIngredients";
import { MEAL_TYPES } from "./lib/dishMetadata";

type AnyDoc = { _id: string; [key: string]: unknown };
type EqRange = { eq: (field: string, value: unknown) => EqRange };
type MutationWithHandler<TArgs, TResult> = {
  _handler: (ctx: { db: unknown }, args: TArgs) => Promise<TResult>;
};

function createFakeCtx(seed: Partial<Record<string, AnyDoc[]>> = {}) {
  const tables: Record<string, AnyDoc[]> = {
    dishes: [...(seed.dishes ?? [])],
    ingredients: [...(seed.ingredients ?? [])],
    dishIngredients: [...(seed.dishIngredients ?? [])],
  };

  const db = {
    query(tableName: string) {
      return {
        withIndex(_indexName: string, builder?: (q: EqRange) => void) {
          const filters: Array<{ field: string; value: unknown }> = [];
          const range = {
            eq(field: string, value: unknown) {
              filters.push({ field, value });
              return range;
            },
          };
          if (builder) {
            builder(range);
          }

          const findMatches = () =>
            (tables[tableName] ?? []).filter((doc) =>
              filters.every((f) => doc[f.field] === f.value),
            );

          return {
            async unique() {
              const matches = findMatches();
              return matches.length > 0 ? matches[0] : null;
            },
            async first() {
              const matches = findMatches();
              return matches.length > 0 ? matches[0] : null;
            },
            async collect() {
              return findMatches();
            },
          };
        },
      };
    },
    async get(id: string) {
      for (const docs of Object.values(tables)) {
        const found = docs.find((doc) => doc._id === id);
        if (found) {
          return found;
        }
      }
      return null;
    },
    async insert(tableName: string, doc: Record<string, unknown>) {
      const id = `${tableName}:${(tables[tableName] ?? []).length + 1}`;
      const created = { _id: id, ...doc };
      tables[tableName] = [...(tables[tableName] ?? []), created];
      return id;
    },
    async patch(id: string, patchDoc: Record<string, unknown>) {
      for (const [tableName, docs] of Object.entries(tables)) {
        const idx = docs.findIndex((doc) => doc._id === id);
        if (idx >= 0) {
          const next = { ...docs[idx], ...patchDoc };
          tables[tableName] = [
            ...docs.slice(0, idx),
            next,
            ...docs.slice(idx + 1),
          ];
          return;
        }
      }
    },
  };

  return {
    ctx: { db },
    getTable(tableName: string) {
      return tables[tableName] ?? [];
    },
  };
}

describe("Phase 1 mutations", () => {
  it("upserts dishes by slug without duplication", async () => {
    const fake = createFakeCtx();
    const handler = (
      upsertDish as unknown as MutationWithHandler<
        { nameOriginal: string; slug?: string },
        { created: boolean }
      >
    )._handler;

    const first = await handler(fake.ctx, {
      nameOriginal: "Yogur natural con nueces",
    });
    const second = await handler(fake.ctx, {
      nameOriginal: "Yogur natural con nueces",
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(fake.getTable("dishes")).toHaveLength(1);
    expect(fake.getTable("dishes")[0]?.mealTypes).toEqual(MEAL_TYPES);
  });

  it("upserts dish-ingredient relations by composite key", async () => {
    const fake = createFakeCtx();
    const handler = (
      upsertDishIngredient as unknown as MutationWithHandler<
        {
          dishId: string;
          ingredientId: string;
          quantity: number;
          unit: "g" | "ml" | "unidad";
        },
        { created: boolean }
      >
    )._handler;

    await fake.ctx.db.insert("ingredients", {
      name: "Pechuga de pollo",
      slug: "pechuga-de-pollo",
      category: "carnes",
      canonicalUnit: "g",
      createdAt: Date.now(),
    });

    const first = await handler(fake.ctx, {
      dishId: "dishes:1",
      ingredientId: "ingredients:1",
      quantity: 150,
      unit: "g",
    });
    const second = await handler(fake.ctx, {
      dishId: "dishes:1",
      ingredientId: "ingredients:1",
      quantity: 180,
      unit: "g",
    });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(fake.getTable("dishIngredients")).toHaveLength(1);
    expect(fake.getTable("dishIngredients")[0]?.quantity).toBe(180);
  });

  it("normalizes dish metadata mealTypes deterministically", async () => {
    const fake = createFakeCtx();
    const upsertHandler = (
      upsertDish as unknown as MutationWithHandler<
        { nameOriginal: string; slug?: string },
        { dishId: string }
      >
    )._handler;
    const setMetadataHandler = (
      setMetadata as unknown as MutationWithHandler<
        {
          dishId: string;
          mealTypes: Array<
            | "desayuno"
            | "almuerzo"
            | "post_almuerzo"
            | "comida"
            | "merienda"
            | "cena"
          >;
          season?: "verano" | "invierno" | "any";
        },
        { dishId: string }
      >
    )._handler;

    const created = await upsertHandler(fake.ctx, {
      nameOriginal: "Merluza a la plancha",
    });
    await setMetadataHandler(fake.ctx, {
      dishId: created.dishId,
      mealTypes: ["cena", "desayuno", "cena"],
      season: "invierno",
    });

    const saved = fake.getTable("dishes")[0];
    expect(saved?.mealTypes).toEqual(["desayuno", "cena"]);
    expect(saved?.season).toBe("invierno");
  });
});
