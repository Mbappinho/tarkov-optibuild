import assert from "node:assert/strict";
import test from "node:test";
import { buildAvailabilityIndex } from "../src/lib/optimizer/availability";
import { canBeatBest, createSearchState } from "../src/lib/optimizer/bounds";
import { hydrateBuild } from "../src/lib/optimizer/hydrate";
import {
  buildModdingTree,
  flattenModdingSlots,
  slotBoardLabel,
} from "../src/lib/optimizer/modding";
import { optimizeWeapon } from "../src/lib/optimizer/optimize";
import {
  MIN_PROPER_OPTIC_OPTIONS,
  preferOpticReadyReceivers,
  snapshotUsesBlockedReceiver,
} from "../src/lib/optimizer/optic-rail";
import { shoppingList, shoppingListText } from "../src/lib/optimizer/shopping";
import {
  OptimizerError,
  VENDOR_LOOT,
  VENDOR_UNAVAILABLE,
} from "../src/lib/optimizer/types";
import { defaultConstraints } from "../src/lib/tarkov/defaults";
import { catalogOf, item, priced, slot } from "./fixtures";

test("recoil and ergonomics objectives respect player-choice slots and iron sights", () => {
  const gun = item({
    id: "gun",
    name: "Test Rifle",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [
      slot("grip", "Pistol Grip", ["grip-recoil", "grip-ergo"], true),
      slot("muzzle", "Muzzle", ["muzzle-recoil", "muzzle-ergo"]),
      slot("mod_magazine", "Chargeur", ["mag-cheat"]),
      slot("mod_scope", "Viseur", ["sight-cheat"]),
      slot("mod_launcher", "Lanceur", ["launcher-cheat"]),
      slot("mod_sight_rear", "Cran de mire", ["iron-sight"]),
    ],
  });
  const catalog = catalogOf([
    gun,
    item({ id: "grip-recoil", name: "Grip recul", recoilModifier: -10, ergonomicsModifier: -2 }),
    item({ id: "grip-ergo", name: "Grip ergo", recoilModifier: -1, ergonomicsModifier: 12 }),
    item({ id: "muzzle-recoil", name: "Muzzle recul", recoilModifier: -15, ergonomicsModifier: -8 }),
    item({ id: "muzzle-ergo", name: "Muzzle ergo", recoilModifier: -2, ergonomicsModifier: 6 }),
    item({ id: "mag-cheat", name: "Mag cheat", recoilModifier: -50, excludeFromAutoBuild: true }),
    item({ id: "sight-cheat", name: "Sight cheat", recoilModifier: -40, excludeFromAutoBuild: true }),
    item({ id: "launcher-cheat", name: "Launcher cheat", recoilModifier: -30 }),
    item({ id: "iron-sight", name: "Iron sight", ergonomicsModifier: 0.5, excludeFromAutoBuild: true }),
  ]);

  const recoilBuild = optimizeWeapon(catalog, "gun", {
    ...defaultConstraints(),
    objective: "recoil",
    flea: false,
  });
  assert.ok(recoilBuild.parts.some((p) => p.itemId === "grip-recoil"));
  assert.ok(recoilBuild.parts.some((p) => p.itemId === "muzzle-recoil"));
  assert.ok(recoilBuild.parts.some((p) => p.itemId === "iron-sight"));
  assert.ok(
    recoilBuild.parts.every(
      (p) => p.itemId !== "mag-cheat" && p.itemId !== "sight-cheat" && p.itemId !== "launcher-cheat",
    ),
  );

  const ergoBuild = optimizeWeapon(catalog, "gun", {
    ...defaultConstraints(),
    objective: "ergonomics",
    flea: false,
  });
  assert.ok(ergoBuild.parts.some((p) => p.itemId === "grip-ergo"));
  assert.ok(ergoBuild.parts.some((p) => p.itemId === "muzzle-ergo"));
});

test("conflicting items pick the globally better compatible pair", () => {
  const conflictGun = item({
    id: "conflict-gun",
    name: "Conflict gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [
      slot("mod_pistol_grip", "Grip", ["grip-block", "grip-compat"], true),
      slot("mod_stock", "Stock", ["stock-best", "stock-weak"], true),
    ],
  });
  const catalog = catalogOf([
    conflictGun,
    item({ id: "grip-block", name: "Grip block", recoilModifier: -23, conflictingItemIds: ["stock-best"] }),
    item({ id: "grip-compat", name: "Grip compat", recoilModifier: -2 }),
    item({ id: "stock-best", name: "Stock best", recoilModifier: -24, conflictingItemIds: ["grip-block"] }),
    item({ id: "stock-weak", name: "Stock weak", recoilModifier: -1 }),
  ]);

  const build = optimizeWeapon(catalog, "conflict-gun", {
    ...defaultConstraints(),
    objective: "recoil",
    flea: false,
  });
  assert.ok(build.parts.some((p) => p.itemId === "grip-compat"));
  assert.ok(build.parts.some((p) => p.itemId === "stock-best"));
});

test("budget reserves required slots including nested required children", () => {
  const budgetGun = item({
    id: "budget-gun",
    name: "Budget gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [
      slot("grip", "Pistol Grip", ["budget-grip-meta", "budget-grip-cheap"], true),
      slot("stock", "Stock", ["budget-stock"], true),
    ],
  });
  const flatBuild = optimizeWeapon(
    catalogOf([
      budgetGun,
      priced({ id: "budget-grip-meta", name: "Budget grip meta", recoilModifier: -20 }, 8000),
      priced({ id: "budget-grip-cheap", name: "Budget grip cheap", recoilModifier: -2 }, 500),
      priced({ id: "budget-stock", name: "Budget stock", recoilModifier: -8 }, 4000),
    ]),
    "budget-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false, includeLoot: false, budget: 8000 },
  );
  assert.ok(flatBuild.parts.some((p) => p.itemId === "budget-grip-cheap"));
  assert.ok(flatBuild.parts.some((p) => p.itemId === "budget-stock"));
  assert.ok(flatBuild.parts.every((p) => p.itemId !== "budget-grip-meta"));
  assert.ok(flatBuild.costRub <= 8000);

  const nestedGun = item({
    id: "budget-nested-gun",
    name: "Budget nested gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_reciever", "Receiver", ["budget-upper-meta", "budget-upper-cheap"], true)],
  });
  const nestedBuild = optimizeWeapon(
    catalogOf([
      nestedGun,
      priced(
        { id: "budget-upper-meta", name: "Upper meta", recoilModifier: -10, slots: [slot("barrel", "Barrel", ["budget-barrel-meta"], true)] },
        6000,
      ),
      priced({ id: "budget-barrel-meta", name: "Barrel meta", recoilModifier: -15 }, 5000),
      priced(
        { id: "budget-upper-cheap", name: "Upper cheap", recoilModifier: -1, slots: [slot("barrel", "Barrel", ["budget-barrel-cheap"], true)] },
        1000,
      ),
      priced({ id: "budget-barrel-cheap", name: "Barrel cheap", recoilModifier: -2 }, 1000),
    ]),
    "budget-nested-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false, includeLoot: false, budget: 3000 },
  );
  assert.ok(nestedBuild.parts.some((p) => p.itemId === "budget-upper-cheap"));
  assert.ok(nestedBuild.parts.some((p) => p.itemId === "budget-barrel-cheap"));
  assert.ok(nestedBuild.costRub <= 3000);
});

test("loot toggle controls unpriced parts", () => {
  const lootGun = item({
    id: "loot-gun",
    name: "Loot gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("muzzle", "Muzzle", ["muzzle-loot", "muzzle-paid"], true)],
  });
  const catalog = catalogOf([
    lootGun,
    item({ id: "muzzle-loot", name: "Muzzle loot", recoilModifier: -40, offers: [], avg24hPrice: 0 }),
    item({ id: "muzzle-paid", name: "Muzzle paid", recoilModifier: -5 }),
  ]);

  const withLoot = optimizeWeapon(catalog, "loot-gun", {
    ...defaultConstraints(),
    objective: "recoil",
    flea: false,
  });
  assert.ok(withLoot.parts.some((p) => p.itemId === "muzzle-loot" && p.vendor === VENDOR_LOOT));

  const withoutLoot = optimizeWeapon(catalog, "loot-gun", {
    ...defaultConstraints(),
    objective: "recoil",
    flea: false,
    includeLoot: false,
  });
  assert.ok(withoutLoot.parts.some((p) => p.itemId === "muzzle-paid"));
  assert.ok(withoutLoot.parts.every((p) => p.itemId !== "muzzle-loot"));
});

test("thermo, ergo tie-break, ergo 100 cap, weight, and nested conflict ranking", () => {
  const thermoGun = item({
    id: "thermo-gun",
    name: "Thermo gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("muzzle", "Muzzle", ["hot", "cool"], true)],
  });
  const thermoBuild = optimizeWeapon(
    catalogOf([
      thermoGun,
      item({ id: "hot", name: "Hot", recoilModifier: -10, heatFactor: 1.2, coolingFactor: 0.9 }),
      item({ id: "cool", name: "Cool", recoilModifier: -10, heatFactor: 0.85, coolingFactor: 0.9 }),
    ]),
    "thermo-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(thermoBuild.parts.some((p) => p.itemId === "cool"));
  assert.ok(thermoBuild.heatPercent < 0);

  const coolGun = item({
    id: "cool-gun",
    name: "Cool gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("muzzle", "Muzzle", ["slow", "fast"], true)],
  });
  const coolBuild = optimizeWeapon(
    catalogOf([
      coolGun,
      item({ id: "slow", name: "Slow", recoilModifier: -10, heatFactor: 0.85, coolingFactor: 0.8 }),
      item({ id: "fast", name: "Fast", recoilModifier: -10, heatFactor: 0.85, coolingFactor: 1.15 }),
    ]),
    "cool-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(coolBuild.parts.some((p) => p.itemId === "fast"));
  assert.ok(coolBuild.coolingPercent > 0);

  const chargeGun = item({
    id: "charge-gun",
    name: "Charge gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_charge", "Charge", ["charge-weak", "charge-strong"], true)],
  });
  const chargeBuild = optimizeWeapon(
    catalogOf([
      chargeGun,
      item({ id: "charge-weak", name: "Charge weak", ergonomicsModifier: 0.5 }),
      item({ id: "charge-strong", name: "Charge strong", ergonomicsModifier: 3 }),
    ]),
    "charge-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(chargeBuild.parts.some((p) => p.itemId === "charge-strong"));

  const capPad = item({ id: "cap-pad", name: "Cap pad", ergonomicsModifier: 20 });
  const capBrake = item({ id: "cap-brake", name: "Cap brake", recoilModifier: -12, ergonomicsModifier: 5 });
  const capGun = item({
    id: "cap-gun",
    name: "Cap gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 96,
    slots: [slot("muzzle", "Muzzle", ["cap-pad", "cap-brake"], true)],
  });
  const capCatalog = catalogOf([capGun, capPad, capBrake]);
  const capErgo = optimizeWeapon(capCatalog, "cap-gun", {
    ...defaultConstraints(),
    objective: "ergonomics",
    flea: false,
  });
  assert.ok(capErgo.parts.some((p) => p.itemId === "cap-brake"));
  assert.ok(capErgo.ergonomics <= 100);

  const capBalanced = optimizeWeapon(capCatalog, "cap-gun", {
    ...defaultConstraints(),
    objective: "balanced",
    flea: false,
  });
  assert.ok(capBalanced.parts.some((p) => p.itemId === "cap-brake"));

  const lowCapGun = item({
    id: "low-cap-gun",
    name: "Low cap gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("muzzle", "Muzzle", ["cap-pad", "cap-brake"], true)],
  });
  const lowCapErgo = optimizeWeapon(catalogOf([lowCapGun, capPad, capBrake]), "low-cap-gun", {
    ...defaultConstraints(),
    objective: "ergonomics",
    flea: false,
  });
  assert.ok(lowCapErgo.parts.some((p) => p.itemId === "cap-pad"));

  const weightGun = item({
    id: "weight-gun",
    name: "Weight gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    weight: 1,
    slots: [slot("muzzle", "Muzzle", ["weight-light", "weight-heavy"], true)],
  });
  const weightBalanced = optimizeWeapon(
    catalogOf([
      weightGun,
      item({ id: "weight-light", name: "Weight light", recoilModifier: -8, weight: 0.2 }),
      item({ id: "weight-heavy", name: "Weight heavy", recoilModifier: -8, weight: 2.4 }),
    ]),
    "weight-gun",
    { ...defaultConstraints(), objective: "balanced", flea: false },
  );
  assert.ok(weightBalanced.parts.some((p) => p.itemId === "weight-light"));
  assert.ok(weightBalanced.weightKg < 2);

  const tubeGun = item({
    id: "tube-gun",
    name: "Tube gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_stock", "Tube", ["tube-fat", "tube-lean"], true)],
  });
  const tubeBuild = optimizeWeapon(
    catalogOf([
      tubeGun,
      item({ id: "nested-prs", name: "Nested PRS", recoilModifier: -24, conflictingItemIds: ["nested-cheek"] }),
      item({ id: "nested-cheek", name: "Nested cheek", recoilModifier: -19, conflictingItemIds: ["nested-prs"] }),
      item({
        id: "tube-fat",
        name: "Tube fat",
        recoilModifier: -0.5,
        slots: [slot("mod_stock_000", "Stock", ["nested-prs"]), slot("mod_stock_003", "Cheek", ["nested-cheek"])],
      }),
      item({
        id: "tube-lean",
        name: "Tube lean",
        recoilModifier: -1,
        slots: [slot("mod_stock", "Stock", ["nested-prs"])],
      }),
    ]),
    "tube-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(tubeBuild.parts.some((p) => p.itemId === "tube-lean"));
});

test("suppressor enforcement handles direct suppressors, adapters, and large stage-1 pools", () => {
  const muzzleBrake = item({ id: "muzzle-brake", name: "Brake", recoilModifier: -15 });
  const muzzleSilencer = item({ id: "muzzle-silencer", name: "Silencer", recoilModifier: -5, isSuppressor: true });
  const silencedGun = item({
    id: "silenced-gun",
    name: "Silenced gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_muzzle", "Muzzle", ["muzzle-brake", "muzzle-silencer"], true)],
  });
  const openBuild = optimizeWeapon(
    catalogOf([silencedGun, muzzleBrake, muzzleSilencer]),
    "silenced-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(openBuild.parts.some((p) => p.itemId === "muzzle-brake"));
  assert.equal(openBuild.hasSuppressor, false);

  const forcedBuild = optimizeWeapon(
    catalogOf([silencedGun, muzzleBrake, muzzleSilencer]),
    "silenced-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false, requireSuppressor: true },
  );
  assert.ok(forcedBuild.parts.some((p) => p.itemId === "muzzle-silencer"));
  assert.equal(forcedBuild.hasSuppressor, true);

  // Bury a suppressor-hosting adapter behind > 40 stronger non-suppressor muzzle brakes.
  const decoys = Array.from({ length: 45 }, (_, index) =>
    item({ id: `brake-${index}`, name: `Brake ${index}`, recoilModifier: -25 }),
  );
  const adapter = item({
    id: "muzzle-adapter",
    name: "Wave adapter",
    recoilModifier: 0,
    slots: [slot("mod_muzzle_001", "Can", ["nested-silencer"])],
  });
  const nestedSilencer = item({
    id: "nested-silencer",
    name: "Nested silencer",
    recoilModifier: -5,
    isSuppressor: true,
  });
  const adapterGun = item({
    id: "adapter-gun",
    name: "Adapter gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_muzzle", "Muzzle", [...decoys.map((d) => d.id), "muzzle-adapter"], true)],
  });
  const adapterBuild = optimizeWeapon(
    catalogOf([adapterGun, ...decoys, adapter, nestedSilencer]),
    "adapter-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false, requireSuppressor: true },
  );
  assert.equal(adapterBuild.hasSuppressor, true);
  assert.ok(adapterBuild.parts.some((p) => p.itemId === "muzzle-adapter"));
  assert.ok(adapterBuild.parts.some((p) => p.itemId === "nested-silencer"));
});

test("magazine selection enforces class rules, handling tie-breaks, and budget awareness", () => {
  const muzzleRecoil = item({ id: "muzzle-recoil", name: "Muzzle recul", recoilModifier: -15, ergonomicsModifier: -8 });
  const magGun = item({
    id: "mag-gun",
    name: "Mag gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    weight: 2,
    slots: [
      slot("muzzle", "Muzzle", ["muzzle-recoil"], true),
      slot("mod_magazine", "Mag", ["mag-30", "mag-30-light", "mag-30-slow", "mag-20", "mag-60", "mag-100"], true),
    ],
  });
  const magCatalog = catalogOf([
    magGun,
    muzzleRecoil,
    item({ id: "mag-30", name: "Mag 30", magazineCapacity: 30, weight: 0.8, ergonomicsModifier: -3, excludeFromAutoBuild: true }),
    item({ id: "mag-30-light", name: "Mag 30 light", magazineCapacity: 30, weight: 0.1, ergonomicsModifier: -8, excludeFromAutoBuild: true }),
    item({ id: "mag-30-slow", name: "Mag 30 slow", magazineCapacity: 30, weight: 0.1, ergonomicsModifier: -3, magazineLoadModifier: 0.25, excludeFromAutoBuild: true }),
    item({ id: "mag-20", name: "Mag 20", magazineCapacity: 20, weight: 0.35, ergonomicsModifier: 4, magazineLoadModifier: -0.2, magazineCheckModifier: -0.15, excludeFromAutoBuild: true }),
    item({ id: "mag-60", name: "Mag 60", magazineCapacity: 60, weight: 0.9, ergonomicsModifier: -18, magazineLoadModifier: 0.1, magazineCheckModifier: 0.1, excludeFromAutoBuild: true }),
    item({ id: "mag-100", name: "Mag 100", magazineCapacity: 100, weight: 1.6, ergonomicsModifier: -25, excludeFromAutoBuild: true }),
  ]);

  const stdBuild = optimizeWeapon(magCatalog, "mag-gun", {
    ...defaultConstraints(),
    objective: "balanced",
    flea: false,
    magazineClass: "std",
  });
  assert.ok(stdBuild.parts.some((p) => p.itemId === "mag-30"));

  const drumBuild = optimizeWeapon(magCatalog, "mag-gun", {
    ...defaultConstraints(),
    objective: "balanced",
    flea: false,
    magazineClass: "drum",
  });
  assert.ok(drumBuild.parts.some((p) => p.itemId === "mag-60"));
  assert.ok(drumBuild.parts.every((p) => p.itemId !== "mag-100"));
  assert.ok(drumBuild.weightKg > stdBuild.weightKg);

  // Budget-aware magazine pick avoids blowing the budget on an expensive ergo mag.
  const budgetMagGun = item({
    id: "budget-mag-gun",
    name: "Budget mag gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    slots: [
      slot("muzzle", "Muzzle", ["cheap-muzzle"], true),
      slot("mod_magazine", "Mag", ["mag-30-exp", "mag-30-cheap"], true),
    ],
  });
  const budgetMagBuild = optimizeWeapon(
    catalogOf([
      budgetMagGun,
      priced({ id: "cheap-muzzle", name: "Cheap muzzle", recoilModifier: -5 }, 1000),
      priced({ id: "mag-30-exp", name: "Mag 30 exp", magazineCapacity: 30, ergonomicsModifier: 0, excludeFromAutoBuild: true }, 10_000),
      priced({ id: "mag-30-cheap", name: "Mag 30 cheap", magazineCapacity: 30, ergonomicsModifier: -5, excludeFromAutoBuild: true }, 1500),
    ]),
    "budget-mag-gun",
    { ...defaultConstraints(), objective: "balanced", flea: false, includeLoot: false, budget: 3000 },
  );
  assert.ok(budgetMagBuild.parts.some((p) => p.itemId === "mag-30-cheap"));
  assert.ok(budgetMagBuild.costRub <= 3000);
});

test("canBeatBest propagates thermo bounds admissibly for balanced objective", () => {
  const gun = item({
    id: "thermo-bound-gun",
    name: "Thermo bound gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    slots: [slot("muzzle", "Muzzle", ["super-cool"], true)],
  });
  const superCool = item({
    id: "super-cool",
    name: "Super cool",
    heatFactor: 0.4,
    coolingFactor: 1.8,
    weight: 0.1,
  });
  const catalog = catalogOf([gun, superCool]);
  const constraints = { ...defaultConstraints(), objective: "balanced" as const, flea: false };
  const { available, prices } = buildAvailabilityIndex(catalog, constraints);
  const state = createSearchState({
    catalog,
    weapon: gun,
    constraints,
    available,
    prices,
    timeBudgetMs: 1000,
    maxNodes: 1000,
    profileOn: false,
    initialMetrics: { recoilSum: 0, ergoSum: 0, heat: 1, cool: 1, weightKg: 0.1, cost: 0 },
  });
  state.best = [];
  state.bestMetrics = { recoilSum: 0, ergoSum: 0, heat: 1, cool: 1, weightKg: 0.2, cost: 5000 };

  assert.equal(
    canBeatBest(state, { recoilSum: 0, ergoSum: 0, heat: 1, cool: 1, weightKg: 0.1, cost: 0 }, gun.slots),
    true,
  );
});

test("DFS rejects bidirectional conflictingSlotIds even when the blocked slot was filled first", () => {
  const gun = item({
    id: "slot-conflict-gun",
    name: "Slot conflict gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 50,
    slots: [
      // "a_front" sorts before "b_rear" alphabetically.
      slot("a_front", "Front", ["front-part"], true),
      slot("b_rear", "Rear", ["rear-conflict", "rear-safe"], true),
    ],
  });
  const build = optimizeWeapon(
    catalogOf([
      gun,
      item({ id: "front-part", name: "Front part", recoilModifier: -1 }),
      item({ id: "rear-conflict", name: "Rear conflict", recoilModifier: -20, conflictingSlotIds: ["a_front"] }),
      item({ id: "rear-safe", name: "Rear safe", recoilModifier: -5 }),
    ]),
    "slot-conflict-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(build.parts.some((p) => p.itemId === "front-part"));
  assert.ok(build.parts.some((p) => p.itemId === "rear-safe"));
  assert.ok(build.parts.every((p) => p.itemId !== "rear-conflict"));
});

test("optic-rail filter excludes carry-handle uppers when a picatinny upper is available", () => {
  const carryScopes = ["ch-s1", "ch-s2", "ch-s3"].map((id) => item({ id, name: id }));
  const railScopes = Array.from({ length: MIN_PROPER_OPTIC_OPTIONS }, (_, index) =>
    item({ id: `rail-s${index}`, name: `rail-s${index}` }),
  );
  const carryUpper = item({
    id: "carry-upper",
    name: "Carry upper",
    recoilModifier: -10,
    slots: [slot("mod_scope", "Scope", carryScopes.map((entry) => entry.id))],
  });
  const railUpper = item({
    id: "rail-upper",
    name: "Rail upper",
    recoilModifier: -1,
    slots: [slot("mod_scope", "Scope", railScopes.map((entry) => entry.id))],
  });
  const receiverGun = item({
    id: "receiver-gun",
    name: "Receiver gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_reciever", "Upper", ["carry-upper", "rail-upper"], true)],
  });
  const receiverCatalog = catalogOf([receiverGun, carryUpper, railUpper, ...carryScopes, ...railScopes]);
  const receiverSlot = receiverGun.slots[0];

  assert.deepEqual(
    preferOpticReadyReceivers(receiverSlot, [carryUpper, railUpper], receiverCatalog).map((e) => e.id),
    ["rail-upper"],
  );
  assert.deepEqual(
    preferOpticReadyReceivers(receiverSlot, [carryUpper], receiverCatalog).map((e) => e.id),
    ["carry-upper"],
  );

  const build = optimizeWeapon(receiverCatalog, "receiver-gun", {
    ...defaultConstraints(),
    objective: "recoil",
    flea: false,
  });
  assert.ok(build.parts.some((p) => p.itemId === "rail-upper"));
  assert.ok(!build.parts.some((p) => p.itemId === "carry-upper"));

  const carryOnlyGun = item({
    id: "carry-only-gun",
    name: "Carry only gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("mod_reciever", "Upper", ["carry-upper"], true)],
  });
  const carryOnlyBuild = optimizeWeapon(
    catalogOf([carryOnlyGun, carryUpper, ...carryScopes]),
    "carry-only-gun",
    { ...defaultConstraints(), objective: "recoil", flea: false },
  );
  assert.ok(carryOnlyBuild.parts.some((p) => p.itemId === "carry-upper"));

  assert.equal(
    snapshotUsesBlockedReceiver(receiverCatalog, "receiver-gun", [{ slotId: "mod_reciever", itemId: "carry-upper" }], defaultConstraints()),
    true,
  );
  assert.equal(
    snapshotUsesBlockedReceiver(receiverCatalog, "receiver-gun", [{ slotId: "mod_reciever", itemId: "rail-upper" }], defaultConstraints()),
    false,
  );
  assert.equal(
    snapshotUsesBlockedReceiver(
      catalogOf([carryOnlyGun, carryUpper, ...carryScopes]),
      "carry-only-gun",
      [{ slotId: "mod_reciever", itemId: "carry-upper" }],
      defaultConstraints(),
    ),
    false,
  );
});

test("hydrateBuild validates weapons, duplicate slots, orphan slots, and order independence", () => {
  const gun = item({
    id: "h-gun",
    name: "Hydrate Gun",
    isWeapon: true,
    baseRecoilVertical: 100,
    baseRecoilHorizontal: 200,
    baseErgonomics: 40,
    slots: [slot("adapter", "Adapter", ["h-adapter"], true)],
  });
  const adapter = item({
    id: "h-adapter",
    name: "Adapter",
    recoilModifier: -5,
    slots: [slot("can", "Can", ["h-can"])],
  });
  const can = item({ id: "h-can", name: "Can", recoilModifier: -10, isSuppressor: true });
  const otherGun = item({ id: "other-gun", name: "Other Gun", isWeapon: true });
  const catalog = catalogOf([gun, adapter, can, otherGun]);
  const constraints = { ...defaultConstraints(), objective: "recoil" as const, flea: false };

  // Child listed before parent should still hydrate cleanly.
  const outOfOrder = hydrateBuild(
    catalog,
    "h-gun",
    [
      { slotId: "can", itemId: "h-can" },
      { slotId: "adapter", itemId: "h-adapter" },
    ],
    constraints,
  );
  assert.equal(outOfOrder.snapshot, true);
  assert.equal(outOfOrder.hasSuppressor, true);
  assert.equal(outOfOrder.recoilVertical, 85);

  assert.throws(
    () => hydrateBuild(catalog, "h-gun", [{ slotId: "adapter", itemId: "other-gun" }], constraints),
    (err: unknown) => err instanceof OptimizerError && err.code === "invalid_snapshot",
  );
  assert.throws(
    () =>
      hydrateBuild(
        catalog,
        "h-gun",
        [
          { slotId: "adapter", itemId: "h-adapter" },
          { slotId: "adapter", itemId: "h-adapter" },
        ],
        constraints,
      ),
    (err: unknown) => err instanceof OptimizerError && err.code === "invalid_snapshot",
  );
  assert.throws(
    () => hydrateBuild(catalog, "h-gun", [{ slotId: "nonexistent", itemId: "h-can" }], constraints),
    (err: unknown) => err instanceof OptimizerError && err.code === "invalid_snapshot",
  );
});

test("modding tree handles duplicate sibling slots, cycles, and unique paths", () => {
  const gun = item({
    id: "m-gun",
    name: "Mod Gun",
    isWeapon: true,
    slots: [slot("rail", "Rail A", ["part-a"]), slot("rail", "Rail B", ["part-b"])],
  });
  const partA = item({ id: "part-a", name: "Part A" });
  const partB = item({ id: "part-b", name: "Part B" });
  const catalog = catalogOf([gun, partA, partB]);

  const basePart = {
    recoilModifier: 0,
    ergonomicsModifier: 0,
    heatFactor: 1,
    coolingFactor: 1,
    weight: 0.1,
    priceRub: 100,
    vendor: "Mechanic",
  };
  const tree = buildModdingTree(
    gun,
    [
      { slotId: "rail", slotName: "Rail A", slotNameId: "rail", itemId: "part-a", name: "Part A", shortName: "A", iconLink: null, ...basePart },
      { slotId: "rail", slotName: "Rail B", slotNameId: "rail", itemId: "part-b", name: "Part B", shortName: "B", iconLink: null, ...basePart },
    ],
    catalog,
  );
  const flat = flattenModdingSlots(tree);
  assert.equal(flat.length, 2);
  assert.equal(flat[0].part?.itemId, "part-a");
  assert.equal(flat[1].part?.itemId, "part-b");
  assert.notEqual(flat[0].path, flat[1].path);

  // Cyclic item graph terminates safely.
  const cycA = item({ id: "cyc-a", name: "Cycle A", slots: [slot("s-b", "B", ["cyc-b"])] });
  const cycB = item({ id: "cyc-b", name: "Cycle B", slots: [slot("s-a", "A", ["cyc-a"])] });
  const cycGun = item({ id: "cyc-gun", name: "Cycle Gun", isWeapon: true, slots: [slot("s-a", "A", ["cyc-a"])] });
  const cycTree = buildModdingTree(
    cycGun,
    [
      { slotId: "s-a", slotName: "A", slotNameId: "s-a", itemId: "cyc-a", name: "Cycle A", shortName: "CA", iconLink: null, ...basePart },
      { slotId: "s-b", slotName: "B", slotNameId: "s-b", itemId: "cyc-b", name: "Cycle B", shortName: "CB", iconLink: null, ...basePart },
    ],
    catalogOf([cycGun, cycA, cycB]),
  );
  assert.ok(flattenModdingSlots(cycTree).length >= 2);

  assert.equal(slotBoardLabel("mod_barrel", "x", "fr"), "CANON");
  assert.equal(slotBoardLabel("mod_muzzle_001", "x", "fr"), "MUSE");
});

test("shoppingList enforces strict weak ordering across traders, Loot, and unavailable", () => {
  const mk = (slotId: string, itemId: string, vendor: string, priceRub: number) => ({
    slotId,
    itemId,
    slotName: slotId,
    slotNameId: slotId,
    name: itemId,
    shortName: itemId,
    iconLink: null,
    recoilModifier: 0,
    ergonomicsModifier: 0,
    heatFactor: 1,
    coolingFactor: 1,
    weight: 0.1,
    priceRub,
    vendor,
  });
  const parts = [
    mk("s1", "i1", VENDOR_UNAVAILABLE, 0),
    mk("s2", "i2", VENDOR_LOOT, 0),
    mk("s3", "i3", "Skier LL2", 5000),
    mk("s4", "i4", "Flea", 12000),
    mk("s5", "i5", "Alpha LL1", 5000),
  ];
  const groups = shoppingList(parts);
  assert.deepEqual(
    groups.map((group) => group.vendor),
    ["Flea", "Alpha LL1", "Skier LL2", VENDOR_LOOT, VENDOR_UNAVAILABLE],
  );

  const text = shoppingListText("Test Gun", parts, 22000, {
    heading: "Shopping list — {name}",
    total: "Total: {cost}",
    locale: "en-US",
    unavailable: "Unavailable",
  });
  assert.ok(text.includes("Shopping list — Test Gun"));
  assert.ok(text.includes("Unavailable"));
  assert.ok(text.includes("Total:"));
});
