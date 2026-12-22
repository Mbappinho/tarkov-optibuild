import { parseLocale, type Locale } from "../i18n/locale";
import { JSON_PATHS, fetchTarkovJson } from "./json-client";
import { weaponMagazineFlags } from "./magazine-rules";
import {
  TRADER_NAME_SET,
  type Catalog,
  type CatalogItem,
  type ItemOffer,
  type ItemSlot,
  type TraderName,
} from "./types";

export type LocaleMap = Record<string, string>;

export type RawTrader = {
  id: string;
  name?: string;
  normalizedName?: string;
};

export type RawBuyFromTrader = {
  trader?: string;
  priceRUB?: number | null;
  minTraderLevel?: number | null;
  taskUnlock?: string | { id: string } | null;
};

export type RawSlot = {
  id: string;
  name?: string;
  nameId?: string;
  required?: boolean | null;
  filters?: {
    allowedItems?: unknown;
    excludedItems?: unknown;
    allowedCategories?: unknown;
    excludedCategories?: unknown;
  } | null;
};

export type RawProperties = {
  propertiesType?: string | null;
  recoilVertical?: number | null;
  recoilHorizontal?: number | null;
  ergonomics?: number | null;
  recoilModifier?: number | null;
  recoil?: number | null;
  heatFactor?: number | null;
  coolingFactor?: number | null;
  capacity?: number | null;
  loadModifier?: number | null;
  ammoCheckModifier?: number | null;
  slots?: RawSlot[] | null;
} | null;

export type RawItem = {
  id: string;
  name?: string | null;
  shortName?: string | null;
  iconLink?: string | null;
  types?: string[];
  weight?: number | null;
  recoilModifier?: number | null;
  ergonomicsModifier?: number | null;
  avg24hPrice?: number | null;
  categories?: unknown;
  conflictingItems?: unknown;
  conflictingSlotIds?: string[] | null;
  buyFromTrader?: RawBuyFromTrader[] | null;
  properties?: RawProperties;
};

type ItemsPayload = {
  data?: {
    items?: Record<string, RawItem>;
  };
};

type TradersPayload = {
  data?: Record<string, RawTrader>;
};

type LocalePayload = {
  data?: LocaleMap;
};

const PLAYER_CHOICE_PROPERTY_TYPES = new Set([
  "ItemPropertiesMagazine",
  "ItemPropertiesScope",
  "ItemPropertiesNightVision",
]);

const CATALOG_TTL_MS = 60 * 60 * 1000;

export type RawBundle = {
  fetchedAt: string;
  items: RawItem[];
  tradersById: Map<string, TraderName | string>;
  localeFr: LocaleMap;
  localeEn: LocaleMap;
};

type CatalogCacheState = {
  rawCache: { expiresAt: number; bundle: RawBundle } | null;
  rawInflight: Promise<RawBundle> | null;
  catalogs: Map<Locale, Catalog>;
  catalogInflight: Map<Locale, Promise<Catalog>>;
};

const globalCacheHost = globalThis as typeof globalThis & {
  __tarkovOptibuildCatalogCache?: CatalogCacheState;
};

function cacheState(): CatalogCacheState {
  if (!globalCacheHost.__tarkovOptibuildCatalogCache) {
    globalCacheHost.__tarkovOptibuildCatalogCache = {
      rawCache: null,
      rawInflight: null,
      catalogs: new Map(),
      catalogInflight: new Map(),
    };
  }
  return globalCacheHost.__tarkovOptibuildCatalogCache;
}

function asIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry) {
      ids.push(entry);
    } else if (entry && typeof entry === "object" && "id" in entry) {
      const id = (entry as { id?: unknown }).id;
      if (typeof id === "string" && id) ids.push(id);
    }
  }
  return ids;
}

function localize(
  locales: LocaleMap[],
  key: string | null | undefined,
  fallback: string,
): string {
  if (!key) return fallback;
  for (const locale of locales) {
    const value = locale[key];
    if (value) return value;
  }
  return fallback;
}

function isQuestLocked(taskUnlock: RawBuyFromTrader["taskUnlock"]): boolean {
  if (!taskUnlock) return false;
  if (typeof taskUnlock === "string") return taskUnlock.length > 0;
  return Boolean(taskUnlock.id);
}

function thermoMultiplier(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value) || value <= 0) return 1;
  return value;
}

export function recoilPercent(raw: Pick<RawItem, "recoilModifier" | "properties">): number {
  if (raw.recoilModifier != null) {
    const topLevel = Number(raw.recoilModifier);
    return Number.isFinite(topLevel) ? topLevel : 0;
  }
  const nested = raw.properties?.recoilModifier ?? raw.properties?.recoil;
  if (nested == null) return 0;
  const value = Number(nested);
  if (!Number.isFinite(value)) return 0;
  // Properties sometimes store fractions (e.g. -0.12 for -12%). Keep integers like -1 as -1%.
  return Math.abs(value) < 1 && value !== 0 ? value * 100 : value;
}

function isRelevantRawItem(raw: RawItem): boolean {
  if (!raw?.id) return false;
  const types = raw.types ?? [];
  if (types.includes("preset")) return false;
  return types.includes("gun") || types.includes("mods");
}

function mapSlot(raw: RawSlot, locales: LocaleMap[]): ItemSlot {
  const nameKey = raw.name ?? raw.nameId ?? raw.id;
  return {
    id: raw.id,
    name: localize(locales, nameKey, raw.nameId ?? raw.name ?? raw.id),
    nameId: raw.nameId ?? raw.id,
    required: Boolean(raw.required),
    allowedItemIds: asIdList(raw.filters?.allowedItems),
    excludedItemIds: asIdList(raw.filters?.excludedItems),
    allowedCategoryIds: asIdList(raw.filters?.allowedCategories),
    excludedCategoryIds: asIdList(raw.filters?.excludedCategories),
  };
}

function mapOffers(
  raw: RawItem,
  tradersById: Map<string, TraderName | string>,
): ItemOffer[] {
  const offers: ItemOffer[] = [];

  for (const entry of raw.buyFromTrader ?? []) {
    if (
      entry.priceRUB == null ||
      !Number.isFinite(entry.priceRUB) ||
      entry.priceRUB < 0 ||
      !entry.trader
    ) {
      continue;
    }
    const mapped = tradersById.get(entry.trader);
    const trader =
      mapped && TRADER_NAME_SET.has(mapped as TraderName)
        ? (mapped as TraderName)
        : null;
    const vendor = trader ?? (typeof mapped === "string" ? mapped : "Trader");
    offers.push({
      priceRub: entry.priceRUB,
      vendor,
      trader,
      minTraderLevel: entry.minTraderLevel ?? null,
      questLocked: isQuestLocked(entry.taskUnlock),
      isFlea: false,
    });
  }

  if (raw.avg24hPrice != null && Number.isFinite(raw.avg24hPrice) && raw.avg24hPrice > 0) {
    offers.push({
      priceRub: raw.avg24hPrice,
      vendor: "Flea",
      trader: null,
      minTraderLevel: null,
      questLocked: false,
      isFlea: true,
    });
  }

  return offers;
}

export function mapRawItem(
  raw: RawItem,
  locales: LocaleMap[],
  tradersById: Map<string, TraderName | string>,
): CatalogItem | null {
  if (!isRelevantRawItem(raw)) return null;
  const types = raw.types ?? [];
  const isWeapon = types.includes("gun");
  const isMagazine = raw.properties?.propertiesType === "ItemPropertiesMagazine";

  const name = localize(locales, raw.name ?? `${raw.id} Name`, raw.id);
  const shortName = localize(
    locales,
    raw.shortName ?? `${raw.id} ShortName`,
    name,
  );
  const avg24hPrice =
    raw.avg24hPrice != null && Number.isFinite(raw.avg24hPrice) && raw.avg24hPrice > 0
      ? raw.avg24hPrice
      : null;

  return {
    id: raw.id,
    name,
    shortName,
    iconLink: raw.iconLink ?? null,
    isWeapon,
    recoilModifier: isWeapon ? 0 : recoilPercent(raw),
    ergonomicsModifier: isWeapon
      ? 0
      : Number(raw.properties?.ergonomics ?? raw.ergonomicsModifier ?? 0),
    baseRecoilVertical: isWeapon ? Number(raw.properties?.recoilVertical ?? 0) : 0,
    baseRecoilHorizontal: isWeapon ? Number(raw.properties?.recoilHorizontal ?? 0) : 0,
    baseErgonomics: isWeapon ? Number(raw.properties?.ergonomics ?? 0) : 0,
    heatFactor: isWeapon ? 1 : thermoMultiplier(raw.properties?.heatFactor),
    coolingFactor: isWeapon ? 1 : thermoMultiplier(raw.properties?.coolingFactor),
    weight: Number(raw.weight ?? 0),
    categoryIds: asIdList(raw.categories),
    conflictingItemIds: asIdList(raw.conflictingItems),
    conflictingSlotIds: raw.conflictingSlotIds ?? [],
    slots: (raw.properties?.slots ?? []).map((slot) => mapSlot(slot, locales)),
    offers: mapOffers(raw, tradersById),
    avg24hPrice,
    excludeFromAutoBuild: PLAYER_CHOICE_PROPERTY_TYPES.has(
      raw.properties?.propertiesType ?? "",
    ),
    isSuppressor: types.includes("suppressor"),
    magazineCapacity: isMagazine ? Number(raw.properties?.capacity ?? 0) : 0,
    magazineLoadModifier: isMagazine ? Number(raw.properties?.loadModifier ?? 0) : 0,
    magazineCheckModifier: isMagazine
      ? Number(raw.properties?.ammoCheckModifier ?? 0)
      : 0,
  };
}

export function indexCatalog(
  items: CatalogItem[],
  locale: Locale,
  fetchedAt = new Date().toISOString(),
): Catalog {
  const map = new Map<string, CatalogItem>();
  for (const item of items) map.set(item.id, item);

  const itemsByCategory = new Map<string, string[]>();
  for (const item of map.values()) {
    for (const categoryId of item.categoryIds) {
      const list = itemsByCategory.get(categoryId) ?? [];
      list.push(item.id);
      itemsByCategory.set(categoryId, list);
    }
  }

  // Symmetrize conflicts in O(E) using sets before writing arrays back.
  const symmetricConflicts = new Map<string, Set<string>>();
  for (const item of map.values()) {
    let set = symmetricConflicts.get(item.id);
    if (!set) {
      set = new Set();
      symmetricConflicts.set(item.id, set);
    }
    for (const otherId of item.conflictingItemIds) {
      set.add(otherId);
      if (!map.has(otherId)) continue;
      let otherSet = symmetricConflicts.get(otherId);
      if (!otherSet) {
        otherSet = new Set();
        symmetricConflicts.set(otherId, otherSet);
      }
      otherSet.add(item.id);
    }
  }
  for (const item of map.values()) {
    item.conflictingItemIds = [...(symmetricConflicts.get(item.id) ?? [])];
  }

  const catalog: Catalog = {
    fetchedAt,
    items: map,
    itemsByCategory,
    weapons: [],
  };

  catalog.weapons = [...map.values()]
    .filter((item) => item.isWeapon)
    .map((item) => {
      const flags = weaponMagazineFlags(catalog, item);
      return {
        id: item.id,
        name: item.name,
        shortName: item.shortName,
        iconLink: item.iconLink,
        hasStdMagazine: flags.hasStdMagazine,
        hasDrumMagazine: flags.hasDrumMagazine,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, locale));

  return catalog;
}

function traderIndex(payload: TradersPayload): Map<string, TraderName | string> {
  const map = new Map<string, TraderName | string>();
  for (const trader of Object.values(payload.data ?? {})) {
    if (!trader?.id || !trader.normalizedName) continue;
    map.set(trader.id, trader.normalizedName.toLowerCase());
  }
  return map;
}

export function buildCatalogFromBundle(bundle: RawBundle, locale: Locale): Catalog {
  const locales =
    locale === "en"
      ? [bundle.localeEn, bundle.localeFr]
      : [bundle.localeFr, bundle.localeEn];
  const mapped: CatalogItem[] = [];

  for (const raw of bundle.items) {
    const item = mapRawItem(raw, locales, bundle.tradersById);
    if (item) mapped.push(item);
  }

  return indexCatalog(mapped, locale, bundle.fetchedAt);
}

async function loadRawBundle(): Promise<RawBundle> {
  const state = cacheState();
  if (state.rawCache && state.rawCache.expiresAt > Date.now()) {
    return state.rawCache.bundle;
  }
  if (state.rawInflight) return state.rawInflight;

  state.rawInflight = Promise.all([
    fetchTarkovJson<ItemsPayload>(JSON_PATHS.items),
    fetchTarkovJson<TradersPayload>(JSON_PATHS.traders),
    fetchTarkovJson<LocalePayload>(JSON_PATHS.localeFr),
    fetchTarkovJson<LocalePayload>(JSON_PATHS.localeEn),
  ])
    .then(([itemsPayload, tradersPayload, localeFr, localeEn]) => {
      // Retain only gun/mod entries in RAM instead of the entire ~17MB dump.
      const items = Object.values(itemsPayload.data?.items ?? {}).filter(
        isRelevantRawItem,
      );
      const bundle: RawBundle = {
        fetchedAt: new Date().toISOString(),
        items,
        tradersById: traderIndex(tradersPayload),
        localeFr: localeFr.data ?? {},
        localeEn: localeEn.data ?? {},
      };
      state.rawCache = { bundle, expiresAt: Date.now() + CATALOG_TTL_MS };
      state.catalogs.clear();
      return bundle;
    })
    .finally(() => {
      state.rawInflight = null;
    });

  return state.rawInflight;
}

export async function getCatalog(locale: Locale | string = "en"): Promise<Catalog> {
  const state = cacheState();
  const lang = parseLocale(locale);
  const cached = state.catalogs.get(lang);
  if (cached && state.rawCache && state.rawCache.expiresAt > Date.now()) {
    return cached;
  }

  const pending = state.catalogInflight.get(lang);
  if (pending) return pending;

  const work = loadRawBundle()
    .then((bundle) => {
      const existing = state.catalogs.get(lang);
      if (existing && state.rawCache && state.rawCache.expiresAt > Date.now()) {
        return existing;
      }
      const catalog = buildCatalogFromBundle(bundle, lang);
      state.catalogs.set(lang, catalog);
      return catalog;
    })
    .finally(() => {
      state.catalogInflight.delete(lang);
    });

  state.catalogInflight.set(lang, work);
  return work;
}

export async function findWeaponForEmbed(
  weaponId: string | null,
  lang: string,
): Promise<{ name: string; shortName: string; iconLink: string | null } | null> {
  if (!weaponId) return null;
  try {
    const catalog = await getCatalog(parseLocale(lang));
    const summary = catalog.weapons.find((weapon) => weapon.id === weaponId);
    if (summary) {
      return {
        name: summary.name,
        shortName: summary.shortName,
        iconLink: summary.iconLink,
      };
    }
    const item = catalog.items.get(weaponId);
    if (!item || !item.isWeapon) return null;
    return {
      name: item.name,
      shortName: item.shortName,
      iconLink: item.iconLink,
    };
  } catch {
    return null;
  }
}

export function catalogStats(catalog: Catalog) {
  return {
    fetchedAt: catalog.fetchedAt,
    weapons: catalog.weapons.length,
    items: catalog.items.size,
  };
}
