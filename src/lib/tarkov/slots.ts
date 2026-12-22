import type { Catalog, CatalogItem, ItemSlot } from "./types";

const IGNORED_SLOT_PREFIXES = [
  "mod_magazine",
  "mod_scope",
  "mod_nvg",
  "mod_launcher",
] as const;

export function resolveSlotItems(
  slot: ItemSlot,
  catalog: Catalog,
): CatalogItem[] {
  const allowed = new Set<string>();

  for (const id of slot.allowedItemIds) allowed.add(id);
  for (const categoryId of slot.allowedCategoryIds) {
    for (const id of catalog.itemsByCategory.get(categoryId) ?? []) {
      allowed.add(id);
    }
  }
  for (const id of slot.excludedItemIds) allowed.delete(id);
  for (const categoryId of slot.excludedCategoryIds) {
    for (const id of catalog.itemsByCategory.get(categoryId) ?? []) {
      allowed.delete(id);
    }
  }

  const items: CatalogItem[] = [];
  for (const id of allowed) {
    const item = catalog.items.get(id);
    if (!item || item.isWeapon) continue;
    items.push(item);
  }
  return items;
}

export function isPlayerChoiceSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return IGNORED_SLOT_PREFIXES.some(
    (prefix) => id === prefix || id.startsWith(`${prefix}_`),
  );
}

export function isMagazineSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return id === "mod_magazine" || id.startsWith("mod_magazine_");
}

export function isIronSightSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return (
    id.includes("sight_front") ||
    id.includes("sight_rear") ||
    id === "mod_sight"
  );
}

export function isReceiverSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return id.includes("reciever") || id.includes("receiver");
}

export function isScopeSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return id === "mod_scope" || id.startsWith("mod_scope_");
}

export function isBarrelSlot(slot: ItemSlot): boolean {
  return slot.nameId.toLowerCase().includes("barrel");
}

export function isShallowSlot(slot: ItemSlot): boolean {
  const id = slot.nameId.toLowerCase();
  return (
    id.startsWith("mod_tactical") ||
    id.startsWith("mod_mount") ||
    id.startsWith("mod_flashlight")
  );
}

export function isPlayerChoiceItem(item: CatalogItem, slot?: ItemSlot): boolean {
  if (!item.excludeFromAutoBuild) return false;
  if (slot && isIronSightSlot(slot)) return false;
  return true;
}

export function autoBuildSlots(slots: ItemSlot[]): ItemSlot[] {
  return slots.filter((slot) => !isPlayerChoiceSlot(slot));
}
