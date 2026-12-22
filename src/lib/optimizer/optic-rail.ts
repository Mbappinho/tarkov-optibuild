import { isReceiverSlot, isScopeSlot, resolveSlotItems } from "../tarkov/slots";
import type {
  Catalog,
  CatalogItem,
  ItemSlot,
  OptimizeConstraints,
} from "../tarkov/types";
import { cheapestOffer } from "./availability";
import type { SnapshotPart } from "./types";

/** Below this count, the receiver has a restricted carry-handle rail (M16A1E1 / A2). */
export const MIN_PROPER_OPTIC_OPTIONS = 15;

const opticCountByCatalog = new WeakMap<Catalog, WeakMap<CatalogItem, number>>();

export { isReceiverSlot };

export function opticOptionCount(item: CatalogItem, catalog: Catalog): number {
  let byItem = opticCountByCatalog.get(catalog);
  if (!byItem) {
    byItem = new WeakMap();
    opticCountByCatalog.set(catalog, byItem);
  }
  const cached = byItem.get(item);
  if (cached != null) return cached;

  let total = 0;
  for (const slot of item.slots) {
    if (!isScopeSlot(slot)) continue;
    total += resolveSlotItems(slot, catalog).length;
  }
  byItem.set(item, total);
  return total;
}

export function isOpticReadyReceiver(
  item: CatalogItem,
  catalog: Catalog,
): boolean {
  return opticOptionCount(item, catalog) >= MIN_PROPER_OPTIC_OPTIONS;
}

/** Drop carry-handle uppers whenever at least one picatinny receiver is available. */
export function preferOpticReadyReceivers<T>(
  slot: ItemSlot,
  entries: T[],
  catalog: Catalog,
  itemOf: (entry: T) => CatalogItem = (entry) => entry as CatalogItem,
): T[] {
  if (!isReceiverSlot(slot) || entries.length === 0) return entries;
  const ready = entries.filter((entry) =>
    isOpticReadyReceiver(itemOf(entry), catalog),
  );
  return ready.length > 0 ? ready : entries;
}

/** Reject frozen links using a carry-handle upper if a picatinny alternative is unlocked. */
export function snapshotUsesBlockedReceiver(
  catalog: Catalog,
  weaponId: string,
  placed: SnapshotPart[],
  constraints: OptimizeConstraints,
): boolean {
  const weapon = catalog.items.get(weaponId);
  if (!weapon) return false;
  for (const entry of placed) {
    const slot = weapon.slots.find((candidate) => candidate.id === entry.slotId);
    if (!slot || !isReceiverSlot(slot)) continue;
    const item = catalog.items.get(entry.itemId);
    if (!item || isOpticReadyReceiver(item, catalog)) continue;
    const hasReadyAlternative = resolveSlotItems(slot, catalog).some(
      (candidate) =>
        isOpticReadyReceiver(candidate, catalog) &&
        cheapestOffer(candidate, constraints) !== null,
    );
    if (hasReadyAlternative) return true;
  }
  return false;
}
