import {
  VENDOR_LOOT,
  VENDOR_UNAVAILABLE,
  type BuildPart,
} from "./types";

export type ShoppingLine = {
  slotId: string;
  itemId: string;
  shortName: string;
  slotName: string;
  priceRub: number;
};

export type ShoppingGroup = {
  vendor: string;
  lines: ShoppingLine[];
  totalRub: number;
};

function vendorPriority(vendor: string): number {
  if (vendor === VENDOR_UNAVAILABLE) return 2;
  if (vendor === VENDOR_LOOT) return 1;
  return 0;
}

export function shoppingList(parts: BuildPart[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingGroup>();
  for (const part of parts) {
    const vendor = part.vendor || "—";
    const group = groups.get(vendor) ?? { vendor, lines: [], totalRub: 0 };
    group.lines.push({
      slotId: part.slotId,
      itemId: part.itemId,
      shortName: part.shortName,
      slotName: part.slotName,
      priceRub: part.priceRub,
    });
    group.totalRub += part.priceRub;
    groups.set(vendor, group);
  }

  const list = [...groups.values()];
  list.sort((left, right) => {
    const priorityDiff =
      vendorPriority(left.vendor) - vendorPriority(right.vendor);
    if (priorityDiff !== 0) return priorityDiff;
    if (right.totalRub !== left.totalRub) return right.totalRub - left.totalRub;
    return left.vendor.localeCompare(right.vendor);
  });
  for (const group of list) {
    group.lines.sort(
      (left, right) =>
        right.priceRub - left.priceRub ||
        left.shortName.localeCompare(right.shortName),
    );
  }
  return list;
}

export function shoppingListText(
  weaponName: string,
  parts: BuildPart[],
  totalRub: number,
  labels: {
    heading: string;
    total: string;
    locale: string;
    unavailable: string;
  },
): string {
  const lines = [labels.heading.replace("{name}", weaponName)];
  for (const group of shoppingList(parts)) {
    lines.push(
      group.vendor === VENDOR_UNAVAILABLE ? labels.unavailable : group.vendor,
    );
    for (const line of group.lines) {
      lines.push(
        `  ${line.shortName} (${line.slotName}) — ${Math.round(line.priceRub).toLocaleString(labels.locale)} ₽`,
      );
    }
  }
  lines.push(
    labels.total.replace(
      "{cost}",
      `${Math.round(totalRub).toLocaleString(labels.locale)} ₽`,
    ),
  );
  return lines.join("\n");
}
