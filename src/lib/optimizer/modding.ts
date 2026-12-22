import type { Locale } from "../i18n/locale";
import type { Catalog, CatalogItem, ItemSlot } from "../tarkov/types";
import type { BuildPart, FlatModdingSlot, ModdingSlot } from "./types";

export type { FlatModdingSlot, ModdingSlot };

const MAX_MODDING_DEPTH = 16;

const SLOT_LABELS_FR: Record<string, string> = {
  mod_barrel: "CANON",
  mod_bipod: "BIPIED",
  mod_catch: "CATCH",
  mod_chamber: "CHAMBRE",
  mod_charge: "LEVIER",
  mod_equipment: "ÉQUIP.",
  mod_flashlight: "LAMPE",
  mod_foregrip: "AVANT",
  mod_gas_block: "GAS",
  mod_hammer: "CHIEN",
  mod_handguard: "GARDE-M",
  mod_launcher: "LANCEUR",
  mod_mag_shaft: "PUITS",
  mod_magazine: "MAG",
  mod_mount: "RAIL",
  mod_muzzle: "MUSE",
  mod_nvg: "NVG",
  mod_pistol_grip: "POIGNÉE",
  mod_receiver: "UPPER",
  mod_reciever: "UPPER",
  mod_scope: "OPTIQUE",
  mod_sight: "MIRE",
  mod_sight_front: "MIRE AV",
  mod_sight_rear: "MIRE AR",
  mod_silencer: "SIL.",
  mod_stock: "CROSSE",
  mod_tactical: "TAC",
  mod_trigger: "DÉTENTE",
};

const SLOT_LABELS_EN: Record<string, string> = {
  mod_barrel: "BARREL",
  mod_bipod: "BIPOD",
  mod_catch: "CATCH",
  mod_chamber: "CHAMBER",
  mod_charge: "CHARGE",
  mod_equipment: "EQUIP.",
  mod_flashlight: "LIGHT",
  mod_foregrip: "FG",
  mod_gas_block: "GAS",
  mod_hammer: "HAMMER",
  mod_handguard: "HG",
  mod_launcher: "GL",
  mod_mag_shaft: "WELL",
  mod_magazine: "MAG",
  mod_mount: "RAIL",
  mod_muzzle: "MUZZLE",
  mod_nvg: "NVG",
  mod_pistol_grip: "GRIP",
  mod_receiver: "UPPER",
  mod_reciever: "UPPER",
  mod_scope: "OPTIC",
  mod_sight: "SIGHT",
  mod_sight_front: "FSIGHT",
  mod_sight_rear: "RSIGHT",
  mod_silencer: "SUP.",
  mod_stock: "STOCK",
  mod_tactical: "TAC",
  mod_trigger: "TRIG",
};

function canonicalSlotId(nameId: string): string {
  return nameId.toLowerCase().replace(/_\d+$/, "");
}

export function slotBoardLabel(
  nameId: string,
  fallback: string,
  locale: Locale = "en",
): string {
  const labels = locale === "en" ? SLOT_LABELS_EN : SLOT_LABELS_FR;
  const id = canonicalSlotId(nameId);
  if (labels[id]) return labels[id];
  for (const [key, label] of Object.entries(labels)) {
    if (id.startsWith(`${key}_`)) return label;
  }
  const trimmed = fallback.trim();
  if (trimmed && trimmed.length <= 12) return trimmed.toUpperCase();
  const last = id.replace(/^mod_/, "").replace(/_/g, " ");
  return last ? last.toUpperCase() : "SLOT";
}

function walkSlots(
  slots: ItemSlot[],
  queuesBySlotId: Map<string, BuildPart[]>,
  catalog: Catalog,
  ancestors: Set<string>,
  depth: number,
): ModdingSlot[] {
  if (depth >= MAX_MODDING_DEPTH) return [];
  return slots.map((slot) => {
    const queue = queuesBySlotId.get(slot.id);
    const part = queue && queue.length > 0 ? queue.shift()! : null;
    const childItem = part ? catalog.items.get(part.itemId) : undefined;
    let children: ModdingSlot[] = [];
    if (childItem && !ancestors.has(childItem.id)) {
      ancestors.add(childItem.id);
      children = walkSlots(
        childItem.slots,
        queuesBySlotId,
        catalog,
        ancestors,
        depth + 1,
      );
      ancestors.delete(childItem.id);
    }
    return {
      slotId: slot.id,
      slotName: slot.name,
      slotNameId: slot.nameId,
      required: slot.required,
      part,
      children,
    };
  });
}

export function buildModdingTree(
  weapon: CatalogItem,
  parts: BuildPart[],
  catalog: Catalog,
): ModdingSlot[] {
  // Group as queues so identical sibling slot IDs each consume their own part.
  const queuesBySlotId = new Map<string, BuildPart[]>();
  for (const part of parts) {
    const queue = queuesBySlotId.get(part.slotId);
    if (queue) queue.push(part);
    else queuesBySlotId.set(part.slotId, [part]);
  }
  const ancestors = new Set<string>([weapon.id]);
  return walkSlots(weapon.slots, queuesBySlotId, catalog, ancestors, 0);
}

export function flattenModdingSlots(tree: ModdingSlot[]): FlatModdingSlot[] {
  const flat: FlatModdingSlot[] = [];
  const visit = (nodes: ModdingSlot[], prefix: string) => {
    nodes.forEach((node, index) => {
      const path = `${prefix}/${index}:${node.slotId}`;
      flat.push({ ...node, path });
      visit(node.children, path);
    });
  };
  visit(tree, "root");
  return flat;
}
