import { GUN_TRADERS, type OptimizeConstraints } from "../tarkov/types";
import type { OptimizeResult } from "./types";

const MAX_CACHE_ENTRIES = 256;

let catalogStamp = "";
const memory = new Map<string, OptimizeResult>();

export function cachedOptimize(
  catalogFetchedAt: string,
  weaponId: string,
  constraints: OptimizeConstraints,
  compute: () => OptimizeResult,
  locale = "en",
): OptimizeResult {
  if (catalogStamp !== catalogFetchedAt) {
    memory.clear();
    catalogStamp = catalogFetchedAt;
  }

  const key = cacheKey(weaponId, constraints, locale);
  const hit = memory.get(key);
  if (hit) {
    // Refresh insertion order for LRU eviction.
    memory.delete(key);
    memory.set(key, hit);
    return hit;
  }

  const result = compute();
  if (memory.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memory.keys().next().value;
    if (oldestKey !== undefined) memory.delete(oldestKey);
  }
  memory.set(key, result);
  return result;
}

export function clearOptimizeCache(): void {
  memory.clear();
  catalogStamp = "";
}

function cacheKey(
  weaponId: string,
  constraints: OptimizeConstraints,
  locale: string,
): string {
  const traders = GUN_TRADERS.map((name) => constraints.traders[name] ?? 4).join("");
  return JSON.stringify([
    7,
    locale,
    weaponId,
    constraints.objective,
    constraints.flea,
    constraints.budget,
    constraints.includeQuestLocked,
    constraints.includeLoot,
    constraints.requireSuppressor,
    constraints.magazineClass,
    traders,
  ]);
}
