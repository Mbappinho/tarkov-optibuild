import type { CatalogItem, Objective } from "../tarkov/types";

export const VENDOR_FLEA = "Flea";
export const VENDOR_LOOT = "Loot";
/** Wire value kept stable for compatibility with existing UI/tests. */
export const VENDOR_UNAVAILABLE = "Indispo";

export type OptimizerErrorCode =
  | "weapon_required"
  | "weapon_not_found"
  | "no_parts"
  | "part_not_found"
  | "invalid_snapshot"
  | "invalid_request"
  | "optimize_failed";

export class OptimizerError extends Error {
  readonly code: OptimizerErrorCode;
  readonly status: number;

  constructor(code: OptimizerErrorCode, status: number, message?: string) {
    super(message ?? code);
    this.name = "OptimizerError";
    this.code = code;
    this.status = status;
  }
}

export type PricedOffer = {
  priceRub: number;
  label: string;
};

export type BuildPart = {
  slotId: string;
  slotName: string;
  slotNameId: string;
  itemId: string;
  name: string;
  shortName: string;
  iconLink: string | null;
  recoilModifier: number;
  ergonomicsModifier: number;
  heatFactor: number;
  coolingFactor: number;
  weight: number;
  priceRub: number;
  vendor: string;
};

export type ModdingSlot = {
  slotId: string;
  slotName: string;
  slotNameId: string;
  required: boolean;
  part: BuildPart | null;
  children: ModdingSlot[];
};

export type FlatModdingSlot = ModdingSlot & {
  path: string;
};

export type SnapshotPart = {
  slotId: string;
  itemId: string;
};

export type SlotProfile = {
  calls: number;
  ms: number;
  itemsRanked: number;
  cap: number;
  branching: number;
};

export type OptimizeProfile = {
  searchCalls: number;
  slotCandidatesCalls: number;
  slotCandidatesMs: number;
  conflictAwareCalls: number;
  conflictAwareMs: number;
  resolveSlotItemsCalls: number;
  resolveSlotItemsMs: number;
  slotExplosionCalls: number;
  slotExplosionMs: number;
  slots: Record<string, SlotProfile>;
  barrelCandidates: string[];
  barrelsVisited: string[];
};

export type OptimizeResult = {
  weaponId: string;
  weaponName: string;
  weaponShortName: string;
  iconLink: string | null;
  objective: Objective;
  parts: BuildPart[];
  modding: ModdingSlot[];
  recoilModifierSum: number;
  ergonomicsModifierSum: number;
  recoilVertical: number;
  recoilHorizontal: number;
  ergonomics: number;
  heatPercent: number;
  coolingPercent: number;
  weightKg: number;
  hasSuppressor: boolean;
  costRub: number;
  truncated: boolean;
  snapshot?: boolean;
  nodesVisited: number;
  elapsedMs: number;
  profile?: OptimizeProfile;
};

export type OptimizeOptions = {
  timeBudgetMs?: number;
  maxNodes?: number;
  profile?: boolean;
};

export type Potential = {
  minRecoil: number;
  maxErgo: number;
  weight: number;
  heat: number;
  cool: number;
  hasSuppressor: boolean;
};

export type ChosenPart = {
  slotId: string;
  slotName: string;
  slotNameId: string;
  item: CatalogItem;
  priceRub: number;
  vendor: string;
};

export type RankContext = {
  recoilSum: number;
  ergoSum: number;
  heat: number;
  cool: number;
  weight: number;
};

export type Candidate = {
  item: CatalogItem | null;
  priceRub: number;
  vendor: string;
  rank: number;
  hasSuppressor: boolean;
};
