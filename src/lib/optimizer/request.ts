import { parseLocale, type Locale } from "../i18n/locale";
import { defaultTraderLevels } from "../tarkov/defaults";
import {
  GUN_TRADERS,
  type Objective,
  type OptimizeConstraints,
} from "../tarkov/types";
import { OptimizerError, type SnapshotPart } from "./types";

export const MAX_SNAPSHOT_PARTS = 100;

export type ParsedOptimizeRequest = {
  weaponId: string;
  lang: Locale;
  constraints: OptimizeConstraints;
  snapshot: SnapshotPart[] | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function parseObjective(raw: unknown): Objective {
  return raw === "recoil" || raw === "ergonomics" || raw === "balanced"
    ? raw
    : "balanced";
}

function parseSnapshot(raw: unknown): SnapshotPart[] | null {
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) {
    throw new OptimizerError("invalid_snapshot", 400, "parts must be an array");
  }
  if (raw.length === 0) return null;
  if (raw.length > MAX_SNAPSHOT_PARTS) {
    throw new OptimizerError(
      "invalid_snapshot",
      400,
      `Too many parts (max ${MAX_SNAPSHOT_PARTS})`,
    );
  }
  const parts: SnapshotPart[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      throw new OptimizerError("invalid_snapshot", 400, "Invalid part entry");
    }
    const { slotId, itemId } = entry;
    if (typeof slotId !== "string" || typeof itemId !== "string" || !slotId || !itemId) {
      throw new OptimizerError(
        "invalid_snapshot",
        400,
        "Part entry requires non-empty slotId and itemId",
      );
    }
    parts.push({ slotId, itemId });
  }
  return parts;
}

export function parseOptimizeRequest(raw: unknown): ParsedOptimizeRequest {
  if (!isRecord(raw)) {
    throw new OptimizerError("invalid_request", 400, "Body must be a JSON object");
  }

  const weaponId = typeof raw.weaponId === "string" ? raw.weaponId.trim() : "";
  if (!weaponId) {
    throw new OptimizerError("weapon_required", 400, "weaponId is required");
  }

  const traders = defaultTraderLevels();
  if (isRecord(raw.traders)) {
    for (const name of GUN_TRADERS) {
      const value = raw.traders[name];
      if (typeof value === "number" && Number.isFinite(value)) {
        traders[name] = Math.min(4, Math.max(1, Math.round(value)));
      }
    }
  }

  const budget =
    typeof raw.budget === "number" && Number.isFinite(raw.budget) && raw.budget > 0
      ? Math.round(raw.budget)
      : null;

  const constraints: OptimizeConstraints = {
    traders,
    flea: raw.flea !== false,
    budget,
    includeQuestLocked: Boolean(raw.includeQuestLocked),
    includeLoot: raw.includeLoot !== false,
    objective: parseObjective(raw.objective),
    requireSuppressor: Boolean(raw.requireSuppressor),
    magazineClass: raw.magazineClass === "drum" ? "drum" : "std",
  };

  return {
    weaponId,
    lang: parseLocale(raw.lang),
    constraints,
    snapshot: parseSnapshot(raw.parts),
  };
}
