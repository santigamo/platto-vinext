"use client";

import { useQuery } from "convex/react";
import { useMemo } from "react";
import { MealCard } from "@/components/meal-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getDayIndex } from "@/lib/date";
import { api } from "../../../../convex/_generated/api";
import { DAY_NAMES_ES, MEAL_TYPES } from "../../../../shared/dishMetadata";

export default function PlanPage() {
  const activePlan = useQuery(api.dietPlans.getActive, {});
  const entries = useQuery(
    api.dietPlanEntries.listByPlan,
    activePlan ? { planId: activePlan._id } : "skip",
  );

  const dishIds = useMemo(() => {
    if (!entries) return undefined;
    return [...new Set(entries.map((e) => e.dishId))];
  }, [entries]);

  const dishes = useQuery(api.dishes.getByIds, dishIds ? { dishIds } : "skip");

  const todayIndex = activePlan
    ? getDayIndex(activePlan.startDateISO)
    : undefined;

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

  if (entries === undefined || dishes === undefined) {
    return <LoadingSkeleton />;
  }

  const dishMap = new Map(dishes.map((d) => [d._id, d]));

  return (
    <div className="md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3">
      {DAY_NAMES_ES.map((dayName, i) => {
        const dayEntries = entries.filter((e) => e.dayIndex === i);
        const isToday = todayIndex === i;
        return (
          <div key={dayName} className="mb-4 md:mb-0">
            <div className="mb-2 flex items-center gap-2">
              <h2 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {dayName}
              </h2>
              {isToday && (
                <span className="size-1 rounded-full bg-primary animate-pulse" />
              )}
            </div>
            <div className="space-y-2">
              {MEAL_TYPES.map((mealType) => {
                const mealEntries = dayEntries.filter(
                  (e) => e.mealType === mealType,
                );
                if (mealEntries.length === 0) return null;
                return (
                  <MealCard
                    key={mealType}
                    mealType={mealType}
                    entries={mealEntries}
                    dishMap={dishMap}
                    isCurrent={isToday && false}
                  />
                );
              })}
              {dayEntries.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  —
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="mb-4 md:mb-0">
          <Skeleton className="mb-2 h-3 w-16" />
          <div className="space-y-2">
            {[1, 2, 3].map((j) => (
              <div key={j} className="border border-border">
                <div className="border-b border-border px-3 py-1.5">
                  <Skeleton className="h-3 w-16" />
                </div>
                <div className="px-3 py-2">
                  <Skeleton className="h-4 w-32" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
