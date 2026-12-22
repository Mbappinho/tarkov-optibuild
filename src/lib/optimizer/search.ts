import { autoBuildSlots, isBarrelSlot, isIronSightSlot } from "../tarkov/slots";
import type { ItemSlot } from "../tarkov/types";
import {
  autoSlotsOf,
  canBeatBest,
  hasConflictWithChosen,
  slotProfile,
  type SearchState,
} from "./bounds";
import { pickMagazine, type MagazinePick } from "./magazine";
import { isBranchingSlot, selectSlotCandidates, slotExplosion } from "./ranking";
import { isBetterBuild, objectiveRank, type BuildMetrics } from "./scoring";
import type { ChosenPart } from "./types";

const MIN_BRANCH_NODES = 10_000;

function addItemExclusions(
  state: SearchState,
  itemId: string,
  conflictingSlotIds: string[],
  excludedItems: Set<string>,
  excludedSlots: Set<string>,
): void {
  const conflicts = state.conflictSets.get(itemId);
  if (conflicts) {
    for (const id of conflicts) excludedItems.add(id);
  }
  for (const slotId of conflictingSlotIds) excludedSlots.add(slotId);
}

function searchNode(
  state: SearchState,
  slots: ItemSlot[],
  chosen: ChosenPart[],
  chosenItemIds: Set<string>,
  chosenSlotIds: Set<string>,
  excludedItems: Set<string>,
  excludedSlots: Set<string>,
  metrics: BuildMetrics,
): void {
  if (Date.now() > state.deadline || state.nodes > state.maxNodes) {
    state.truncated = true;
    return;
  }
  if (state.nodes > state.nodeCeiling) {
    state.truncated = true;
    return;
  }
  state.nodes += 1;
  if (state.profile) state.profile.searchCalls += 1;

  const pending = autoBuildSlots(
    slots.filter((slot) => !excludedSlots.has(slot.id)),
  ).sort((left, right) => {
    const explosion = slotExplosion(left, state) - slotExplosion(right, state);
    if (explosion !== 0) return explosion;
    return left.nameId.localeCompare(right.nameId);
  });

  if (pending.length === 0) {
    if (
      state.constraints.requireSuppressor &&
      !chosen.some((entry) => entry.item.isSuppressor)
    ) {
      return;
    }
    if (
      !state.best ||
      isBetterBuild(
        state.weapon,
        state.constraints.objective,
        metrics,
        state.bestMetrics,
      )
    ) {
      state.best = chosen.slice();
      state.bestMetrics = { ...metrics };
    }
    return;
  }

  if (!canBeatBest(state, metrics, pending)) return;

  const moneyLeft =
    state.constraints.budget == null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, state.constraints.budget - metrics.cost);

  const slot = pending[0];
  const rest = pending.slice(1);
  const candidates = selectSlotCandidates(
    slot,
    state,
    moneyLeft,
    excludedItems,
    rest,
    {
      recoilSum: metrics.recoilSum,
      ergoSum: metrics.ergoSum,
      heat: metrics.heat,
      cool: metrics.cool,
      weight: metrics.weightKg,
    },
  );

  const remainingNodes =
    Math.min(state.maxNodes, state.nodeCeiling) - state.nodes;
  const splitBudget =
    isBranchingSlot(slot, state) &&
    candidates.some((candidate) => candidate.item !== null) &&
    candidates.length > 1;
  if (splitBudget) {
    const stats = slotProfile(state, slot.nameId);
    if (stats) stats.branching += 1;
  }

  let leftover = 0;
  const share = splitBudget
    ? Math.max(MIN_BRANCH_NODES, Math.floor(remainingNodes / candidates.length))
    : remainingNodes;

  for (const candidate of candidates) {
    const savedCeiling = state.nodeCeiling;
    if (splitBudget) {
      state.nodeCeiling = Math.min(savedCeiling, state.nodes + share + leftover);
    }

    if (!candidate.item) {
      searchNode(
        state,
        rest,
        chosen,
        chosenItemIds,
        chosenSlotIds,
        excludedItems,
        excludedSlots,
        metrics,
      );
    } else {
      const item = candidate.item;
      if (
        !excludedItems.has(item.id) &&
        !hasConflictWithChosen(state, item, chosenItemIds, chosenSlotIds)
      ) {
        const nextExcludedItems = new Set(excludedItems);
        const nextExcludedSlots = new Set(excludedSlots);
        addItemExclusions(
          state,
          item.id,
          item.conflictingSlotIds,
          nextExcludedItems,
          nextExcludedSlots,
        );

        chosenItemIds.add(item.id);
        chosenSlotIds.add(slot.id);
        chosen.push({
          slotId: slot.id,
          slotName: slot.name,
          slotNameId: slot.nameId,
          item,
          priceRub: candidate.priceRub,
          vendor: candidate.vendor,
        });
        if (isBarrelSlot(slot)) state.barrelsVisited.add(item.shortName);

        searchNode(
          state,
          autoSlotsOf(item, state).concat(rest),
          chosen,
          chosenItemIds,
          chosenSlotIds,
          nextExcludedItems,
          nextExcludedSlots,
          {
            recoilSum: metrics.recoilSum + item.recoilModifier,
            ergoSum: metrics.ergoSum + item.ergonomicsModifier,
            heat: metrics.heat * item.heatFactor,
            cool: metrics.cool * item.coolingFactor,
            cost: metrics.cost + candidate.priceRub,
            weightKg: metrics.weightKg + item.weight,
          },
        );

        chosen.pop();
        chosenItemIds.delete(item.id);
        chosenSlotIds.delete(slot.id);
      }
    }

    if (splitBudget) {
      leftover = Math.max(0, state.nodeCeiling - state.nodes);
      state.nodeCeiling = savedCeiling;
    }
  }
}

export function runBranchAndBound(
  state: SearchState,
  initialMetrics: BuildMetrics,
): void {
  searchNode(
    state,
    state.weapon.slots,
    [],
    new Set(),
    new Set(),
    new Set(),
    new Set(),
    initialMetrics,
  );
}

export function greedyFillIronSights(state: SearchState): void {
  if (!state.best) return;
  const chosen = state.best.slice();
  const chosenItemIds = new Set<string>();
  const chosenSlotIds = new Set<string>();
  const excludedItems = new Set<string>();
  const excludedSlots = new Set<string>();

  for (const entry of chosen) {
    chosenItemIds.add(entry.item.id);
    chosenSlotIds.add(entry.slotId);
    excludedItems.add(entry.item.id);
    addItemExclusions(
      state,
      entry.item.id,
      entry.item.conflictingSlotIds,
      excludedItems,
      excludedSlots,
    );
  }

  let changed = true;
  while (changed) {
    changed = false;
    const pending: ItemSlot[] = autoSlotsOf(state.weapon, state).slice();
    for (const entry of chosen) {
      pending.push(...autoSlotsOf(entry.item, state));
    }

    for (const slot of pending) {
      if (chosenSlotIds.has(slot.id) || excludedSlots.has(slot.id)) continue;
      if (!isIronSightSlot(slot)) continue;

      const leftover =
        state.constraints.budget == null
          ? Number.POSITIVE_INFINITY
          : Math.max(0, state.constraints.budget - state.bestMetrics.cost);
      const candidates = selectSlotCandidates(
        slot,
        state,
        leftover,
        excludedItems,
        [],
        {
          recoilSum: state.bestMetrics.recoilSum,
          ergoSum: state.bestMetrics.ergoSum,
          heat: state.bestMetrics.heat,
          cool: state.bestMetrics.cool,
          weight: state.bestMetrics.weightKg,
        },
      );
      const best = candidates.find((candidate) => candidate.item !== null);
      if (!best?.item || best.priceRub > leftover) continue;
      if (hasConflictWithChosen(state, best.item, chosenItemIds, chosenSlotIds)) {
        continue;
      }

      const currentRank = objectiveRank(
        state.bestMetrics.recoilSum,
        state.bestMetrics.ergoSum,
        state.bestMetrics.heat,
        state.bestMetrics.cool,
        state.constraints.objective,
        state.weapon,
        state.bestMetrics.weightKg,
      );
      if (best.rank <= currentRank) continue;

      chosen.push({
        slotId: slot.id,
        slotName: slot.name,
        slotNameId: slot.nameId,
        item: best.item,
        priceRub: best.priceRub,
        vendor: best.vendor,
      });
      chosenItemIds.add(best.item.id);
      chosenSlotIds.add(slot.id);
      excludedItems.add(best.item.id);
      addItemExclusions(
        state,
        best.item.id,
        best.item.conflictingSlotIds,
        excludedItems,
        excludedSlots,
      );

      state.bestMetrics = {
        recoilSum: state.bestMetrics.recoilSum + best.item.recoilModifier,
        ergoSum: state.bestMetrics.ergoSum + best.item.ergonomicsModifier,
        heat: state.bestMetrics.heat * best.item.heatFactor,
        cool: state.bestMetrics.cool * best.item.coolingFactor,
        weightKg: state.bestMetrics.weightKg + best.item.weight,
        cost: state.bestMetrics.cost + best.priceRub,
      };
      changed = true;
    }
  }

  state.best = chosen;
}

export function attachBestMagazine(
  state: SearchState,
  initial: MagazinePick | null,
  totalBudget: number | null,
): void {
  if (!state.best) return;
  const chosenItems = state.best.map((entry) => entry.item);
  const remainingBudget =
    totalBudget == null ? null : Math.max(0, totalBudget - state.bestMetrics.cost);
  const picked = pickMagazine(
    state.catalog,
    state.weapon,
    state.constraints,
    chosenItems,
    remainingBudget,
  );

  const initialWeight = initial?.item.weight ?? 0;
  const initialErgo = initial?.item.ergonomicsModifier ?? 0;
  const initialRecoil = initial?.item.recoilModifier ?? 0;
  const initialHeat = initial?.item.heatFactor ?? 1;
  const initialCool = initial?.item.coolingFactor ?? 1;

  const nextWeight = picked?.item.weight ?? 0;
  const nextErgo = picked?.item.ergonomicsModifier ?? 0;
  const nextRecoil = picked?.item.recoilModifier ?? 0;
  const nextHeat = picked?.item.heatFactor ?? 1;
  const nextCool = picked?.item.coolingFactor ?? 1;
  const nextCost = picked?.priceRub ?? 0;

  state.bestMetrics = {
    recoilSum: state.bestMetrics.recoilSum + (nextRecoil - initialRecoil),
    ergoSum: state.bestMetrics.ergoSum + (nextErgo - initialErgo),
    heat: (state.bestMetrics.heat / initialHeat) * nextHeat,
    cool: (state.bestMetrics.cool / initialCool) * nextCool,
    weightKg: state.bestMetrics.weightKg + (nextWeight - initialWeight),
    cost: state.bestMetrics.cost + nextCost,
  };

  if (!picked) return;
  state.best.push({
    slotId: picked.slot.id,
    slotName: picked.slot.name,
    slotNameId: picked.slot.nameId,
    item: picked.item,
    priceRub: picked.priceRub,
    vendor: picked.vendor,
  });
}
