"use client";

import { useMemo, useState } from "react";
import {
  flattenModdingSlots,
  slotBoardLabel,
  type ModdingSlot,
} from "@/lib/optimizer/modding";
import { useI18n } from "./I18nProvider";
import { Panel, SegmentedControl } from "./hud";

type SlotFilter = "all" | "installed";

export function ModdingBoard({
  tree,
  highlightedSlotId,
  onSelectSlot,
}: {
  tree: ModdingSlot[];
  highlightedSlotId: string | null;
  onSelectSlot: (slotId: string | null) => void;
}) {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<SlotFilter>("all");

  const allCells = useMemo(() => flattenModdingSlots(tree), [tree]);
  const installedCount = useMemo(
    () => allCells.filter((cell) => Boolean(cell.part)).length,
    [allCells],
  );
  const cells = useMemo(
    () =>
      filter === "installed"
        ? allCells.filter((cell) => Boolean(cell.part))
        : allCells,
    [allCells, filter],
  );

  if (allCells.length === 0) return null;

  return (
    <Panel
      title={t("modding")}
      action={
        <div className="w-48 sm:w-56">
          <SegmentedControl
            ariaLabel={t("modding")}
            compact
            segments={[
              {
                id: "all",
                label: t("moddingAllSlots", { count: allCells.length }),
              },
              {
                id: "installed",
                label: t("moddingInstalledOnly", { count: installedCount }),
              },
            ]}
            value={filter}
            onChange={(id) => setFilter(id as SlotFilter)}
          />
        </div>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
        {cells.map((cell) => {
          const filled = Boolean(cell.part);
          const active = highlightedSlotId === cell.slotId;
          const emptyRequired = cell.required && !filled;
          const label = slotBoardLabel(cell.slotNameId, cell.slotName, locale);
          const ariaLabel = cell.part
            ? `${cell.slotName}: ${cell.part.shortName}`
            : `${cell.slotName}`;

          return (
            <button
              key={cell.path}
              type="button"
              aria-label={ariaLabel}
              aria-pressed={active}
              disabled={!filled}
              onClick={() =>
                onSelectSlot(filled ? (active ? null : cell.slotId) : null)
              }
              className={`flex h-24 flex-col justify-between overflow-hidden rounded-md border p-1.5 text-left transition-colors ${
                active
                  ? "border-brass bg-brass-soft"
                  : emptyRequired
                    ? "border-rust/50 bg-rust-soft"
                    : filled
                      ? "weapon-plate hover:border-brass/60"
                      : "cursor-default border-dashed border-border-strong bg-recessed"
              }`}
            >
              <span
                className={`truncate font-mono text-[10px] font-semibold ${
                  active
                    ? "text-brass"
                    : emptyRequired
                      ? "text-rust"
                      : "text-ink-muted"
                }`}
              >
                {label}
              </span>

              <div className="flex min-h-0 flex-1 items-center justify-center py-0.5">
                {cell.part?.iconLink ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cell.part.iconLink}
                    width={44}
                    height={44}
                    alt=""
                    className="h-11 w-11 object-contain"
                  />
                ) : null}
              </div>

              <span
                className={`truncate text-center text-[11px] leading-tight font-medium ${
                  active
                    ? "text-ink-primary"
                    : filled
                      ? "text-ink-secondary"
                      : "text-ink-muted"
                }`}
              >
                {cell.part ? cell.part.shortName : cell.slotName}
              </span>
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
