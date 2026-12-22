import type { Catalog, CatalogItem, ItemSlot } from "../src/lib/tarkov/types";

export function slot(
  id: string,
  name: string,
  allowed: string[],
  required = false,
): ItemSlot {
  return {
    id,
    name,
    nameId: id,
    required,
    allowedItemIds: allowed,
    excludedItemIds: [],
    allowedCategoryIds: [],
    excludedCategoryIds: [],
  };
}

export function item(
  partial: Partial<CatalogItem> & Pick<CatalogItem, "id" | "name">,
): CatalogItem {
  return {
    shortName: partial.shortName ?? partial.name,
    iconLink: null,
    isWeapon: false,
    recoilModifier: 0,
    ergonomicsModifier: 0,
    heatFactor: 1,
    coolingFactor: 1,
    weight: 0.1,
    baseRecoilVertical: 0,
    baseRecoilHorizontal: 0,
    baseErgonomics: 0,
    categoryIds: [],
    conflictingItemIds: [],
    conflictingSlotIds: [],
    slots: [],
    offers: [
      {
        priceRub: 1000,
        vendor: "Mechanic",
        trader: "mechanic",
        minTraderLevel: 1,
        questLocked: false,
        isFlea: false,
      },
    ],
    avg24hPrice: 1000,
    excludeFromAutoBuild: false,
    isSuppressor: false,
    magazineCapacity: 0,
    magazineLoadModifier: 0,
    magazineCheckModifier: 0,
    ...partial,
  };
}

export function priced(
  partial: Parameters<typeof item>[0],
  priceRub: number,
  trader: "mechanic" | "prapor" | "skier" = "mechanic",
): CatalogItem {
  return item({
    ...partial,
    avg24hPrice: priceRub,
    offers: [
      {
        priceRub,
        vendor: trader.charAt(0).toUpperCase() + trader.slice(1),
        trader,
        minTraderLevel: 1,
        questLocked: false,
        isFlea: false,
      },
    ],
  });
}

export function catalogOf(items: CatalogItem[]): Catalog {
  return {
    fetchedAt: new Date().toISOString(),
    items: new Map(items.map((entry) => [entry.id, entry])),
    itemsByCategory: new Map(),
    weapons: items
      .filter((entry) => entry.isWeapon)
      .map((entry) => ({
        id: entry.id,
        name: entry.name,
        shortName: entry.shortName,
        iconLink: entry.iconLink,
        hasStdMagazine: false,
        hasDrumMagazine: false,
      })),
  };
}
