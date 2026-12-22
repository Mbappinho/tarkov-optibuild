import {
  isBarrelSlot,
  isIronSightSlot,
  isPlayerChoiceItem,
  isReceiverSlot,
  isShallowSlot,
} from "../tarkov/slots";
import type { CatalogItem, ItemSlot } from "../tarkov/types";
import {
  autoSlotsOf,
  computeItemPotential,
  itemsConflict,
  itemsInSlot,
  minRequiredSlotsCost,
  slotHasPricedItems,
  slotProfile,
  type SearchState,
} from "./bounds";
import { preferOpticReadyReceivers } from "./optic-rail";
import { objectiveRank, suppressorRank } from "./scoring";
import type {
  Candidate,
  Potential,
  PricedOffer,
  RankContext,
} from "./types";

const MAX_CANDIDATES_PER_SLOT = 20;
const RANK_POOL_FACTOR = 2;

type EligibleEntry = {
  item: CatalogItem;
  offer: PricedOffer;
  potential: Potential;
  cheap: number;
};

function rankWith(state: SearchState, ctx: RankContext): number {
  return objectiveRank(
    ctx.recoilSum,
    ctx.ergoSum,
    ctx.heat,
    ctx.cool,
    state.constraints.objective,
    state.weapon,
    ctx.weight,
  );
}

export function slotExplosion(slot: ItemSlot, state: SearchState): number {
  if (isIronSightSlot(slot)) return -1;
  const cached = state.slotExplosionCache.get(slot);
  if (cached !== undefined) {
    if (state.profile) state.profile.slotExplosionCalls += 1;
    return cached;
  }
  const start = state.profile ? performance.now() : 0;
  const items = itemsInSlot(slot, state).slice(0, 12);
  let value = 0;
  if (items.length > 0) {
    let nested = 0;
    for (const item of items) nested += autoSlotsOf(item, state).length;
    value = nested / items.length;
  }
  if (state.profile) {
    state.profile.slotExplosionCalls += 1;
    state.profile.slotExplosionMs += performance.now() - start;
  }
  state.slotExplosionCache.set(slot, value);
  return value;
}

export function isBranchingSlot(slot: ItemSlot, state: SearchState): boolean {
  return (
    slotExplosion(slot, state) >= 1.5 ||
    isBarrelSlot(slot) ||
    isReceiverSlot(slot)
  );
}

export function candidateCap(slot: ItemSlot, state: SearchState): number {
  if (isShallowSlot(slot)) return 2;
  if (isReceiverSlot(slot) || slotExplosion(slot, state) >= 2) {
    return 8;
  }
  return MAX_CANDIDATES_PER_SLOT;
}

function lookaheadSlots(slots: ItemSlot[], state: SearchState): ItemSlot[] {
  return slots.filter(
    (slot) => !isShallowSlot(slot) && slotExplosion(slot, state) < 1.5,
  );
}

function isChildBlocked(
  state: SearchState,
  child: CatalogItem,
  chosen: CatalogItem[],
  extraExcluded: Set<string>,
): boolean {
  if (extraExcluded.has(child.id)) return true;
  for (const prev of chosen) {
    if (itemsConflict(state, prev.id, child.id)) return true;
  }
  return false;
}

export function conflictAwarePotential(
  item: CatalogItem,
  state: SearchState,
  excludedItems: Set<string>,
  visiting: Set<string>,
  ctx: RankContext,
): Potential {
  if (state.profile) state.profile.conflictAwareCalls += 1;
  if (visiting.has(item.id)) {
    return {
      minRecoil: item.recoilModifier,
      maxErgo: item.ergonomicsModifier,
      weight: item.weight,
      heat: item.heatFactor,
      cool: item.coolingFactor,
      hasSuppressor: item.isSuppressor,
    };
  }
  visiting.add(item.id);

  type NestedOption = {
    child: CatalogItem;
    nested: Potential;
    rank: number;
  };

  const needSuppressor = state.constraints.requireSuppressor;
  const childCtx: RankContext = {
    recoilSum: ctx.recoilSum + item.recoilModifier,
    ergoSum: ctx.ergoSum + item.ergonomicsModifier,
    heat: ctx.heat * item.heatFactor,
    cool: ctx.cool * item.coolingFactor,
    weight: ctx.weight + item.weight,
  };
  const slotOptions: { slot: ItemSlot; options: NestedOption[] }[] = [];
  let hasSuppressor = item.isSuppressor;

  for (const slot of autoSlotsOf(item, state)) {
    const options: NestedOption[] = [];
    for (const child of itemsInSlot(slot, state)) {
      if (!state.available.has(child.id) || isPlayerChoiceItem(child, slot)) {
        continue;
      }
      if (excludedItems.has(child.id)) continue;
      if (itemsConflict(state, item.id, child.id)) continue;
      const nested = conflictAwarePotential(
        child,
        state,
        excludedItems,
        visiting,
        childCtx,
      );
      options.push({
        child,
        nested,
        rank: suppressorRank(
          rankWith(state, {
            recoilSum: childCtx.recoilSum + nested.minRecoil,
            ergoSum: childCtx.ergoSum + nested.maxErgo,
            heat: childCtx.heat * nested.heat,
            cool: childCtx.cool * nested.cool,
            weight: childCtx.weight + nested.weight,
          }),
          nested.hasSuppressor,
          needSuppressor,
        ),
      });
    }
    options.sort((left, right) => right.rank - left.rank);
    slotOptions.push({ slot, options });
  }

  slotOptions.sort((left, right) => {
    const leftBest = left.options[0]?.rank ?? Number.NEGATIVE_INFINITY;
    const rightBest = right.options[0]?.rank ?? Number.NEGATIVE_INFINITY;
    return rightBest - leftBest;
  });

  let minRecoil = item.recoilModifier;
  let maxErgo = item.ergonomicsModifier;
  let heat = item.heatFactor;
  let cool = item.coolingFactor;
  let weight = item.weight;
  const chosen: CatalogItem[] = [];
  const extraExcluded = new Set(excludedItems);

  for (const { slot, options } of slotOptions) {
    const feasible = options.filter(
      (option) => !isChildBlocked(state, option.child, chosen, extraExcluded),
    );
    const pick =
      needSuppressor && !item.isSuppressor
        ? (feasible.find((option) => option.nested.hasSuppressor) ?? feasible[0])
        : feasible[0];
    if (!pick) continue;

    const emptyRank = rankWith(state, {
      recoilSum: ctx.recoilSum + minRecoil,
      ergoSum: ctx.ergoSum + maxErgo,
      heat: ctx.heat * heat,
      cool: ctx.cool * cool,
      weight: ctx.weight + weight,
    });
    const pickRank = suppressorRank(
      rankWith(state, {
        recoilSum: ctx.recoilSum + minRecoil + pick.nested.minRecoil,
        ergoSum: ctx.ergoSum + maxErgo + pick.nested.maxErgo,
        heat: ctx.heat * heat * pick.nested.heat,
        cool: ctx.cool * cool * pick.nested.cool,
        weight: ctx.weight + weight + pick.nested.weight,
      }),
      pick.nested.hasSuppressor,
      needSuppressor,
    );
    if (!slot.required && pickRank <= emptyRank) continue;

    minRecoil += pick.nested.minRecoil;
    maxErgo += pick.nested.maxErgo;
    heat *= pick.nested.heat;
    cool *= pick.nested.cool;
    weight += pick.nested.weight;
    if (pick.nested.hasSuppressor) hasSuppressor = true;
    chosen.push(pick.child);
    extraExcluded.add(pick.child.id);
    const childConflicts = state.conflictSets.get(pick.child.id);
    if (childConflicts) {
      for (const id of childConflicts) extraExcluded.add(id);
    }
  }

  visiting.delete(item.id);
  return { minRecoil, maxErgo, weight, heat, cool, hasSuppressor };
}

function timedConflictAware(
  item: CatalogItem,
  state: SearchState,
  excludedItems: Set<string>,
  ctx: RankContext,
): Potential {
  if (!state.profile) {
    return conflictAwarePotential(item, state, excludedItems, new Set(), ctx);
  }
  const start = performance.now();
  const result = conflictAwarePotential(item, state, excludedItems, new Set(), ctx);
  state.profile.conflictAwareMs += performance.now() - start;
  return result;
}

export function rankCandidateWithLookahead(
  item: CatalogItem,
  state: SearchState,
  excludedItems: Set<string>,
  siblings: ItemSlot[],
  ctx: RankContext,
  offer: PricedOffer,
): Candidate {
  const extraExcluded = new Set(excludedItems);
  const itemConflicts = state.conflictSets.get(item.id);
  if (itemConflicts) {
    for (const id of itemConflicts) extraExcluded.add(id);
  }

  const potential = timedConflictAware(item, state, extraExcluded, ctx);
  let lookRecoil = 0;
  let lookErgo = 0;
  let lookHeat = 1;
  let lookCool = 1;
  let lookWeight = 0;
  let lookSuppressor = false;
  const installed: RankContext = {
    recoilSum: ctx.recoilSum + potential.minRecoil,
    ergoSum: ctx.ergoSum + potential.maxErgo,
    heat: ctx.heat * potential.heat,
    cool: ctx.cool * potential.cool,
    weight: ctx.weight + potential.weight,
  };

  for (const sibling of siblings) {
    let bestNested: Potential | null = null;
    let bestRank = Number.NEGATIVE_INFINITY;
    for (const child of itemsInSlot(sibling, state)) {
      if (!state.available.has(child.id) || isPlayerChoiceItem(child, sibling)) {
        continue;
      }
      if (extraExcluded.has(child.id)) continue;
      const nested = timedConflictAware(child, state, extraExcluded, installed);
      const rank = suppressorRank(
        rankWith(state, {
          recoilSum: installed.recoilSum + nested.minRecoil,
          ergoSum: installed.ergoSum + nested.maxErgo,
          heat: installed.heat * nested.heat,
          cool: installed.cool * nested.cool,
          weight: installed.weight + nested.weight,
        }),
        nested.hasSuppressor,
        state.constraints.requireSuppressor,
      );
      if (rank > bestRank) {
        bestRank = rank;
        bestNested = nested;
      }
    }
    if (!bestNested) continue;
    const siblingEmpty = rankWith(state, installed);
    if (!sibling.required && bestRank <= siblingEmpty) continue;
    lookRecoil += bestNested.minRecoil;
    lookErgo += bestNested.maxErgo;
    lookHeat *= bestNested.heat;
    lookCool *= bestNested.cool;
    lookWeight += bestNested.weight;
    if (bestNested.hasSuppressor) lookSuppressor = true;
  }

  return {
    item,
    priceRub: offer.priceRub,
    vendor: offer.label,
    hasSuppressor: potential.hasSuppressor,
    rank: suppressorRank(
      rankWith(state, {
        recoilSum: installed.recoilSum + lookRecoil,
        ergoSum: installed.ergoSum + lookErgo,
        heat: installed.heat * lookHeat,
        cool: installed.cool * lookCool,
        weight: installed.weight + lookWeight,
      }),
      potential.hasSuppressor || lookSuppressor,
      state.constraints.requireSuppressor,
    ),
  };
}

function collectEligible(
  slot: ItemSlot,
  state: SearchState,
  leftover: number,
  excludedItems: Set<string>,
  rest: ItemSlot[],
  ctx: RankContext,
): EligibleEntry[] {
  const reserved =
    leftover === Number.POSITIVE_INFINITY
      ? 0
      : minRequiredSlotsCost(rest, state, new Set());
  const spendable = leftover - reserved;
  const eligible: EligibleEntry[] = [];

  for (const item of itemsInSlot(slot, state)) {
    if (!state.available.has(item.id) || isPlayerChoiceItem(item, slot)) continue;
    if (excludedItems.has(item.id)) continue;
    const offer = state.prices.get(item.id);
    if (!offer || offer.priceRub > leftover) continue;
    if (leftover !== Number.POSITIVE_INFINITY) {
      const nested = minRequiredSlotsCost(autoSlotsOf(item, state), state, new Set());
      if (offer.priceRub + nested > spendable) continue;
    }
    const potential = computeItemPotential(item, state);
    eligible.push({
      item,
      offer,
      potential,
      cheap: suppressorRank(
        rankWith(state, {
          recoilSum: ctx.recoilSum + potential.minRecoil,
          ergoSum: ctx.ergoSum + potential.maxErgo,
          heat: ctx.heat * potential.heat,
          cool: ctx.cool * potential.cool,
          weight: ctx.weight + potential.weight,
        }),
        item.isSuppressor || potential.hasSuppressor,
        state.constraints.requireSuppressor,
      ),
    });
  }

  return preferOpticReadyReceivers(
    slot,
    eligible,
    state.catalog,
    (entry) => entry.item,
  );
}

function buildLookaheadPool(
  eligible: EligibleEntry[],
  cap: number,
  state: SearchState,
): EligibleEntry[] {
  eligible.sort((left, right) => right.cheap - left.cheap);
  const poolSize = Math.max(cap * RANK_POOL_FACTOR, cap);
  const seenIds = new Set<string>();
  const pool: EligibleEntry[] = [];

  for (const entry of eligible) {
    if (pool.length >= poolSize) break;
    seenIds.add(entry.item.id);
    pool.push(entry);
  }

  if (state.constraints.requireSuppressor) {
    // Preserve direct suppressors and adapter items that can host one.
    for (const entry of eligible) {
      if (seenIds.has(entry.item.id)) continue;
      if (!entry.item.isSuppressor && !entry.potential.hasSuppressor) continue;
      seenIds.add(entry.item.id);
      pool.push(entry);
    }
  }

  if (state.constraints.budget != null) {
    const cheapest = [...eligible].sort(
      (left, right) => left.offer.priceRub - right.offer.priceRub,
    );
    for (const entry of cheapest.slice(0, cap)) {
      if (seenIds.has(entry.item.id)) continue;
      seenIds.add(entry.item.id);
      pool.push(entry);
    }
  }

  return pool;
}

function capRankedCandidates(
  ranked: Candidate[],
  cap: number,
  state: SearchState,
): Candidate[] {
  const suppressorCapable = ranked.filter((candidate) => candidate.hasSuppressor);
  const selected =
    state.constraints.requireSuppressor && suppressorCapable.length > 0
      ? suppressorCapable
      : ranked;

  const cheapKeep = state.constraints.budget != null ? Math.min(3, cap) : 0;
  if (cheapKeep === 0) return selected.slice(0, cap);

  const topCount = Math.max(1, cap - cheapKeep);
  const top = selected.slice(0, topCount);
  const keptIds = new Set(
    top.map((candidate) => candidate.item?.id).filter((id): id is string => Boolean(id)),
  );
  const limited: Candidate[] = [...top];
  const byPrice = selected
    .filter((candidate) => candidate.item !== null)
    .sort((left, right) => left.priceRub - right.priceRub);

  for (const candidate of byPrice) {
    if (limited.length >= cap) break;
    const id = candidate.item?.id;
    if (!id || keptIds.has(id)) continue;
    keptIds.add(id);
    limited.push(candidate);
  }
  return limited;
}

function shouldAllowEmptySlot(
  slot: ItemSlot,
  best: Candidate | undefined,
  emptyRank: number,
  limitedLength: number,
  state: SearchState,
): boolean {
  const skipEmpty =
    Boolean(isIronSightSlot(slot) && best?.item && best.rank > emptyRank) ||
    (state.constraints.requireSuppressor && Boolean(best?.hasSuppressor));
  if (skipEmpty) return false;
  return !slot.required || (limitedLength === 0 && !slotHasPricedItems(slot, state));
}

export function selectSlotCandidates(
  slot: ItemSlot,
  state: SearchState,
  leftover: number,
  excludedItems: Set<string>,
  rest: ItemSlot[],
  ctx: RankContext,
): Candidate[] {
  const started = state.profile ? performance.now() : 0;
  const siblings = lookaheadSlots(rest, state);
  const emptyRank = rankWith(state, ctx);
  const cap = candidateCap(slot, state);

  const eligible = collectEligible(slot, state, leftover, excludedItems, rest, ctx);
  const pool = buildLookaheadPool(eligible, cap, state);

  const ranked = pool.map((entry) => {
    if (isBarrelSlot(slot)) state.barrelCandidates.add(entry.item.shortName);
    return rankCandidateWithLookahead(
      entry.item,
      state,
      excludedItems,
      siblings,
      ctx,
      entry.offer,
    );
  });
  ranked.sort((left, right) => right.rank - left.rank);

  const limited = capRankedCandidates(ranked, cap, state);
  if (shouldAllowEmptySlot(slot, limited[0], emptyRank, limited.length, state)) {
    limited.push({
      item: null,
      priceRub: 0,
      vendor: "",
      rank: emptyRank,
      hasSuppressor: false,
    });
  }

  if (state.profile) {
    const elapsed = performance.now() - started;
    state.profile.slotCandidatesCalls += 1;
    state.profile.slotCandidatesMs += elapsed;
    const stats = slotProfile(state, slot.nameId);
    if (stats) {
      stats.calls += 1;
      stats.ms += elapsed;
      stats.itemsRanked += eligible.length;
      stats.cap = cap;
    }
  }

  return limited;
}
