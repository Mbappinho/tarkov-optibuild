import type { Locale } from "../i18n/locale";
import { MAX_SNAPSHOT_PARTS } from "../optimizer/request";
import type { SnapshotPart } from "../optimizer/types";
import { defaultTraderLevels } from "../tarkov/defaults";
import {
  GUN_TRADERS,
  type MagazineClass,
  type Objective,
  type TraderLevels,
} from "../tarkov/types";

export type ShareState = {
  weaponId: string;
  objective: Objective;
  requireSuppressor: boolean;
  magazineClass: MagazineClass;
  flea: boolean;
  includeQuestLocked: boolean;
  includeLoot: boolean;
  budget: string;
  traders: TraderLevels;
  parts: SnapshotPart[];
};

export function sanitizeBudgetDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function serializeShareQuery(
  state: ShareState,
  locale: Locale = "en",
): string {
  const params = new URLSearchParams();
  if (state.weaponId) params.set("w", state.weaponId);
  if (state.objective !== "balanced") params.set("obj", state.objective);
  if (state.requireSuppressor) params.set("sil", "1");
  if (state.magazineClass === "drum") params.set("mag", "60");
  if (!state.flea) params.set("flea", "0");
  if (state.includeQuestLocked) params.set("quest", "1");
  if (!state.includeLoot) params.set("loot", "0");

  const budget = sanitizeBudgetDigits(state.budget);
  if (budget) params.set("budget", budget);

  const digits = GUN_TRADERS.map((name) => String(state.traders[name])).join("");
  if (digits !== "4".repeat(GUN_TRADERS.length)) params.set("t", digits);

  if (state.parts.length > 0) {
    params.set(
      "p",
      state.parts
        .slice(0, MAX_SNAPSHOT_PARTS)
        .map((part) => `${part.slotId}~${part.itemId}`)
        .join(","),
    );
  }
  if (locale === "fr") params.set("lang", "fr");
  return params.toString();
}

export function parseShareQuery(params: URLSearchParams): Partial<ShareState> {
  const parsed: Partial<ShareState> = {};
  const weaponId = params.get("w")?.trim();
  if (weaponId) parsed.weaponId = weaponId;

  const objective = params.get("obj");
  if (
    objective === "recoil" ||
    objective === "ergonomics" ||
    objective === "balanced"
  ) {
    parsed.objective = objective;
  }

  if (params.get("sil") === "1") parsed.requireSuppressor = true;
  if (params.get("mag") === "60") parsed.magazineClass = "drum";
  if (params.get("mag") === "30") parsed.magazineClass = "std";
  if (params.get("flea") === "0") parsed.flea = false;
  if (params.get("quest") === "1") parsed.includeQuestLocked = true;
  if (params.get("loot") === "0") parsed.includeLoot = false;

  const rawBudget = params.get("budget");
  if (rawBudget) {
    const budget = sanitizeBudgetDigits(rawBudget);
    if (budget) parsed.budget = budget;
  }

  const traderDigits = params.get("t");
  if (
    traderDigits &&
    traderDigits.length === GUN_TRADERS.length &&
    /^[1-4]+$/.test(traderDigits)
  ) {
    const traders = defaultTraderLevels();
    GUN_TRADERS.forEach((name, index) => {
      traders[name] = Number(traderDigits[index]);
    });
    parsed.traders = traders;
  }

  const packed = params.get("p");
  if (packed) {
    const parts: SnapshotPart[] = [];
    for (const token of packed.split(",")) {
      if (parts.length >= MAX_SNAPSHOT_PARTS) break;
      const sep = token.indexOf("~");
      if (sep <= 0 || sep === token.length - 1) continue;
      parts.push({
        slotId: token.slice(0, sep),
        itemId: token.slice(sep + 1),
      });
    }
    if (parts.length > 0) parsed.parts = parts;
  }

  return parsed;
}

export function snapshotFromResult(
  parts: { slotId: string; itemId: string }[],
): SnapshotPart[] {
  return parts.map((part) => ({ slotId: part.slotId, itemId: part.itemId }));
}
