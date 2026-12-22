import type { Catalog, OptimizeConstraints } from "../tarkov/types";
import { buildAvailabilityIndex } from "./availability";
import { createSearchState } from "./bounds";
import { pickMagazine } from "./magazine";
import { assembleBuildResult, toBuildPart, type BuildMetrics } from "./scoring";
import {
  attachBestMagazine,
  greedyFillIronSights,
  runBranchAndBound,
} from "./search";
import {
  OptimizerError,
  type BuildPart,
  type OptimizeOptions,
  type OptimizeProfile,
  type OptimizeResult,
  type SlotProfile,
} from "./types";

export const DEFAULT_TIME_BUDGET_MS = 4000;
export const DEFAULT_MAX_NODES = 650_000;

export type {
  BuildPart,
  OptimizeOptions,
  OptimizeProfile,
  OptimizeResult,
  SlotProfile,
};

export function optimizeWeapon(
  catalog: Catalog,
  weaponId: string,
  constraints: OptimizeConstraints,
  options?: OptimizeOptions,
): OptimizeResult {
  const weapon = catalog.items.get(weaponId);
  if (!weapon || !weapon.isWeapon) {
    throw new OptimizerError("weapon_not_found", 404, "Weapon not found in catalog");
  }

  const timeBudgetMs = options?.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const maxNodes = options?.maxNodes ?? DEFAULT_MAX_NODES;
  const profileOn =
    options?.profile === true || process.env.OPTIMIZE_PROFILE === "1";

  const { available, prices } = buildAvailabilityIndex(catalog, constraints);
  const initialMag = pickMagazine(
    catalog,
    weapon,
    constraints,
    [],
    constraints.budget,
  );
  const initialMetrics: BuildMetrics = {
    recoilSum: initialMag?.item.recoilModifier ?? 0,
    ergoSum: initialMag?.item.ergonomicsModifier ?? 0,
    heat: initialMag?.item.heatFactor ?? 1,
    cool: initialMag?.item.coolingFactor ?? 1,
    weightKg: weapon.weight + (initialMag?.item.weight ?? 0),
    cost: 0,
  };

  const magCost = initialMag?.priceRub ?? 0;
  const searchConstraints: OptimizeConstraints = {
    ...constraints,
    budget:
      constraints.budget == null ? null : Math.max(0, constraints.budget - magCost),
  };

  const state = createSearchState({
    catalog,
    weapon,
    constraints: searchConstraints,
    available,
    prices,
    timeBudgetMs,
    maxNodes,
    profileOn,
    initialMetrics,
  });

  runBranchAndBound(state, initialMetrics);
  greedyFillIronSights(state);
  attachBestMagazine(state, initialMag, constraints.budget);

  const parts: BuildPart[] = (state.best ?? []).map(toBuildPart);
  const elapsedMs = timeBudgetMs - Math.max(0, state.deadline - Date.now());

  if (state.profile) {
    state.profile.barrelCandidates = [...state.barrelCandidates].sort();
    state.profile.barrelsVisited = [...state.barrelsVisited].sort();
  }

  return assembleBuildResult({
    catalog,
    weapon,
    objective: constraints.objective,
    parts,
    recoilModifierSum: state.best ? state.bestMetrics.recoilSum : 0,
    ergonomicsModifierSum: state.best ? state.bestMetrics.ergoSum : 0,
    heat: state.best ? state.bestMetrics.heat : 1,
    cool: state.best ? state.bestMetrics.cool : 1,
    weightKg: state.best ? state.bestMetrics.weightKg : weapon.weight,
    hasSuppressor: Boolean(
      state.best?.some((entry) => entry.item.isSuppressor),
    ),
    costRub: state.best ? state.bestMetrics.cost : 0,
    truncated: state.truncated,
    nodesVisited: state.nodes,
    elapsedMs,
    profile: state.profile ?? undefined,
  });
}
