"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "../../../../convex/_generated/api";
import {
  DAY_NAMES_SHORT_ES,
  MEAL_LABELS,
  MEAL_TYPES,
  type MealType,
} from "../../../../shared/dishMetadata";

function getDayIndex(startDateISO: string): number {
  const start = new Date(`${startDateISO}T00:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - start.getTime()) / 86400000);
}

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

  const dishes = useQuery(
    api.dishes.getByIds,
    dishIds ? { dishIds } : "skip",
  );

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
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-sm text-muted-foreground">No hay plan activo</p>
        <Link
          href="/app/generate"
          className="bg-primary px-4 py-2 text-xs font-bold uppercase tracking-wider text-primary-foreground"
        >
          Generar plan
        </Link>
      </div>
    );
  }

  if (entries === undefined || dishes === undefined) {
    return <LoadingSkeleton />;
  }

  const dishMap = new Map(dishes.map((d) => [d._id, d]));
  const dayEntries = entries.filter((e) => e.dayIndex === activeDay);

  return (
    <div>
      {/* Day tabs */}
      <div className="mb-4 flex gap-1">
        {DAY_NAMES_SHORT_ES.map((name, i) => {
          const isActive = activeDay === i;
          const isToday = todayIndex === i;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setSelectedDay(i)}
              className={`flex-1 py-2 text-center text-[10px] font-bold uppercase tracking-wider transition-colors ${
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

      {/* Meal cards */}
      <div className="space-y-3">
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
            />
          );
        })}
        {dayEntries.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Sin comidas para este dia
          </p>
        )}
      </div>
    </div>
  );
}

function MealCard({
  mealType,
  entries,
  dishMap,
}: {
  mealType: MealType;
  entries: Array<{ dishId: string }>;
  dishMap: Map<string, { _id: string; nameOriginal: string }>;
}) {
  return (
    <div className="border border-border">
      <div className="border-b border-border px-3 py-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {MEAL_LABELS[mealType]}
        </span>
      </div>
      <div className="px-3 py-2">
        {entries.map((entry, i) => {
          const dish = dishMap.get(entry.dishId);
          return (
            <p key={`${entry.dishId}-${i}`} className="text-sm leading-relaxed">
              {dish?.nameOriginal ?? "—"}
            </p>
          );
        })}
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div>
      <div className="mb-4 flex gap-1">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-10 flex-1 animate-pulse bg-muted" />
        ))}
      </div>
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="border border-border">
            <div className="border-b border-border px-3 py-1.5">
              <div className="h-3 w-16 animate-pulse bg-muted" />
            </div>
            <div className="px-3 py-2">
              <div className="h-4 w-48 animate-pulse bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
