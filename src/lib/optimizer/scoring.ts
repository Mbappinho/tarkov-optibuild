import type {
  Catalog,
  CatalogItem,
  Objective,
} from "../tarkov/types";
import { buildModdingTree } from "./modding";
import type {
  BuildPart,
  ChosenPart,
  OptimizeProfile,
  OptimizeResult,
} from "./types";

export const ERGO_CAP = 100;
export const RAW_WEIGHT_SHARE = 0.35;
export const HANDLING_TO_RECOIL = 5;
export const SUPPRESSOR_RANK = 1_000_000_000_000;

export function finalRecoil(weapon: CatalogItem, recoilSum: number): number {
  return Math.max(1, weapon.baseRecoilVertical * (1 + recoilSum / 100));
}

export function finalHorizontalRecoil(
  weapon: CatalogItem,
  recoilSum: number,
): number {
  return Math.max(1, weapon.baseRecoilHorizontal * (1 + recoilSum / 100));
}

export function finalErgo(weapon: CatalogItem, ergoSum: number): number {
  return weapon.baseErgonomics + ergoSum;
}

export function effectiveErgo(weapon: CatalogItem, ergoSum: number): number {
  return Math.min(ERGO_CAP, finalErgo(weapon, ergoSum));
}

export function handlingMass(weightKg: number, ergo: number): number {
  const clamped = Math.min(ERGO_CAP, Math.max(0, ergo));
  return weightKg * (1 - clamped / ERGO_CAP + RAW_WEIGHT_SHARE);
}

export function factorToPercent(factor: number): number {
  return Math.round((factor - 1) * 1000) / 10;
}

export function thermoTiebreak(heat: number, cool: number): number {
  return -heat * 10 + cool;
}

export function balancedScore(
  weapon: CatalogItem,
  recoilSum: number,
  ergoSum: number,
  weightKg: number,
  heat: number,
  cool: number,
): number {
  return (
    -finalRecoil(weapon, recoilSum) -
    HANDLING_TO_RECOIL * handlingMass(weightKg, effectiveErgo(weapon, ergoSum)) +
    thermoTiebreak(heat, cool) * 0.01
  );
}

export function suppressorRank(
  rank: number,
  hasSuppressor: boolean,
  requireSuppressor: boolean,
): number {
  return requireSuppressor && hasSuppressor ? rank + SUPPRESSOR_RANK : rank;
}

export function objectiveRank(
  recoilSum: number,
  ergoSum: number,
  heat: number,
  cool: number,
  objective: Objective,
  weapon: CatalogItem,
  weightKg: number,
): number {
  const recoil = finalRecoil(weapon, recoilSum);
  const ergo = effectiveErgo(weapon, ergoSum);
  const thermo = thermoTiebreak(heat, cool);
  if (objective === "ergonomics") {
    return ergo * 1_000_000 - recoil * 1_000 + thermo;
  }
  if (objective === "recoil") {
    return -recoil * 1_000_000 + ergo * 1_000 + thermo;
  }
  return balancedScore(weapon, recoilSum, ergoSum, weightKg, heat, cool);
}

export type BuildMetrics = {
  recoilSum: number;
  ergoSum: number;
  heat: number;
  cool: number;
  cost: number;
  weightKg: number;
};

export function isBetterBuild(
  weapon: CatalogItem,
  objective: Objective,
  candidate: BuildMetrics,
  current: BuildMetrics,
): boolean {
  const candidateErgo = effectiveErgo(weapon, candidate.ergoSum);
  const currentErgo = effectiveErgo(weapon, current.ergoSum);

  if (objective === "recoil") {
    if (candidate.recoilSum !== current.recoilSum) {
      return candidate.recoilSum < current.recoilSum;
    }
    if (candidateErgo !== currentErgo) return candidateErgo > currentErgo;
    if (Math.abs(candidate.heat - current.heat) > 1e-6) {
      return candidate.heat < current.heat;
    }
    if (Math.abs(candidate.cool - current.cool) > 1e-6) {
      return candidate.cool > current.cool;
    }
    return candidate.cost < current.cost;
  }

  if (objective === "ergonomics") {
    if (candidateErgo !== currentErgo) return candidateErgo > currentErgo;
    if (candidate.recoilSum !== current.recoilSum) {
      return candidate.recoilSum < current.recoilSum;
    }
    if (Math.abs(candidate.heat - current.heat) > 1e-6) {
      return candidate.heat < current.heat;
    }
    if (Math.abs(candidate.cool - current.cool) > 1e-6) {
      return candidate.cool > current.cool;
    }
    return candidate.cost < current.cost;
  }

  const candidateScore = balancedScore(
    weapon,
    candidate.recoilSum,
    candidate.ergoSum,
    candidate.weightKg,
    candidate.heat,
    candidate.cool,
  );
  const currentScore = balancedScore(
    weapon,
    current.recoilSum,
    current.ergoSum,
    current.weightKg,
    current.heat,
    current.cool,
  );
  if (Math.abs(candidateScore - currentScore) > 0.01) {
    return candidateScore > currentScore;
  }
  if (Math.abs(candidate.heat - current.heat) > 1e-6) {
    return candidate.heat < current.heat;
  }
  if (Math.abs(candidate.cool - current.cool) > 1e-6) {
    return candidate.cool > current.cool;
  }
  if (Math.abs(candidate.weightKg - current.weightKg) > 1e-6) {
    return candidate.weightKg < current.weightKg;
  }
  return candidate.cost < current.cost;
}

export function toBuildPart(entry: ChosenPart): BuildPart {
  return {
    slotId: entry.slotId,
    slotName: entry.slotName,
    slotNameId: entry.slotNameId,
    itemId: entry.item.id,
    name: entry.item.name,
    shortName: entry.item.shortName,
    iconLink: entry.item.iconLink,
    recoilModifier: entry.item.recoilModifier,
    ergonomicsModifier: entry.item.ergonomicsModifier,
    heatFactor: entry.item.heatFactor,
    coolingFactor: entry.item.coolingFactor,
    weight: entry.item.weight,
    priceRub: entry.priceRub,
    vendor: entry.vendor,
  };
}

export function assembleBuildResult(input: {
  catalog: Catalog;
  weapon: CatalogItem;
  objective: Objective;
  parts: BuildPart[];
  recoilModifierSum: number;
  ergonomicsModifierSum: number;
  heat: number;
  cool: number;
  weightKg: number;
  hasSuppressor: boolean;
  costRub: number;
  truncated: boolean;
  snapshot?: boolean;
  nodesVisited: number;
  elapsedMs: number;
  profile?: OptimizeProfile;
}): OptimizeResult {
  const { weapon } = input;
  return {
    weaponId: weapon.id,
    weaponName: weapon.name,
    weaponShortName: weapon.shortName,
    iconLink: weapon.iconLink,
    objective: input.objective,
    parts: input.parts,
    modding: buildModdingTree(weapon, input.parts, input.catalog),
    recoilModifierSum: input.recoilModifierSum,
    ergonomicsModifierSum: input.ergonomicsModifierSum,
    recoilVertical:
      Math.round(finalRecoil(weapon, input.recoilModifierSum) * 10) / 10,
    recoilHorizontal:
      Math.round(finalHorizontalRecoil(weapon, input.recoilModifierSum) * 10) / 10,
    ergonomics:
      Math.round(effectiveErgo(weapon, input.ergonomicsModifierSum) * 10) / 10,
    heatPercent: factorToPercent(input.heat),
    coolingPercent: factorToPercent(input.cool),
    weightKg: Math.round(input.weightKg * 1000) / 1000,
    hasSuppressor: input.hasSuppressor,
    costRub: input.costRub,
    truncated: input.truncated,
    ...(input.snapshot ? { snapshot: true } : {}),
    nodesVisited: input.nodesVisited,
    elapsedMs: input.elapsedMs,
    ...(input.profile ? { profile: input.profile } : {}),
  };
}
