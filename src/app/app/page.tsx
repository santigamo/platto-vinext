"use client";

import { useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { MealCard } from "@/components/meal-card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDayIndex } from "@/lib/date";
import { api } from "../../../convex/_generated/api";
import { MEAL_TYPES, type MealType } from "../../../shared/dishMetadata";

function getCurrentMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 10) return "desayuno";
  if (hour < 12) return "almuerzo";
  if (hour < 13) return "post_almuerzo";
  if (hour < 16) return "comida";
  if (hour < 19) return "merienda";
  return "cena";
}

export default function TodayPage() {
  const router = useRouter();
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

  const dayIndex = activePlan
    ? getDayIndex(activePlan.startDateISO)
    : undefined;

  useEffect(() => {
    if (activePlan === null) {
      router.replace("/app/plan");
      return;
    }
    if (dayIndex !== undefined && (dayIndex < 0 || dayIndex > 5)) {
      router.replace("/app/plan");
    }
  }, [activePlan, dayIndex, router]);

  if (
    activePlan === undefined ||
    entries === undefined ||
    dishes === undefined
  ) {
    return <LoadingSkeleton />;
  }

  if (
    activePlan === null ||
    dayIndex === undefined ||
    dayIndex < 0 ||
    dayIndex > 5
  ) {
    return null;
  }

  const dishMap = new Map(dishes.map((d) => [d._id, d]));
  const todayEntries = entries.filter((e) => e.dayIndex === dayIndex);
  const currentMeal = getCurrentMealType();

  const dayDate = new Date(`${activePlan.startDateISO}T00:00:00`);
  dayDate.setDate(dayDate.getDate() + dayIndex);
  const dayLabel = dayDate
    .toLocaleDateString("es", {
      weekday: "long",
      day: "numeric",
      month: "short",
    })
    .toUpperCase();

  return (
    <div>
      <h1 className="mb-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        {dayLabel}
      </h1>
      <div className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
        {MEAL_TYPES.map((mealType) => {
          const mealEntries = todayEntries.filter(
            (e) => e.mealType === mealType,
          );
          if (mealEntries.length === 0) return null;
          const isCurrent = mealType === currentMeal;
          return (
            <MealCard
              key={mealType}
              mealType={mealType}
              entries={mealEntries}
              dishMap={dishMap}
              isCurrent={isCurrent}
            />
          );
        })}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="border border-border">
          <div className="border-b border-border px-3 py-1.5">
            <Skeleton className="h-3 w-16" />
          </div>
          <div className="px-3 py-2">
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
      ))}
    </div>
  );
}
