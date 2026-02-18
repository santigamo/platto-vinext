"use client";

import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { MealCard } from "@/components/meal-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentMealType, getDayIndex } from "@/lib/date";
import { api } from "../../../../convex/_generated/api";
import {
  DAY_NAMES_ES,
  DAY_NAMES_SHORT_ES,
  MEAL_TYPES,
} from "../../../../shared/dishMetadata";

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

  const defaultDay =
    todayIndex !== undefined && todayIndex >= 0 && todayIndex <= 5
      ? todayIndex
      : 0;

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const activeDay = selectedDay ?? defaultDay;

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
  const currentMeal = getCurrentMealType();

  return (
    <div>
      {/* Mobile: day tabs + single day */}
      <div className="md:hidden">
        <div className="mb-4 flex gap-1">
          {DAY_NAMES_SHORT_ES.map((name, i) => {
            const isActive = activeDay === i;
            const isToday = todayIndex === i;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedDay(i)}
                className={`flex-1 py-2 text-center text-[10px] font-bold uppercase tracking-wider transition-colors hover:bg-foreground/90 hover:text-background focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  isActive
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {name}
                {isToday && (
                  <span className="mt-0.5 block text-[8px] leading-none">
                    {isActive ? "\u25AA" : "\u25AB"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <DayMeals
          entries={entries}
          dayIndex={activeDay}
          dishMap={dishMap}
          isToday={todayIndex === activeDay}
          currentMeal={currentMeal}
        />
      </div>

      {/* Desktop: all days grid */}
      <div className="hidden md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {DAY_NAMES_ES.map((dayName, i) => {
          const isToday = todayIndex === i;
          return (
            <div key={dayName}>
              <div className="mb-2 flex items-center gap-2">
                <h2 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {dayName}
                </h2>
                {isToday && (
                  <span className="size-1 animate-pulse rounded-full bg-primary" />
                )}
              </div>
              <DayMeals
                entries={entries}
                dayIndex={i}
                dishMap={dishMap}
                isToday={isToday}
                currentMeal={currentMeal}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DayMeals({
  entries,
  dayIndex,
  dishMap,
  isToday,
  currentMeal,
}: {
  entries: Array<{ dayIndex: number; mealType: string; dishId: string }>;
  dayIndex: number;
  dishMap: Map<string, { _id: string; nameOriginal: string }>;
  isToday: boolean;
  currentMeal: string;
}) {
  const dayEntries = entries.filter((e) => e.dayIndex === dayIndex);
  return (
    <div className="space-y-2">
      {MEAL_TYPES.map((mealType) => {
        const mealEntries = dayEntries.filter((e) => e.mealType === mealType);
        if (mealEntries.length === 0) return null;
        return (
          <MealCard
            key={mealType}
            mealType={mealType}
            entries={mealEntries}
            dishMap={dishMap}
            isCurrent={isToday && mealType === currentMeal}
          />
        );
      })}
      {dayEntries.length === 0 && (
        <p className="py-4 text-center text-sm text-muted-foreground">—</p>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div>
      {/* Mobile skeleton */}
      <div className="md:hidden">
        <div className="mb-4 flex gap-1">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-10 flex-1" />
          ))}
        </div>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((j) => (
            <div key={j} className="border border-border">
              <div className="border-b border-border px-3 py-1.5">
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="px-3 py-2">
                <Skeleton className="h-4 w-48" />
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Desktop skeleton */}
      <div className="hidden md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i}>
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
    </div>
  );
}
