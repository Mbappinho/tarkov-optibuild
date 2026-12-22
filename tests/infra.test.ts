import assert from "node:assert/strict";
import test from "node:test";
import { consumeRateLimit, resetRateLimits } from "../src/lib/http/rate-limit";
import { messages } from "../src/lib/i18n/messages";
import { cachedOptimize, clearOptimizeCache } from "../src/lib/optimizer/cache";
import { optimizeWeapon } from "../src/lib/optimizer/optimize";
import {
  MAX_SNAPSHOT_PARTS,
  parseOptimizeRequest,
} from "../src/lib/optimizer/request";
import { OptimizerError } from "../src/lib/optimizer/types";
import { buildEmbed } from "../src/lib/share/embed";
import { parseShareQuery, serializeShareQuery } from "../src/lib/share/query";
import {
  buildCatalogFromBundle,
  indexCatalog,
  mapRawItem,
  recoilPercent,
} from "../src/lib/tarkov/catalog";
import { defaultConstraints } from "../src/lib/tarkov/defaults";
import { catalogOf, item, slot } from "./fixtures";

test("rate limiter enforces sliding window and bounds bucket growth", () => {
  resetRateLimits();
  assert.equal(consumeRateLimit("ip-1", 2, 10_000, 1000).ok, true);
  assert.equal(consumeRateLimit("ip-1", 2, 10_000, 2000).ok, true);
  const blocked = consumeRateLimit("ip-1", 2, 10_000, 3000);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.ok(blocked.retryAfterSec >= 8);

  // After oldest timestamp ages out, a new request passes immediately.
  assert.equal(consumeRateLimit("ip-1", 2, 10_000, 11_001).ok, true);

  // High unique-key cardinality must not throw or grow without bound.
  for (let i = 0; i < 4500; i++) {
    assert.equal(consumeRateLimit(`flood-${i}`, 5, 10_000, 20_000).ok, true);
  }
});

test("optimize cache respects LRU bound, trader key order, and shared fetchedAt", () => {
  clearOptimizeCache();
  const gun = item({
    id: "c-gun",
    name: "Cache gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    slots: [slot("muzzle", "Muzzle", ["c-muzzle"], true)],
  });
  const catalog = catalogOf([gun, item({ id: "c-muzzle", name: "Muzzle", recoilModifier: -5 })]);
  let calls = 0;
  const compute = () => {
    calls += 1;
    return optimizeWeapon(catalog, "c-gun", defaultConstraints());
  };

  const c1 = defaultConstraints();
  const c2 = {
    ...defaultConstraints(),
    traders: {
      jaeger: 4,
      ragman: 4,
      mechanic: 4,
      peacekeeper: 4,
      skier: 4,
      therapist: 4,
      prapor: 4,
    },
  };

  cachedOptimize("2026-01-01T00:00:00.000Z", "c-gun", c1, compute, "en");
  cachedOptimize("2026-01-01T00:00:00.000Z", "c-gun", c2, compute, "en");
  assert.equal(calls, 1, "reordered trader keys must hit cache");

  // Same fetchedAt with another locale must keep the first locale cached.
  cachedOptimize("2026-01-01T00:00:00.000Z", "c-gun", c1, compute, "fr");
  cachedOptimize("2026-01-01T00:00:00.000Z", "c-gun", c1, compute, "en");
  assert.equal(calls, 2, "EN entry should not be wiped by FR build sharing fetchedAt");

  // Exceeding MAX_CACHE_ENTRIES (256) evicts oldest entry.
  for (let i = 0; i < 260; i++) {
    cachedOptimize(
      "2026-01-01T00:00:00.000Z",
      `w-${i}`,
      c1,
      compute,
      "en",
    );
  }
  const before = calls;
  cachedOptimize("2026-01-01T00:00:00.000Z", "c-gun", c1, compute, "en");
  assert.equal(calls, before + 1, "oldest entry should have been evicted");
});

test("catalog mapping fixes recoilPercent, filters presets/negative prices, and shares fetchedAt", () => {
  assert.equal(recoilPercent({ recoilModifier: -12 }), -12);
  assert.equal(recoilPercent({ properties: { recoilModifier: -0.12 } }), -12);
  assert.equal(recoilPercent({ properties: { recoilModifier: -1 } }), -1);
  assert.equal(recoilPercent({ properties: { recoil: 0 } }), 0);

  const traders = new Map<string, string>([["t1", "mechanic"]]);
  const preset = mapRawItem({ id: "preset-1", types: ["gun", "preset"] }, [{}], traders);
  assert.equal(preset, null);

  const badPrice = mapRawItem(
    {
      id: "mod-bad",
      name: "Mod Bad",
      types: ["mods"],
      avg24hPrice: -50,
      buyFromTrader: [
        { trader: "t1", priceRUB: -100, minTraderLevel: 1 },
        { trader: "t1", priceRUB: 1500, minTraderLevel: 2 },
      ],
    },
    [{ "Mod Bad": "Clean Mod" }],
    traders,
  );
  assert.ok(badPrice);
  assert.equal(badPrice.offers.length, 1);
  assert.equal(badPrice.offers[0].priceRub, 1500);
  assert.equal(badPrice.avg24hPrice, null);

  // Conflict symmetrization works in one pass.
  const a = item({ id: "a", name: "A", conflictingItemIds: ["b"] });
  const b = item({ id: "b", name: "B", conflictingItemIds: [] });
  const indexed = indexCatalog([a, b], "en", "2026-01-01T00:00:00.000Z");
  assert.ok(indexed.items.get("b")?.conflictingItemIds.includes("a"));

  const bundle = {
    fetchedAt: "2026-05-01T12:00:00.000Z",
    items: [
      { id: "w1", name: "w1 Name", shortName: "w1 Short", types: ["gun"], properties: { recoilVertical: 90 } },
    ],
    tradersById: traders,
    localeFr: { "w1 Name": "Fusil FR", "w1 Short": "FR1" },
    localeEn: { "w1 Name": "Rifle EN", "w1 Short": "EN1" },
  };
  const catEn = buildCatalogFromBundle(bundle, "en");
  const catFr = buildCatalogFromBundle(bundle, "fr");
  assert.equal(catEn.fetchedAt, catFr.fetchedAt);
  assert.equal(catEn.weapons[0].name, "Rifle EN");
  assert.equal(catFr.weapons[0].name, "Fusil FR");
});

test("parseOptimizeRequest validates body, weaponId, traders, budget, and snapshot limits", () => {
  assert.throws(
    () => parseOptimizeRequest(null),
    (err: unknown) => err instanceof OptimizerError && err.code === "invalid_request" && err.status === 400,
  );
  assert.throws(
    () => parseOptimizeRequest({ weaponId: 123 }),
    (err: unknown) => err instanceof OptimizerError && err.code === "weapon_required" && err.status === 400,
  );
  assert.throws(
    () =>
      parseOptimizeRequest({
        weaponId: "m4",
        parts: Array.from({ length: MAX_SNAPSHOT_PARTS + 1 }, (_, i) => ({
          slotId: `s${i}`,
          itemId: `i${i}`,
        })),
      }),
    (err: unknown) => err instanceof OptimizerError && err.code === "invalid_snapshot" && err.status === 400,
  );

  const parsed = parseOptimizeRequest({
    weaponId: " m4 ",
    objective: "recoil",
    budget: 150000.6,
    traders: { prapor: 9, mechanic: 0, skier: 2.7 },
    magazineClass: "drum",
    lang: "fr",
  });
  assert.equal(parsed.weaponId, "m4");
  assert.equal(parsed.lang, "fr");
  assert.equal(parsed.constraints.budget, 150001);
  assert.equal(parsed.constraints.traders.prapor, 4);
  assert.equal(parsed.constraints.traders.mechanic, 1);
  assert.equal(parsed.constraints.traders.skier, 3);
  assert.equal(parsed.constraints.magazineClass, "drum");
});

test("share query roundtrip sanitizes budget and embed generation handles FR/EN", () => {
  const share = serializeShareQuery({
    weaponId: "abc",
    objective: "recoil",
    requireSuppressor: true,
    magazineClass: "drum",
    flea: true,
    includeQuestLocked: false,
    includeLoot: false,
    budget: "120 000 ₽",
    traders: defaultConstraints().traders,
    parts: [{ slotId: "muzzle", itemId: "muzzle-recoil" }],
  });
  const parsed = parseShareQuery(new URLSearchParams(share));
  assert.equal(parsed.weaponId, "abc");
  assert.equal(parsed.objective, "recoil");
  assert.equal(parsed.requireSuppressor, true);
  assert.equal(parsed.magazineClass, "drum");
  assert.equal(parsed.includeLoot, false);
  assert.equal(parsed.budget, "120000");
  assert.equal(parsed.parts?.[0]?.itemId, "muzzle-recoil");

  const shareFr = serializeShareQuery(
    {
      weaponId: "abc",
      objective: "recoil",
      requireSuppressor: false,
      magazineClass: "std",
      flea: true,
      includeQuestLocked: false,
      includeLoot: true,
      budget: "",
      traders: defaultConstraints().traders,
      parts: [],
    },
    "fr",
  );
  assert.ok(shareFr.includes("lang=fr"));

  const embedEn = buildEmbed(new URLSearchParams("obj=recoil&sil=1"), {
    name: "Colt M4A1",
    shortName: "M4A1",
    iconLink: null,
  });
  assert.ok(embedEn.title.includes("M4A1"));
  assert.equal(embedEn.locale, "en");
  assert.ok(embedEn.tags.some((tag) => tag.toLowerCase().includes("recoil")));

  const embedFr = buildEmbed(new URLSearchParams("lang=fr&frozen=1"), null);
  assert.equal(embedFr.locale, "fr");
  assert.equal(embedFr.title, "Tarkov Optibuild");
});

test("i18n dictionaries maintain key, non-empty value, and placeholder parity", () => {
  const frKeys = Object.keys(messages.fr).sort();
  const enKeys = Object.keys(messages.en).sort();
  assert.deepEqual(frKeys, enKeys);

  const placeholders = (text: string) =>
    [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

  for (const key of frKeys as (keyof typeof messages.fr)[]) {
    assert.ok(messages.fr[key].trim().length > 0, `empty fr message: ${key}`);
    assert.ok(messages.en[key].trim().length > 0, `empty en message: ${key}`);
    assert.deepEqual(
      placeholders(messages.fr[key]),
      placeholders(messages.en[key]),
      `placeholder mismatch for ${key}`,
    );
  }
});
