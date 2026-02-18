"use client";

import { MEAL_LABELS, type MealType } from "../../shared/dishMetadata";
import { Badge } from "./ui/badge";
import { Panel, PanelBody, PanelHeader } from "./ui/panel";

export function MealCard({
  mealType,
  entries,
  dishMap,
  isCurrent,
}: {
  mealType: MealType;
  entries: Array<{ dishId: string }>;
  dishMap: Map<string, { _id: string; nameOriginal: string }>;
  isCurrent?: boolean;
}) {
  return (
    <Panel variant={isCurrent ? "active" : "default"}>
      <PanelHeader>
        <Badge
          variant="outline"
          className="text-[10px] uppercase tracking-wider"
        >
          {MEAL_LABELS[mealType]}
        </Badge>
      </PanelHeader>
      <PanelBody>
        {entries.map((entry, i) => {
          const dish = dishMap.get(entry.dishId);
          return (
            <p key={`${entry.dishId}-${i}`} className="text-sm leading-relaxed">
              {dish?.nameOriginal ?? "—"}
            </p>
          );
        })}
      </PanelBody>
    </Panel>
  );
}
