"use client";

import type { OptimizerFormState } from "@/hooks/useBuildOptimizer";
import type { ClipboardStatus } from "@/hooks/useClipboardFeedback";
import { TRADER_LABELS } from "@/lib/tarkov/defaults";
import {
  GUN_TRADERS,
  type MagazineClass,
  type Objective,
  type TraderName,
  type WeaponSummary,
} from "@/lib/tarkov/types";
import { useI18n } from "./I18nProvider";
import { PipStepper, SegmentedControl, Toggle } from "./hud";
import { CheckIcon, CopyIcon, CrosshairIcon, SpinnerIcon } from "./icons";

export function SettingsPanel({
  form,
  selected,
  onObjectiveChange,
  onMagazineChange,
  onSuppressorChange,
  onFleaChange,
  onQuestLockedChange,
  onLootChange,
  onBudgetChange,
  onTraderChange,
  onAllTradersChange,
  busy,
  onOptimize,
  copyState,
  onCopyLink,
  optError,
}: {
  form: OptimizerFormState;
  selected: WeaponSummary | null;
  onObjectiveChange: (objective: Objective) => void;
  onMagazineChange: (magazine: MagazineClass) => void;
  onSuppressorChange: (next: boolean) => void;
  onFleaChange: (next: boolean) => void;
  onQuestLockedChange: (next: boolean) => void;
  onLootChange: (next: boolean) => void;
  onBudgetChange: (value: string) => void;
  onTraderChange: (trader: TraderName, level: number) => void;
  onAllTradersChange: (level: number) => void;
  busy: boolean;
  onOptimize: () => void;
  copyState: ClipboardStatus;
  onCopyLink: () => void;
  optError: string | null;
}) {
  const { t } = useI18n();
  const canSubmit = Boolean(form.weaponId);

  const magazineSegments = [];
  if (selected?.hasStdMagazine) {
    magazineSegments.push({
      id: "std",
      label: "~30",
      hint: t("magStdHint"),
    });
  }
  if (selected?.hasDrumMagazine) {
    magazineSegments.push({
      id: "drum",
      label: "~60",
      hint: t("magDrumHint"),
    });
  }

  return (
    <div className="flex min-w-0 flex-col border-t border-border">
      <div className="flex min-w-0 flex-col gap-5 p-4 pb-6">
        <div className="flex flex-col gap-2">
          <span className="text-xs font-semibold text-ink-secondary">
            {t("objective")}
          </span>
          <SegmentedControl
            ariaLabel={t("objective")}
            segments={[
              {
                id: "balanced",
                label: t("objectiveBalanced"),
                hint: t("objectiveBalancedHint"),
              },
              {
                id: "recoil",
                label: t("objectiveRecoil"),
                hint: t("objectiveRecoilHint"),
              },
              {
                id: "ergonomics",
                label: t("objectiveErgo"),
                hint: t("objectiveErgoHint"),
              },
            ]}
            value={form.objective}
            onChange={(id) => onObjectiveChange(id as Objective)}
          />
        </div>

        {magazineSegments.length > 0 ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-ink-secondary">
              {t("magazine")}
            </span>
            <SegmentedControl
              ariaLabel={t("magazine")}
              segments={magazineSegments}
              value={form.magazineClass}
              onChange={(id) => onMagazineChange(id as MagazineClass)}
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <Toggle
            checked={form.requireSuppressor}
            onChange={onSuppressorChange}
            label={t("suppressor")}
            hint={
              form.requireSuppressor ? t("suppressorOn") : t("suppressorOff")
            }
          />
          <Toggle
            checked={form.flea}
            onChange={onFleaChange}
            label={t("fleaMarket")}
          />
          <Toggle
            checked={form.includeQuestLocked}
            onChange={onQuestLockedChange}
            label={t("questParts")}
          />
          <Toggle
            checked={form.includeLoot}
            onChange={onLootChange}
            label={t("lootParts")}
            hint={t("lootHint")}
          />
        </div>

        <label className="flex flex-col gap-1.5 border-t border-border pt-4">
          <span className="text-xs font-semibold text-ink-secondary">
            {t("budget")}
          </span>
          <div className="relative flex items-center">
            <input
              type="text"
              value={form.budgetInput}
              onChange={(event) => onBudgetChange(event.target.value)}
              inputMode="numeric"
              placeholder={t("budgetUnlimited")}
              className="tabular min-h-10 min-w-0 w-full rounded-md border border-border bg-recessed py-1.5 pr-8 pl-3 font-mono text-base text-ink-primary transition-colors outline-none placeholder:text-ink-muted focus:border-brass sm:text-sm"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 font-mono text-xs text-ink-muted"
            >
              ₽
            </span>
          </div>
        </label>

        <div className="flex flex-col gap-2.5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-secondary">
              {t("traderLevels")}
            </span>
            <div
              role="group"
              aria-label={`${t("allTradersLabel")} ${t("traderLevels")}`}
              className="flex items-center gap-0.5"
            >
              {[1, 2, 3, 4].map((level) => {
                const allAtLevel = GUN_TRADERS.every(
                  (trader) => form.traders[trader] === level,
                );
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onAllTradersChange(level)}
                    aria-pressed={allAtLevel}
                    className={`min-h-7 min-w-7 rounded-sm px-1.5 font-mono text-xs font-semibold transition-colors ${
                      allAtLevel
                        ? "bg-brass-soft text-brass"
                        : "text-ink-muted hover:bg-surface-hover hover:text-ink-primary"
                    }`}
                  >
                    {level}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {GUN_TRADERS.map((trader) => (
              <div
                key={trader}
                className="flex min-h-8 items-center justify-between gap-2"
              >
                <span className="min-w-0 truncate text-sm text-ink-secondary">
                  {TRADER_LABELS[trader]}
                </span>
                <PipStepper
                  value={form.traders[trader]}
                  max={4}
                  onChange={(level) => onTraderChange(trader, level)}
                  levelAria={(level) => t("levelAria", { n: level })}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-border bg-surface p-4 shadow-[0_-12px_24px_-12px_#0b0c0d]">
        <button
          type="button"
          onClick={onOptimize}
          disabled={busy || !canSubmit}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brass px-4 py-2.5 text-sm font-semibold text-brass-ink transition-colors hover:bg-brass-hover disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-surface-raised disabled:text-ink-muted"
        >
          {busy ? (
            <SpinnerIcon className="h-4 w-4 motion-reduce:animate-none" />
          ) : (
            <CrosshairIcon className="h-4 w-4" />
          )}
          <span>{busy ? t("searching") : t("searchCta")}</span>
        </button>

        <button
          type="button"
          onClick={onCopyLink}
          disabled={!canSubmit}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-border bg-surface-raised px-4 py-2 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          {copyState === "ok" ? (
            <CheckIcon className="h-3.5 w-3.5 text-sage" />
          ) : (
            <CopyIcon className="h-3.5 w-3.5" />
          )}
          <span>
            {copyState === "ok"
              ? t("linkCopied")
              : copyState === "err"
                ? t("copyFailed")
                : t("copyLink")}
          </span>
        </button>

        {optError ? (
          <p
            role="alert"
            className="rounded-md border border-rust/35 bg-rust-soft px-3 py-2 text-xs leading-5 text-rust"
          >
            {optError}
          </p>
        ) : null}
      </div>
    </div>
  );
}
