import type { DishSeason } from "./dishMetadata";
import type { PlanningDish } from "./generatePlanner";

export type TargetSeason = Exclude<DishSeason, "any"> | "transition";

export function inferTargetSeasonFromWeekStart(
  weekStartISO: string,
): TargetSeason {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartISO)) {
    throw new Error(`Invalid weekStart format: ${weekStartISO}`);
  }
  const month = Number.parseInt(weekStartISO.slice(5, 7), 10);
  if (!Number.isFinite(month) || month < 1 || month > 12) {
    throw new Error(`Invalid month in weekStart: ${weekStartISO}`);
  }

  if (month >= 11 || month <= 3) {
    return "invierno";
  }
  if (month >= 5 && month <= 9) {
    return "verano";
  }
  return "transition";
}

export function filterCandidatesBySeason(
  candidates: PlanningDish[],
  targetSeason: TargetSeason,
): PlanningDish[] {
  if (targetSeason === "transition") {
    return candidates;
  }

  return candidates.filter((dish) => {
    const season = dish.season;
    return season === undefined || season === "any" || season === targetSeason;
  });
}

export function selectCandidatesForLlm(params: {
  candidates: PlanningDish[];
  max: number;
  seed: string;
}): { selected: PlanningDish[]; truncated: boolean; originalCount: number } {
  const shuffled = deterministicShuffle(params.candidates, params.seed);
  if (shuffled.length <= params.max) {
    return {
      selected: shuffled,
      truncated: false,
      originalCount: shuffled.length,
    };
  }

  return {
    selected: shuffled.slice(0, params.max),
    truncated: true,
    originalCount: shuffled.length,
  };
}

function deterministicShuffle<T extends { slug: string }>(
  items: T[],
  seed: string,
): T[] {
  return items
    .map((item, index) => ({
      item,
      score: seededHash(`${seed}|${item.slug}|${index}`),
    }))
    .sort((left, right) => {
      if (left.score !== right.score) {
        return left.score - right.score;
      }
      return left.item.slug.localeCompare(right.item.slug);
    })
    .map((entry) => entry.item);
}

function seededHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
