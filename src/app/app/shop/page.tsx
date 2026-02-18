"use client";

import { useQuery } from "convex/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "../../../../convex/_generated/api";
import { CATEGORY_LABELS } from "../../../../shared/dishMetadata";
import {
  buildShoppingAggregation,
  type ShoppingItem,
} from "../../../../shared/shoppingAggregator";

function trimNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(/\.?0+$/, "");
}

function useCheckedItems(planId: string | undefined) {
  const key = planId ? `platto-shop-${planId}` : null;

  const [checked, setChecked] = useState<Set<string>>(() => {
    if (!key) return new Set();
    try {
      const stored = localStorage.getItem(key);
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    if (!key) return;
    try {
      const stored = localStorage.getItem(key);
      setChecked(stored ? new Set(JSON.parse(stored)) : new Set());
    } catch {
      setChecked(new Set());
    }
  }, [key]);

  const toggle = useCallback(
    (slug: string) => {
      if (!key) return;
      setChecked((prev) => {
        const next = new Set(prev);
        if (next.has(slug)) next.delete(slug);
        else next.add(slug);
        localStorage.setItem(key, JSON.stringify([...next]));
        return next;
      });
    },
    [key],
  );

  return { checked, toggle };
}

export default function ShopPage() {
  const activePlan = useQuery(api.dietPlans.getActive, {});
  const entries = useQuery(
    api.dietPlanEntries.listByPlan,
    activePlan ? { planId: activePlan._id } : "skip",
  );

  const uniqueDishIds = useMemo(() => {
    if (!entries) return undefined;
    return [...new Set(entries.map((e) => e.dishId))];
  }, [entries]);

  const dishes = useQuery(
    api.dishes.getByIds,
    uniqueDishIds ? { dishIds: uniqueDishIds } : "skip",
  );

  const ingredientsByDish = useQuery(
    api.dishIngredients.listByDishIdsWithIngredient,
    uniqueDishIds ? { dishIds: uniqueDishIds } : "skip",
  );

  const people = activePlan?.people ?? 1;

  const shoppingData = useMemo(() => {
    if (!dishes || !ingredientsByDish || !entries) return null;
    if (!uniqueDishIds) return null;

    const dishMap = new Map(dishes.map((d) => [d._id, d]));
    const dishIngredientRows = uniqueDishIds.map((dishId) => ({
      dishId,
      dishName: dishMap.get(dishId)?.nameOriginal ?? "?",
      ingredients: (ingredientsByDish[dishId] ?? []).map((item) => ({
        quantity: item.quantity,
        unit: item.unit as "g" | "ml" | "unidad",
        ingredient: item.ingredient,
      })),
    }));

    return buildShoppingAggregation({
      dishes: dishIngredientRows,
      people,
      roundGrams: 5,
      roundMl: 10,
    });
  }, [dishes, ingredientsByDish, entries, uniqueDishIds, people]);

  const { checked, toggle } = useCheckedItems(activePlan?._id);

  if (activePlan === undefined) {
    return <LoadingSkeleton />;
  }

  if (activePlan === null) {
    return (
      <EmptyState
        message="No hay plan activo"
        actionLabel="Generar plan"
        actionHref="/app/generate"
      />
    );
  }

  if (!shoppingData) {
    return <LoadingSkeleton />;
  }

  const { items } = shoppingData;
  const total = items.length;
  const checkedCount = items.filter((item) =>
    checked.has(item.ingredientSlug),
  ).length;

  // Group by category
  const categories = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    const existing = categories.get(item.category);
    if (existing) existing.push(item);
    else categories.set(item.category, [item]);
  }

  const barWidth = total > 0 ? Math.round((checkedCount / total) * 20) : 0;
  const bar = `[${"=".repeat(barWidth)}${" ".repeat(20 - barWidth)}]`;

  return (
    <div>
      {/* Progress bar */}
      <div className="mb-4 flex items-center gap-3">
        <span className="font-mono text-xs text-muted-foreground">{bar}</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {checkedCount}/{total}
        </span>
      </div>

      {/* Category groups */}
      <div className="space-y-4 md:grid md:grid-cols-2 md:gap-x-8 md:space-y-0">
        {[...categories.entries()].map(([category, catItems]) => (
          <div key={category} className="mb-4 md:mb-0">
            <div className="mb-2 flex items-center gap-2">
              <Separator className="flex-1" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {CATEGORY_LABELS[category] ?? category}
              </span>
              <Separator className="flex-1" />
            </div>
            <div className="space-y-0.5">
              {catItems.map((item) => {
                const isChecked = checked.has(item.ingredientSlug);
                return (
                  <button
                    key={item.ingredientSlug}
                    type="button"
                    onClick={() => toggle(item.ingredientSlug)}
                    className="flex w-full items-center gap-3 px-1 py-1.5 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <Checkbox
                      checked={isChecked}
                      tabIndex={-1}
                      className="pointer-events-none"
                    />
                    <span
                      className={`flex-1 text-sm ${isChecked ? "text-muted-foreground line-through" : ""}`}
                    >
                      {item.ingredientName}
                    </span>
                    <span
                      className={`text-xs tabular-nums ${isChecked ? "text-muted-foreground line-through" : "text-muted-foreground"}`}
                    >
                      {trimNumber(item.quantity)} {item.unit}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-48" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-1">
          <Skeleton className="h-3 w-20" />
          {[1, 2, 3].map((j) => (
            <div key={j} className="flex items-center gap-3 py-1.5">
              <Skeleton className="h-4 w-4" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
