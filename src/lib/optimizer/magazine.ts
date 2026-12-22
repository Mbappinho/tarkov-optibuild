import {
  DRUM_MAG_TARGET,
  DRUM_MIN,
  STD_MAG_TARGET,
  collectMagazineSlots,
  isDrumMagazineCapacity,
  isStdMagazineCapacity,
} from "../tarkov/magazine-rules";
import { resolveSlotItems } from "../tarkov/slots";
import type {
  Catalog,
  CatalogItem,
  ItemSlot,
  OptimizeConstraints,
} from "../tarkov/types";
import { cheapestOffer } from "./availability";

export {
  DRUM_MAG_TARGET,
  STD_MAG_TARGET,
  isDrumMagazineCapacity,
  isStdMagazineCapacity,
};

export type MagazinePick = {
  item: CatalogItem;
  slot: ItemSlot;
  priceRub: number;
  vendor: string;
};

export function pickMagazine(
  catalog: Catalog,
  weapon: CatalogItem,
  constraints: OptimizeConstraints,
  chosen: readonly CatalogItem[],
  maxBudget?: number | null,
): MagazinePick | null {
  const allCandidates = magazineCandidates(catalog, weapon, constraints, chosen);
  const candidates =
    maxBudget != null
      ? (() => {
          const affordable = allCandidates.filter(
            (candidate) => candidate.priceRub <= maxBudget,
          );
          return affordable.length > 0 ? affordable : allCandidates;
        })()
      : allCandidates;

  const isFallbackStd = (capacity: number) => capacity > 0 && capacity < DRUM_MIN;

  if (constraints.magazineClass === "drum") {
    return (
      pickBestInClass(candidates, DRUM_MAG_TARGET, isDrumMagazineCapacity) ??
      pickBestInClass(candidates, STD_MAG_TARGET, isStdMagazineCapacity) ??
      pickBestInClass(candidates, STD_MAG_TARGET, isFallbackStd)
    );
  }

  return (
    pickBestInClass(candidates, STD_MAG_TARGET, isStdMagazineCapacity) ??
    pickBestInClass(candidates, STD_MAG_TARGET, isFallbackStd)
  );
}

function magazineCandidates(
  catalog: Catalog,
  weapon: CatalogItem,
  constraints: OptimizeConstraints,
  chosen: readonly CatalogItem[],
): MagazinePick[] {
  const chosenIds = new Set<string>();
  const blockedItems = new Set<string>();
  const blockedSlots = new Set<string>();

  for (const item of chosen) {
    chosenIds.add(item.id);
    blockedItems.add(item.id);
    for (const id of item.conflictingItemIds) blockedItems.add(id);
    for (const slotId of item.conflictingSlotIds) blockedSlots.add(slotId);
  }

  const seen = new Set<string>();
  const picks: MagazinePick[] = [];

  for (const slot of collectMagazineSlots(catalog, weapon, chosen)) {
    if (blockedSlots.has(slot.id)) continue;
    for (const item of resolveSlotItems(slot, catalog)) {
      if (item.magazineCapacity <= 0 || seen.has(item.id)) continue;
      if (blockedItems.has(item.id)) continue;
      if (item.conflictingItemIds.some((id) => chosenIds.has(id))) continue;
      const offer = cheapestOffer(item, constraints);
      if (!offer) continue;
      seen.add(item.id);
      picks.push({
        item,
        slot,
        priceRub: offer.priceRub,
        vendor: offer.label,
      });
    }
  }
  return picks;
}

function pickBestInClass(
  candidates: MagazinePick[],
  target: number,
  allowed: (capacity: number) => boolean,
): MagazinePick | null {
  const pool = candidates.filter((candidate) =>
    allowed(candidate.item.magazineCapacity),
  );
  if (pool.length === 0) return null;
  pool.sort((left, right) => compareMagazineHandling(left, right, target));
  return pool[0];
}

/** Negative load/check modifiers mean faster actions in json.tarkov.dev. */
function compareMagazineHandling(
  left: MagazinePick,
  right: MagazinePick,
  target: number,
): number {
  const ergo = right.item.ergonomicsModifier - left.item.ergonomicsModifier;
  if (ergo !== 0) return ergo;
  const load =
    (left.item.magazineLoadModifier ?? 0) - (right.item.magazineLoadModifier ?? 0);
  if (load !== 0) return load;
  const check =
    (left.item.magazineCheckModifier ?? 0) -
    (right.item.magazineCheckModifier ?? 0);
  if (check !== 0) return check;
  const leftDist = Math.abs(left.item.magazineCapacity - target);
  const rightDist = Math.abs(right.item.magazineCapacity - target);
  if (leftDist !== rightDist) return leftDist - rightDist;
  return left.priceRub - right.priceRub;
}
