"use client";

import type { BuildPart } from "@/lib/optimizer/optimize";
import { factorToPercent } from "@/lib/optimizer/scoring";
import {
  VENDOR_FLEA,
  VENDOR_LOOT,
  VENDOR_UNAVAILABLE,
} from "@/lib/optimizer/types";
import { useI18n } from "./I18nProvider";
import { Panel, Tag, type Tone } from "./hud";

function signed(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

function vendorTone(vendor: string): Tone {
  if (vendor === VENDOR_FLEA) return "sage";
  if (vendor === VENDOR_LOOT || vendor === VENDOR_UNAVAILABLE) return "neutral";
  return "brass";
}

function displayVendor(vendor: string, unavailable: string): string {
  return vendor === VENDOR_UNAVAILABLE ? unavailable : vendor;
}

export function BuildPartsList({
  parts,
  highlightedSlotId,
  onSelectSlot,
  formatRub,
}: {
  parts: BuildPart[];
  highlightedSlotId: string | null;
  onSelectSlot: (slotId: string | null) => void;
  formatRub: (value: number) => string;
}) {
  const { t, numberLocale } = useI18n();

  return (
    <Panel
      title={t("partsLabel")}
      action={
        <span className="tabular font-mono text-xs text-ink-muted">
          {parts.length}
        </span>
      }
      bodyClassName="px-0 pb-0 sm:px-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-y border-border bg-recessed text-xs font-semibold text-ink-secondary">
              <th scope="col" className="px-4 py-2.5 sm:px-6">
                {t("colPart")}
              </th>
              <th scope="col" className="hidden px-3 py-2.5 lg:table-cell">
                {t("colSlot")}
              </th>
              <th
                scope="col"
                className="hidden px-3 py-2.5 text-right md:table-cell"
              >
                {t("colRecoil")}
              </th>
              <th
                scope="col"
                className="hidden px-3 py-2.5 text-right md:table-cell"
              >
                {t("colErgo")}
              </th>
              <th
                scope="col"
                className="hidden px-3 py-2.5 text-right xl:table-cell"
              >
                {t("colWeight")}
              </th>
              <th
                scope="col"
                className="hidden px-3 py-2.5 text-right xl:table-cell"
              >
                {t("colThermal")}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right">
                {t("colSource")}
              </th>
              <th scope="col" className="px-4 py-2.5 text-right sm:px-6">
                {t("colPrice")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {parts.map((part) => {
              const active = highlightedSlotId === part.slotId;
              const heatPct =
                part.heatFactor !== 1 ? factorToPercent(part.heatFactor) : null;
              const coolPct =
                part.coolingFactor !== 1
                  ? factorToPercent(part.coolingFactor)
                  : null;
              const thermalText = [
                heatPct !== null
                  ? `${t("partHeatShort")} ${signed(heatPct)}%`
                  : null,
                coolPct !== null
                  ? `${t("partCoolShort")} ${signed(coolPct)}%`
                  : null,
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <tr
                  id={`part-${part.slotId}`}
                  key={`${part.slotId}-${part.itemId}`}
                  className={`transition-colors ${
                    active ? "bg-brass-soft" : "hover:bg-surface-raised"
                  }`}
                >
                  <td className="px-4 py-2 sm:px-6">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelectSlot(active ? null : part.slotId)}
                      className="flex min-h-10 min-w-0 w-full items-center gap-3 text-left"
                    >
                      <span className="weapon-plate flex h-9 w-9 shrink-0 items-center justify-center rounded-sm p-0.5">
                        {part.iconLink ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={part.iconLink}
                            width={32}
                            height={32}
                            alt=""
                            className="h-8 w-8 object-contain"
                          />
                        ) : null}
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span
                          className={`truncate font-medium ${
                            active ? "text-brass" : "text-ink-primary"
                          }`}
                        >
                          {part.shortName}
                        </span>
                        <span className="truncate font-mono text-xs text-ink-muted lg:hidden">
                          {part.slotName}
                        </span>
                      </span>
                    </button>
                  </td>
                  <td className="hidden px-3 py-2 font-mono text-xs text-ink-muted lg:table-cell">
                    {part.slotName}
                  </td>
                  <td
                    className={`tabular hidden px-3 py-2 text-right font-mono text-xs md:table-cell ${
                      part.recoilModifier < 0
                        ? "text-sage"
                        : part.recoilModifier > 0
                          ? "text-rust"
                          : "text-ink-muted"
                    }`}
                  >
                    {part.recoilModifier === 0
                      ? "0"
                      : signed(part.recoilModifier)}
                  </td>
                  <td
                    className={`tabular hidden px-3 py-2 text-right font-mono text-xs md:table-cell ${
                      part.ergonomicsModifier > 0
                        ? "text-sage"
                        : part.ergonomicsModifier < 0
                          ? "text-rust"
                          : "text-ink-muted"
                    }`}
                  >
                    {part.ergonomicsModifier === 0
                      ? "0"
                      : signed(part.ergonomicsModifier)}
                  </td>
                  <td className="tabular hidden px-3 py-2 text-right font-mono text-xs text-ink-secondary xl:table-cell">
                    {part.weight.toLocaleString(numberLocale, {
                      maximumFractionDigits: 2,
                    })}{" "}
                    kg
                  </td>
                  <td className="tabular hidden px-3 py-2 text-right font-mono text-xs text-ink-secondary xl:table-cell">
                    {thermalText || "0"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Tag tone={vendorTone(part.vendor)}>
                      {displayVendor(part.vendor, t("unavailable"))}
                    </Tag>
                  </td>
                  <td className="tabular px-4 py-2 text-right font-mono text-xs text-ink-primary sm:px-6 whitespace-nowrap">
                    {formatRub(part.priceRub)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
