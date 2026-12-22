import { isMagazineSlot, resolveSlotItems } from "./slots";
import type { Catalog, CatalogItem, ItemSlot } from "./types";

export const STD_MAG_TARGET = 30;
export const DRUM_MAG_TARGET = 60;
export const STD_MIN = 30;
export const STD_MAX = 40;
export const DRUM_MIN = 50;
export const DRUM_MAX = 70;

export function isStdMagazineCapacity(capacity: number): boolean {
  return capacity >= STD_MIN && capacity <= STD_MAX;
}

export function isDrumMagazineCapacity(capacity: number): boolean {
  return capacity >= DRUM_MIN && capacity <= DRUM_MAX;
}

export function collectMagazineSlots(
  catalog: Catalog,
  weapon: CatalogItem,
  chosen: readonly CatalogItem[],
): ItemSlot[] {
  const slots: ItemSlot[] = [];
  for (const host of [weapon, ...chosen]) {
    for (const slot of host.slots) {
      if (isMagazineSlot(slot)) slots.push(slot);
    }
  }
  if (slots.length > 0) return slots;

  // Some weapons mount their magazine well inside a receiver/lower attachment.
  for (const slot of weapon.slots) {
    for (const item of resolveSlotItems(slot, catalog)) {
      for (const nested of item.slots) {
        if (isMagazineSlot(nested)) slots.push(nested);
      }
    }
  }
  return slots;
}

export function weaponMagazineFlags(
  catalog: Catalog,
  weapon: CatalogItem,
): { hasStdMagazine: boolean; hasDrumMagazine: boolean } {
  const seen = new Set<string>();
  let hasStdMagazine = false;
  let hasDrumMagazine = false;

  for (const slot of collectMagazineSlots(catalog, weapon, [])) {
    for (const item of resolveSlotItems(slot, catalog)) {
      if (item.magazineCapacity <= 0 || seen.has(item.id)) continue;
      seen.add(item.id);
      if (isStdMagazineCapacity(item.magazineCapacity)) hasStdMagazine = true;
      if (isDrumMagazineCapacity(item.magazineCapacity)) hasDrumMagazine = true;
      if (hasStdMagazine && hasDrumMagazine) {
        return { hasStdMagazine, hasDrumMagazine };
      }
    }
  }

  return { hasStdMagazine, hasDrumMagazine };
}
