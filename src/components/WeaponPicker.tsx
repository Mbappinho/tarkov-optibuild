"use client";

import { useId, type RefObject } from "react";
import type { WeaponSummary } from "@/lib/tarkov/types";
import { useI18n } from "./I18nProvider";
import { Tag } from "./hud";
import { CloseIcon, SearchIcon } from "./icons";

export function WeaponPicker({
  inputRef,
  query,
  onQueryChange,
  weapons,
  totalCount,
  selected,
  onSelect,
  loading,
}: {
  inputRef?: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  weapons: WeaponSummary[];
  totalCount: number;
  selected: WeaponSummary | null;
  onSelect: (weapon: WeaponSummary) => void;
  loading: boolean;
}) {
  const { t } = useI18n();
  const searchId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={searchId}
          className="text-xs font-semibold text-ink-secondary"
        >
          {t("armory")}
        </label>
        {totalCount > 0 ? (
          <span className="tabular font-mono text-xs text-ink-muted">
            {t("weaponsMatching", { shown: weapons.length, total: totalCount })}
          </span>
        ) : null}
      </div>

      {selected ? (
        <div className="flex min-w-0 items-center gap-3 border-y border-border py-2.5">
          <div className="weapon-plate flex h-9 w-12 shrink-0 items-center justify-center rounded-sm p-1">
            {selected.iconLink ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selected.iconLink}
                width={40}
                height={28}
                alt=""
                className="h-full w-full object-contain"
              />
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-brass">
              {selected.shortName}
            </p>
            <p className="truncate text-xs text-ink-muted">{selected.name}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {selected.hasStdMagazine ? <Tag>~30</Tag> : null}
            {selected.hasDrumMagazine ? <Tag tone="brass">~60</Tag> : null}
          </div>
        </div>
      ) : null}

      <div className="relative flex min-w-0 items-center">
        <SearchIcon className="pointer-events-none absolute left-2.5 h-4 w-4 text-ink-muted" />
        <input
          id={searchId}
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("searchPlaceholder")}
          className="min-h-10 min-w-0 w-full rounded-md border border-border bg-recessed py-1.5 pr-9 pl-8 font-mono text-base text-ink-primary transition-colors outline-none placeholder:text-ink-muted focus:border-brass sm:text-sm"
        />
        {query ? (
          <button
            type="button"
            aria-label={t("clearSearch")}
            onClick={() => onQueryChange("")}
            className="absolute right-1 inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 hidden rounded-sm border border-border px-1.5 py-0.5 font-mono text-[10px] text-ink-muted sm:inline-block"
          >
            /
          </kbd>
        )}
      </div>

      <div className="workbench-scroll max-h-[200px] min-w-0 overflow-x-hidden overflow-y-auto border-t border-border pt-1 lg:max-h-[200px]">
        <ul className="flex min-w-0 flex-col divide-y divide-border/60">
          {weapons.map((weapon) => {
            const active = weapon.id === selected?.id;
            return (
              <li key={weapon.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelect(weapon)}
                  aria-pressed={active}
                  className={`flex min-h-11 min-w-0 w-full items-center gap-2.5 px-2 py-1.5 text-left transition-colors ${
                    active
                      ? "bg-brass-soft text-ink-primary"
                      : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                  }`}
                >
                  <span className="weapon-plate flex h-7 w-10 shrink-0 items-center justify-center rounded-sm p-0.5">
                    {weapon.iconLink ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={weapon.iconLink}
                        width={36}
                        height={24}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    ) : null}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={`truncate text-sm leading-tight font-semibold ${
                        active ? "text-brass" : "text-ink-primary"
                      }`}
                    >
                      {weapon.shortName}
                    </span>
                    <span className="truncate text-xs leading-tight text-ink-muted">
                      {weapon.name}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {loading ? (
          <div className="flex flex-col gap-1.5 py-2">
            <div className="animate-skeleton motion-reduce:animate-none h-10 rounded-sm bg-surface-raised" />
            <div className="animate-skeleton motion-reduce:animate-none h-10 rounded-sm bg-surface-raised" />
            <div className="animate-skeleton motion-reduce:animate-none h-10 rounded-sm bg-surface-raised" />
            <p className="pt-1 text-center font-mono text-xs text-ink-muted">
              {t("loadingCatalog")}
            </p>
          </div>
        ) : null}
        {!loading && weapons.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-ink-muted">
            {t("noWeapons")}
          </p>
        ) : null}
      </div>
    </div>
  );
}
