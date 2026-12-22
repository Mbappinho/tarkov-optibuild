import {
  autoBuildSlots,
  isBarrelSlot,
  isPlayerChoiceItem,
  isReceiverSlot,
  resolveSlotItems,
} from "../tarkov/slots";
import type {
  Catalog,
  CatalogItem,
  ItemSlot,
  OptimizeConstraints,
} from "../tarkov/types";
import { preferOpticReadyReceivers } from "./optic-rail";
import {
  effectiveErgo,
  isBetterBuild,
  type BuildMetrics,
} from "./scoring";
import type {
  ChosenPart,
  OptimizeProfile,
  Potential,
  PricedOffer,
  SlotProfile,
} from "./types";

export const NEUTRAL_POTENTIAL: Potential = {
  minRecoil: 0,
  maxErgo: 0,
  weight: 0,
  heat: 1,
  cool: 1,
  hasSuppressor: false,
};

export type SearchState = {
  catalog: Catalog;
  constraints: OptimizeConstraints;
  available: Set<string>;
  prices: Map<string, PricedOffer>;
  conflictSets: Map<string, Set<string>>;
  autoSlotsCache: Map<CatalogItem, ItemSlot[]>;
  potentials: Map<string, Potential>;
  slotItemCache: Map<ItemSlot, CatalogItem[]>;
  slotPotentialCache: Map<ItemSlot, Potential>;
  slotExplosionCache: Map<ItemSlot, number>;
  minFillCache: Map<ItemSlot, number>;
  deadline: number;
  nodeCeiling: number;
  maxNodes: number;
  timeBudgetMs: number;
  nodes: number;
  truncated: boolean;
  best: ChosenPart[] | null;
  bestMetrics: BuildMetrics;
  weapon: CatalogItem;
  profile: OptimizeProfile | null;
  barrelCandidates: Set<string>;
  barrelsVisited: Set<string>;
};

export function emptyProfile(): OptimizeProfile {
  return {
    searchCalls: 0,
    slotCandidatesCalls: 0,
    slotCandidatesMs: 0,
    conflictAwareCalls: 0,
    conflictAwareMs: 0,
    resolveSlotItemsCalls: 0,
    resolveSlotItemsMs: 0,
    slotExplosionCalls: 0,
    slotExplosionMs: 0,
    slots: {},
    barrelCandidates: [],
    barrelsVisited: [],
  };
}

export function slotProfile(
  state: SearchState,
  nameId: string,
): SlotProfile | null {
  if (!state.profile) return null;
  const current = state.profile.slots[nameId];
  if (current) return current;
  const created: SlotProfile = {
    calls: 0,
    ms: 0,
    itemsRanked: 0,
    cap: 0,
    branching: 0,
  };
  state.profile.slots[nameId] = created;
  return created;
}

export function buildConflictSets(catalog: Catalog): Map<string, Set<string>> {
  const sets = new Map<string, Set<string>>();
  for (const item of catalog.items.values()) {
    let set = sets.get(item.id);
    if (!set) {
      set = new Set();
      sets.set(item.id, set);
    }
    for (const otherId of item.conflictingItemIds) {
      set.add(otherId);
      if (!catalog.items.has(otherId)) continue;
      let otherSet = sets.get(otherId);
      if (!otherSet) {
        otherSet = new Set();
        sets.set(otherId, otherSet);
      }
      otherSet.add(item.id);
    }
  }
  return sets;
}

export function createSearchState(input: {
  catalog: Catalog;
  weapon: CatalogItem;
  constraints: OptimizeConstraints;
  available: Set<string>;
  prices: Map<string, PricedOffer>;
  timeBudgetMs: number;
  maxNodes: number;
  profileOn: boolean;
  initialMetrics: BuildMetrics;
}): SearchState {
  return {
    catalog: input.catalog,
    constraints: input.constraints,
    available: input.available,
    prices: input.prices,
    conflictSets: buildConflictSets(input.catalog),
    autoSlotsCache: new Map(),
    potentials: new Map(),
    slotItemCache: new Map(),
    slotPotentialCache: new Map(),
    slotExplosionCache: new Map(),
    minFillCache: new Map(),
    deadline: Date.now() + input.timeBudgetMs,
    nodeCeiling: input.maxNodes,
    maxNodes: input.maxNodes,
    timeBudgetMs: input.timeBudgetMs,
    nodes: 0,
    truncated: false,
    best: null,
    bestMetrics: { ...input.initialMetrics },
    weapon: input.weapon,
    profile: input.profileOn ? emptyProfile() : null,
    barrelCandidates: new Set(),
    barrelsVisited: new Set(),
  };
}

export function autoSlotsOf(item: CatalogItem, state: SearchState): ItemSlot[] {
  const cached = state.autoSlotsCache.get(item);
  if (cached) return cached;
  const computed = autoBuildSlots(item.slots);
  state.autoSlotsCache.set(item, computed);
  return computed;
}

export function itemsInSlot(slot: ItemSlot, state: SearchState): CatalogItem[] {
  const cached = state.slotItemCache.get(slot);
  if (cached) return cached;
  const start = state.profile ? performance.now() : 0;
  let items = resolveSlotItems(slot, state.catalog);
  if (isReceiverSlot(slot)) {
    const available = items.filter((item) => state.available.has(item.id));
    const ready = preferOpticReadyReceivers(slot, available, state.catalog);
    if (ready.length > 0 && ready.length < available.length) {
      items = ready;
    }
  }
  if (state.profile) {
    state.profile.resolveSlotItemsCalls += 1;
    state.profile.resolveSlotItemsMs += performance.now() - start;
  }
  state.slotItemCache.set(slot, items);
  return items;
}

export function slotHasPricedItems(slot: ItemSlot, state: SearchState): boolean {
  for (const item of itemsInSlot(slot, state)) {
    if (!state.available.has(item.id) || isPlayerChoiceItem(item, slot)) continue;
    if (state.prices.has(item.id)) return true;
  }
  return false;
}

export function itemsConflict(
  state: SearchState,
  itemId: string,
  otherId: string,
): boolean {
  return Boolean(state.conflictSets.get(itemId)?.has(otherId));
}

export function hasConflictWithChosen(
  state: SearchState,
  item: CatalogItem,
  chosenItemIds: Set<string>,
  chosenSlotIds: Set<string>,
): boolean {
  const conflicts = state.conflictSets.get(item.id);
  if (conflicts) {
    for (const id of conflicts) {
      if (chosenItemIds.has(id)) return true;
    }
  }
  for (const slotId of item.conflictingSlotIds) {
    if (chosenSlotIds.has(slotId)) return true;
  }
  return false;
}

export function minRequiredSlotsCost(
  slots: ItemSlot[],
  state: SearchState,
  visiting: Set<string>,
): number {
  let sum = 0;
  for (const slot of autoBuildSlots(slots)) {
    if (!slot.required) continue;
    sum += minSlotFillCost(slot, state, visiting);
  }
  return sum;
}

export function minSlotFillCost(
  slot: ItemSlot,
  state: SearchState,
  visiting: Set<string>,
): number {
  if (visiting.size === 0) {
    const cached = state.minFillCache.get(slot);
    if (cached !== undefined) return cached;
  }
  let min = Number.POSITIVE_INFINITY;
  for (const item of itemsInSlot(slot, state)) {
    if (!state.available.has(item.id) || isPlayerChoiceItem(item, slot)) continue;
    if (visiting.has(item.id)) continue;
    const offer = state.prices.get(item.id);
    if (!offer) continue;
    visiting.add(item.id);
    const nested = minRequiredSlotsCost(autoSlotsOf(item, state), state, visiting);
    visiting.delete(item.id);
    min = Math.min(min, offer.priceRub + nested);
  }
  const value = Number.isFinite(min) ? min : 0;
  if (visiting.size === 0) state.minFillCache.set(slot, value);
  return value;
}

type PotentialResult = {
  potential: Potential;
  hitCycle: boolean;
};

function computeItemPotentialInternal(
  item: CatalogItem,
  state: SearchState,
  visiting: Set<string>,
): PotentialResult {
  const cached = state.potentials.get(item.id);
  if (cached) return { potential: cached, hitCycle: false };
  if (visiting.has(item.id)) {
    return {
      potential: {
        minRecoil: item.recoilModifier,
        maxErgo: item.ergonomicsModifier,
        weight: item.weight,
        heat: item.heatFactor,
        cool: item.coolingFactor,
        hasSuppressor: item.isSuppressor,
      },
      hitCycle: true,
    };
  }

  visiting.add(item.id);
  let minRecoil = item.recoilModifier;
  let maxErgo = item.ergonomicsModifier;
  let weight = item.weight;
  let heat = item.heatFactor;
  let cool = item.coolingFactor;
  let hasSuppressor = item.isSuppressor;
  let hitCycle = false;

  for (const slot of autoSlotsOf(item, state)) {
    const child = slotPotentialInternal(slot, state, visiting);
    minRecoil += child.potential.minRecoil;
    maxErgo += child.potential.maxErgo;
    weight += child.potential.weight;
    heat *= child.potential.heat;
    cool *= child.potential.cool;
    if (child.potential.hasSuppressor) hasSuppressor = true;
    if (child.hitCycle) hitCycle = true;
  }

  visiting.delete(item.id);
  const potential: Potential = {
    minRecoil,
    maxErgo,
    weight,
    heat,
    cool,
    hasSuppressor,
  };
  if (!hitCycle) state.potentials.set(item.id, potential);
  return { potential, hitCycle };
}

export function computeItemPotential(
  item: CatalogItem,
  state: SearchState,
  visiting: Set<string> = new Set(),
): Potential {
  return computeItemPotentialInternal(item, state, visiting).potential;
}

function slotPotentialInternal(
  slot: ItemSlot,
  state: SearchState,
  visiting: Set<string>,
): PotentialResult {
  if (visiting.size === 0) {
    const cached = state.slotPotentialCache.get(slot);
    if (cached) return { potential: cached, hitCycle: false };
  }

  let minRecoil = slot.required ? Number.POSITIVE_INFINITY : 0;
  let maxErgo = slot.required ? Number.NEGATIVE_INFINITY : 0;
  let minWeight = slot.required ? Number.POSITIVE_INFINITY : 0;
  let minHeat = slot.required ? Number.POSITIVE_INFINITY : 1;
  let maxCool = slot.required ? Number.NEGATIVE_INFINITY : 1;
  let hasSuppressor = false;
  let found = false;
  let hitCycle = false;

  for (const item of itemsInSlot(slot, state)) {
    if (!state.available.has(item.id) || isPlayerChoiceItem(item, slot)) continue;
    found = true;
    const child = computeItemPotentialInternal(item, state, visiting);
    minRecoil = Math.min(minRecoil, child.potential.minRecoil);
    maxErgo = Math.max(maxErgo, child.potential.maxErgo);
    minWeight = Math.min(minWeight, child.potential.weight);
    minHeat = Math.min(minHeat, child.potential.heat);
    maxCool = Math.max(maxCool, child.potential.cool);
    if (child.potential.hasSuppressor) hasSuppressor = true;
    if (child.hitCycle) hitCycle = true;
  }

  if (!found) {
    if (visiting.size === 0) state.slotPotentialCache.set(slot, NEUTRAL_POTENTIAL);
    return { potential: NEUTRAL_POTENTIAL, hitCycle: false };
  }

  if (!slot.required) {
    minRecoil = Math.min(0, minRecoil);
    maxErgo = Math.max(0, maxErgo);
    minWeight = Math.min(0, minWeight);
    minHeat = Math.min(1, minHeat);
    maxCool = Math.max(1, maxCool);
  }

  const potential: Potential = {
    minRecoil,
    maxErgo,
    weight: minWeight,
    heat: minHeat,
    cool: maxCool,
    hasSuppressor,
  };
  if (visiting.size === 0 && !hitCycle) {
    state.slotPotentialCache.set(slot, potential);
  }
  return { potential, hitCycle };
}

export function slotPotential(
  slot: ItemSlot,
  state: SearchState,
  visiting: Set<string> = new Set(),
): Potential {
  return slotPotentialInternal(slot, state, visiting).potential;
}

export function remainingBound(
  slots: ItemSlot[],
  state: SearchState,
): Potential {
  let minRecoil = 0;
  let maxErgo = 0;
  let weight = 0;
  let heat = 1;
  let cool = 1;
  let hasSuppressor = false;

  for (const slot of autoBuildSlots(slots)) {
    const values = slotPotential(slot, state);
    minRecoil += values.minRecoil;
    maxErgo += values.maxErgo;
    weight += values.weight;
    heat *= values.heat;
    cool *= values.cool;
    if (values.hasSuppressor) hasSuppressor = true;
  }

  return { minRecoil, maxErgo, weight, heat, cool, hasSuppressor };
}

export function canBeatBest(
  state: SearchState,
  current: BuildMetrics,
  remaining: ItemSlot[],
): boolean {
  if (!state.best) return true;
  const bound = remainingBound(remaining, state);
  const objective = state.constraints.objective;
  const optimisticRecoil = current.recoilSum + bound.minRecoil;
  const optimisticErgo = current.ergoSum + bound.maxErgo;
  const optimisticHeat = current.heat * bound.heat;
  const optimisticCool = current.cool * bound.cool;
  const optimisticEffective = effectiveErgo(state.weapon, optimisticErgo);
  const bestEffective = effectiveErgo(state.weapon, state.bestMetrics.ergoSum);

  if (objective === "recoil") {
    if (optimisticRecoil !== state.bestMetrics.recoilSum) {
      return optimisticRecoil < state.bestMetrics.recoilSum;
    }
    return optimisticEffective >= bestEffective;
  }
  if (objective === "ergonomics") {
    if (optimisticEffective !== bestEffective) {
      return optimisticEffective > bestEffective;
    }
    return optimisticRecoil <= state.bestMetrics.recoilSum;
  }

  return isBetterBuild(
    state.weapon,
    objective,
    {
      recoilSum: optimisticRecoil,
      ergoSum: optimisticErgo,
      heat: optimisticHeat,
      cool: optimisticCool,
      cost: current.cost,
      weightKg: current.weightKg + bound.weight,
    },
    state.bestMetrics,
  );
}

export { isBarrelSlot };
