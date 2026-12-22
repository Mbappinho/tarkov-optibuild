"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useBuildOptimizer } from "@/hooks/useBuildOptimizer";
import { useClipboardFeedback } from "@/hooks/useClipboardFeedback";
import { useWeaponCatalog } from "@/hooks/useWeaponCatalog";
import { shoppingListText } from "@/lib/optimizer/shopping";
import { BuildSheet } from "./BuildSheet";
import { FeedbackDialog } from "./FeedbackDialog";
import { useI18n } from "./I18nProvider";
import { SettingsPanel } from "./SettingsPanel";
import { TopBar } from "./TopBar";
import { WeaponPicker } from "./WeaponPicker";

export function OptimizerApp() {
  const { locale, ready, t, numberLocale } = useI18n();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const catalog = useWeaponCatalog(locale, ready);
  const optimizer = useBuildOptimizer({
    initialSearch: searchParams.toString(),
    pathname,
    locale,
    ready,
    weapons: catalog.weapons,
  });
  const linkCopy = useClipboardFeedback();
  const listCopy = useClipboardFeedback();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (feedbackOpen) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      window.requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [feedbackOpen]);

  const filteredWeapons = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return catalog.weapons;
    return catalog.weapons.filter(
      (weapon) =>
        weapon.name.toLowerCase().includes(needle) ||
        weapon.shortName.toLowerCase().includes(needle),
    );
  }, [catalog.weapons, query]);

  function handleCopyLink() {
    void linkCopy.copy(optimizer.shareUrl());
  }

  function handleCopyList() {
    if (!optimizer.result) return;
    const text = shoppingListText(
      optimizer.result.weaponName,
      optimizer.result.parts,
      optimizer.result.costRub,
      {
        heading: t("shoppingHeading"),
        total: t("shoppingTotal"),
        locale: numberLocale,
        unavailable: t("unavailable"),
      },
    );
    void listCopy.copy(text);
  }

  return (
    <div className="flex min-h-full flex-1 flex-col overflow-x-clip">
      <TopBar
        weaponsCount={catalog.weapons.length}
        itemsCount={catalog.meta?.items ?? null}
        fetchedAt={catalog.meta?.fetchedAt ?? null}
        onFeedback={() => setFeedbackOpen(true)}
      />

      {catalog.error ? (
        <div
          role="alert"
          className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 border-b border-rust/30 bg-rust-soft px-4 py-2.5 text-xs text-rust sm:px-6"
        >
          <p className="min-w-0 flex-1 leading-5">
            {t("catalogError", {
              detail: t(catalog.error.key, catalog.error.vars),
            })}
          </p>
          <button
            type="button"
            onClick={catalog.retry}
            className="inline-flex min-h-8 shrink-0 items-center rounded-md border border-rust/40 bg-canvas/40 px-3 py-1 font-semibold text-ink-primary transition-colors hover:bg-canvas/70"
          >
            {t("retry")}
          </button>
        </div>
      ) : null}

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="min-w-0 border-b border-border bg-surface lg:sticky lg:top-12 lg:flex lg:max-h-[calc(100dvh-3rem)] lg:flex-col lg:border-r lg:border-b-0">
          <div className="workbench-scroll flex min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <WeaponPicker
              inputRef={searchInputRef}
              query={query}
              onQueryChange={setQuery}
              weapons={filteredWeapons}
              totalCount={catalog.weapons.length}
              selected={optimizer.selected}
              onSelect={optimizer.actions.selectWeapon}
              loading={catalog.loading}
            />
            <SettingsPanel
              form={optimizer.form}
              selected={optimizer.selected}
              onObjectiveChange={optimizer.actions.setObjective}
              onMagazineChange={optimizer.actions.setMagazineClass}
              onSuppressorChange={optimizer.actions.setRequireSuppressor}
              onFleaChange={optimizer.actions.setFlea}
              onQuestLockedChange={optimizer.actions.setQuestLocked}
              onLootChange={optimizer.actions.setLoot}
              onBudgetChange={optimizer.actions.setBudget}
              onTraderChange={optimizer.actions.setTrader}
              onAllTradersChange={optimizer.actions.setAllTraders}
              busy={optimizer.busy}
              onOptimize={optimizer.actions.runOptimize}
              copyState={linkCopy.status}
              onCopyLink={handleCopyLink}
              optError={
                optimizer.optError
                  ? t(optimizer.optError.key, optimizer.optError.vars)
                  : null
              }
            />
          </div>
        </aside>

        <div className="min-w-0 bg-canvas">
          <BuildSheet
            form={optimizer.form}
            weapons={catalog.weapons}
            loadingCatalog={catalog.loading}
            result={optimizer.result}
            selected={optimizer.selected}
            onSelectWeapon={optimizer.actions.selectWeapon}
            busy={optimizer.busy}
            copyListState={listCopy.status}
            onCopyList={handleCopyList}
          />
        </div>
      </main>

      <FeedbackDialog
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        weaponName={optimizer.selected?.name}
      />
    </div>
  );
}
