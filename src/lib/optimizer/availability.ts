import { TRADER_LABELS } from "../tarkov/defaults";
import type {
  Catalog,
  CatalogItem,
  ItemOffer,
  OptimizeConstraints,
} from "../tarkov/types";
import { VENDOR_FLEA, VENDOR_LOOT, type PricedOffer } from "./types";

export type { PricedOffer };

export function cheapestOffer(
  item: CatalogItem,
  constraints: OptimizeConstraints,
): PricedOffer | null {
  let best: PricedOffer | null = null;

  for (const offer of item.offers) {
    if (!isOfferUnlocked(offer, constraints)) continue;
    if (!best || offer.priceRub < best.priceRub) {
      best = {
        priceRub: offer.priceRub,
        label: offerLabel(offer),
      };
    }
  }

  if (!best && constraints.flea && item.avg24hPrice && item.avg24hPrice > 0) {
    best = { priceRub: item.avg24hPrice, label: VENDOR_FLEA };
  }

  // Loot / unpriced parts act like the in-game "all parts" preset view when enabled.
  if (!best && constraints.includeLoot) {
    return { priceRub: 0, label: VENDOR_LOOT };
  }

  return best;
}

export function buildAvailabilityIndex(
  catalog: Catalog,
  constraints: OptimizeConstraints,
): { available: Set<string>; prices: Map<string, PricedOffer> } {
  const prices = new Map<string, PricedOffer>();
  const available = new Set<string>();
  for (const item of catalog.items.values()) {
    if (item.isWeapon) continue;
    const offer = cheapestOffer(item, constraints);
    if (!offer) continue;
    prices.set(item.id, offer);
    available.add(item.id);
  }
  return { available, prices };
}

function isOfferUnlocked(
  offer: ItemOffer,
  constraints: OptimizeConstraints,
): boolean {
  if (offer.questLocked && !constraints.includeQuestLocked) return false;
  if (offer.isFlea) return constraints.flea;
  if (!offer.trader) return false;
  const level = constraints.traders[offer.trader] ?? 0;
  const required = offer.minTraderLevel ?? 1;
  return level >= required;
}

function offerLabel(offer: ItemOffer): string {
  if (offer.isFlea) return VENDOR_FLEA;
  if (offer.trader && offer.minTraderLevel) {
    return `${TRADER_LABELS[offer.trader]} LL${offer.minTraderLevel}`;
  }
  return offer.vendor;
}
