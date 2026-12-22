import type {
  Catalog,
  CatalogItem,
  ItemSlot,
  OptimizeConstraints,
} from "../tarkov/types";
import { cheapestOffer } from "./availability";
import { assembleBuildResult } from "./scoring";
import {
  OptimizerError,
  VENDOR_UNAVAILABLE,
  type BuildPart,
  type OptimizeResult,
  type SnapshotPart,
} from "./types";

export type { SnapshotPart };

function indexSlots(hosts: CatalogItem[]): Map<string, ItemSlot> {
  const byId = new Map<string, ItemSlot>();
  for (const host of hosts) {
    for (const slot of host.slots) {
      if (!byId.has(slot.id)) byId.set(slot.id, slot);
    }
  }
  return byId;
}

export function hydrateBuild(
  catalog: Catalog,
  weaponId: string,
  placed: SnapshotPart[],
  constraints: OptimizeConstraints,
): OptimizeResult {
  const weapon = catalog.items.get(weaponId);
  if (!weapon || !weapon.isWeapon) {
    throw new OptimizerError("weapon_not_found", 404, "Weapon not found in catalog");
  }
  if (placed.length === 0) {
    throw new OptimizerError("no_parts", 400, "No parts provided");
  }

  // Validate all placed items first and index host slots so part order doesn't matter.
  const seenSlots = new Set<string>();
  const resolvedItems: CatalogItem[] = [];
  for (const entry of placed) {
    if (seenSlots.has(entry.slotId)) {
      throw new OptimizerError(
        "invalid_snapshot",
        400,
        `Duplicate slotId: ${entry.slotId}`,
      );
    }
    const item = catalog.items.get(entry.itemId);
    if (!item) {
      throw new OptimizerError(
        "part_not_found",
        400,
        `Part not found: ${entry.itemId}`,
      );
    }
    if (item.isWeapon) {
      throw new OptimizerError(
        "invalid_snapshot",
        400,
        `Weapon item cannot be mounted in a slot: ${entry.itemId}`,
      );
    }
    seenSlots.add(entry.slotId);
    resolvedItems.push(item);
  }

  const slotIndex = indexSlots([weapon, ...resolvedItems]);
  const parts: BuildPart[] = [];
  let recoilSum = 0;
  let ergoSum = 0;
  let heat = 1;
  let cool = 1;
  let weightKg = weapon.weight;
  let costRub = 0;
  let hasSuppressor = false;

  for (let i = 0; i < placed.length; i++) {
    const entry = placed[i];
    const item = resolvedItems[i];
    const slot = slotIndex.get(entry.slotId);
    if (!slot) {
      throw new OptimizerError(
        "invalid_snapshot",
        400,
        `Unknown slotId for build: ${entry.slotId}`,
      );
    }
    const offer = cheapestOffer(item, constraints);
    const priceRub = offer?.priceRub ?? 0;
    const vendor = offer?.label ?? VENDOR_UNAVAILABLE;

    parts.push({
      slotId: entry.slotId,
      slotName: slot.name,
      slotNameId: slot.nameId,
      itemId: item.id,
      name: item.name,
      shortName: item.shortName,
      iconLink: item.iconLink,
      recoilModifier: item.recoilModifier,
      ergonomicsModifier: item.ergonomicsModifier,
      heatFactor: item.heatFactor,
      coolingFactor: item.coolingFactor,
      weight: item.weight,
      priceRub,
      vendor,
    });
    recoilSum += item.recoilModifier;
    ergoSum += item.ergonomicsModifier;
    heat *= item.heatFactor;
    cool *= item.coolingFactor;
    weightKg += item.weight;
    costRub += priceRub;
    if (item.isSuppressor) hasSuppressor = true;
  }

  return assembleBuildResult({
    catalog,
    weapon,
    objective: constraints.objective,
    parts,
    recoilModifierSum: recoilSum,
    ergonomicsModifierSum: ergoSum,
    heat,
    cool,
    weightKg,
    hasSuppressor,
    costRub,
    truncated: false,
    snapshot: true,
    nodesVisited: 0,
    elapsedMs: 0,
  });
}
