"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { OptimizerFormState } from "@/hooks/useBuildOptimizer";
import type { ClipboardStatus } from "@/hooks/useClipboardFeedback";
import type { OptimizeResult } from "@/lib/optimizer/optimize";
import type { WeaponSummary } from "@/lib/tarkov/types";
import { BuildPartsList } from "./BuildPartsList";
import { BuildStatsGrid } from "./BuildStatsGrid";
import { useI18n } from "./I18nProvider";
import { ModdingBoard } from "./ModdingBoard";
import { ShoppingListSection } from "./ShoppingListSection";
import { Tag } from "./hud";

const QUICK_PICK_NAMES = [
  "M4A1",
  "HK 416A5",
  "AK-74N",
  "RD-704",
  "Mk47",
  "SR-25",
  "SA58",
  "MDR",
  "MCX",
  "MP7A2",
  "AS VAL",
  "SVDS",
  "MP-153",
  "AKM",
  "P90",
  "M1A",
];

function BuildLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6" aria-busy="true">
      <div className="animate-skeleton motion-reduce:animate-none h-24 rounded-md bg-surface" />
      <div className="animate-skeleton motion-reduce:animate-none h-24 rounded-md bg-surface" />
      <div className="animate-skeleton motion-reduce:animate-none h-48 rounded-md bg-surface" />
      <div className="animate-skeleton motion-reduce:animate-none h-64 rounded-md bg-surface" />
    </div>
  );
}

export function BuildSheet({
  form,
  weapons,
  loadingCatalog,
  result,
  selected,
  onSelectWeapon,
  busy,
  copyListState,
  onCopyList,
}: {
  form: OptimizerFormState;
  weapons: WeaponSummary[];
  loadingCatalog: boolean;
  result: OptimizeResult | null;
  selected: WeaponSummary | null;
  onSelectWeapon: (weapon: WeaponSummary) => void;
  busy: boolean;
  copyListState: ClipboardStatus;
  onCopyList: () => void;
}) {
  const { t, numberLocale } = useI18n();
  const [highlight, setHighlight] = useState<{
    result: OptimizeResult;
    slotId: string;
  } | null>(null);

  const highlightedSlotId =
    result && highlight?.result === result ? highlight.slotId : null;

  useEffect(() => {
    if (!highlightedSlotId) return;
    const row = document.getElementById(`part-${highlightedSlotId}`);
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [highlightedSlotId]);

  const formatRub = useCallback(
    (value: number) => `${Math.round(value).toLocaleString(numberLocale)} ₽`,
    [numberLocale],
  );

  const handleSelectSlot = useCallback(
    (slotId: string | null) => {
      if (!result || !slotId) {
        setHighlight(null);
        return;
      }
      setHighlight({ result, slotId });
    },
    [result],
  );

  const quickPickWeapons = useMemo(() => {
    if (weapons.length === 0) return [];
    const chosen: WeaponSummary[] = [];
    const seen = new Set<string>();
    const nonToy = weapons.filter(
      (weapon) => !/blicky|toy gun/i.test(`${weapon.shortName} ${weapon.name}`),
    );
    const pool = nonToy.length >= 12 ? nonToy : weapons;
    for (const needle of QUICK_PICK_NAMES) {
      if (chosen.length >= 12) break;
      const match = pool.find(
        (weapon) =>
          !seen.has(weapon.id) &&
          weapon.shortName.toLowerCase().includes(needle.toLowerCase()),
      );
      if (match) {
        seen.add(match.id);
        chosen.push(match);
      }
    }
    for (const weapon of pool) {
      if (chosen.length >= 12) break;
      if (seen.has(weapon.id)) continue;
      seen.add(weapon.id);
      chosen.push(weapon);
    }
    return chosen;
  }, [weapons]);

  const goalLabel =
    form.objective === "recoil"
      ? t("objectiveRecoil")
      : form.objective === "ergonomics"
        ? t("objectiveErgo")
        : t("objectiveBalanced");

  if (!result) {
    if (busy) return <BuildLoadingSkeleton />;

    if (selected) {
      return (
        <section className="flex flex-col gap-5 p-4 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center">
            <div className="weapon-plate flex h-20 w-32 shrink-0 items-center justify-center rounded-md p-2">
              {selected.iconLink ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.iconLink}
                  width={112}
                  height={64}
                  alt=""
                  className="h-full w-full object-contain"
                />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs text-ink-muted">
                {selected.shortName}
              </p>
              <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-ink-primary">
                {selected.name}
              </h1>
              <p className="mt-1.5 max-w-3xl text-sm leading-6 text-ink-secondary">
                {t("sheetHelp")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold text-ink-secondary">
              {t("activeSettingsSummary")}:
            </span>
            <Tag tone="brass">{goalLabel}</Tag>
            {form.requireSuppressor ? (
              <Tag tone="sage">{t("suppressorTag")}</Tag>
            ) : null}
            {selected.hasStdMagazine || selected.hasDrumMagazine ? (
              <Tag>{form.magazineClass === "drum" ? "~60" : "~30"}</Tag>
            ) : null}
            {form.flea ? <Tag>{t("fleaMarket")}</Tag> : null}
            {form.budgetInput.trim() ? (
              <Tag>
                {formatRub(Number(form.budgetInput.replace(/\D/g, "")) || 0)}
              </Tag>
            ) : null}
          </div>
        </section>
      );
    }

    return (
      <section className="flex flex-col gap-5 p-4 sm:p-6">
        <header className="flex flex-col gap-1.5 border-b border-border pb-4">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            {t("workspaceEmptyTitle")}
          </h1>
          <p className="max-w-3xl text-sm leading-6 text-ink-secondary">
            {t("workspaceEmptyBody")}
          </p>
        </header>

        <div className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-ink-primary">
            {t("quickPickHeading")}
          </h2>

          {loadingCatalog ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => (
                <div
                  key={index}
                  className="animate-skeleton motion-reduce:animate-none h-28 rounded-md bg-surface"
                />
              ))}
            </div>
          ) : quickPickWeapons.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {quickPickWeapons.map((weapon) => (
                <button
                  key={weapon.id}
                  type="button"
                  onClick={() => onSelectWeapon(weapon)}
                  className="flex flex-col overflow-hidden rounded-md border border-border bg-surface text-left transition-colors hover:border-brass/60 hover:bg-surface-raised"
                >
                  <span className="flex h-16 w-full items-center justify-center border-b border-border bg-[#22262b] px-3 py-1.5">
                    {weapon.iconLink ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={weapon.iconLink}
                        width={128}
                        height={52}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : null}
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5 p-2.5">
                    <span className="truncate text-sm font-semibold text-ink-primary">
                      {weapon.shortName}
                    </span>
                    <span className="line-clamp-2 text-xs leading-4 text-ink-muted">
                      {weapon.name}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <div className="relative flex flex-col">
      {busy ? (
        <div
          aria-hidden="true"
          className="sticky top-12 z-20 h-0.5 overflow-hidden bg-transparent"
        >
          <div className="animate-indeterminate motion-reduce:animate-none h-full w-1/3 bg-brass" />
        </div>
      ) : null}

      <div
        className={`flex flex-col transition-opacity duration-200 motion-reduce:transition-none ${
          busy ? "pointer-events-none opacity-60" : ""
        }`}
      >
        <header className="flex flex-col gap-4 border-b border-border px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <div className="weapon-plate flex h-16 w-24 shrink-0 items-center justify-center rounded-md p-1.5 sm:h-20 sm:w-28">
              {result.iconLink ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={result.iconLink}
                  width={96}
                  height={64}
                  alt=""
                  className="h-full w-full object-contain"
                />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-mono text-xs text-ink-muted">
                {result.weaponShortName}
              </p>
              <h1 className="truncate text-2xl leading-tight font-semibold tracking-tight text-ink-primary">
                {result.weaponName}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <Tag tone="brass">{goalLabel}</Tag>
                {result.hasSuppressor ? (
                  <Tag tone="sage">{t("suppressorTag")}</Tag>
                ) : null}
                {result.snapshot ? (
                  <Tag tone="sage">{t("frozenBuild")}</Tag>
                ) : result.truncated ? (
                  <Tag>{t("truncated")}</Tag>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col sm:items-end">
            <span className="text-xs font-medium text-ink-muted">
              {t("total")}
            </span>
            <span className="tabular font-mono text-2xl font-semibold text-brass sm:text-3xl">
              {formatRub(result.costRub)}
            </span>
            <span className="tabular font-mono text-xs text-ink-muted">
              {result.parts.length} {t("partsMeta")}
            </span>
          </div>
        </header>

        <BuildStatsGrid result={result} />

        <ModdingBoard
          tree={result.modding}
          highlightedSlotId={highlightedSlotId}
          onSelectSlot={handleSelectSlot}
        />

        <BuildPartsList
          parts={result.parts}
          highlightedSlotId={highlightedSlotId}
          onSelectSlot={handleSelectSlot}
          formatRub={formatRub}
        />

        <ShoppingListSection
          parts={result.parts}
          costRub={result.costRub}
          copyListState={copyListState}
          onCopyList={onCopyList}
          formatRub={formatRub}
        />
      </div>
    </div>
  );
}
