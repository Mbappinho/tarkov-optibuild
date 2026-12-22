"use client";

import { useMemo } from "react";
import type { ClipboardStatus } from "@/hooks/useClipboardFeedback";
import type { BuildPart } from "@/lib/optimizer/optimize";
import { shoppingList } from "@/lib/optimizer/shopping";
import { VENDOR_UNAVAILABLE } from "@/lib/optimizer/types";
import { useI18n } from "./I18nProvider";
import { Panel } from "./hud";
import { CheckIcon, CopyIcon } from "./icons";

export function ShoppingListSection({
  parts,
  costRub,
  copyListState,
  onCopyList,
  formatRub,
}: {
  parts: BuildPart[];
  costRub: number;
  copyListState: ClipboardStatus;
  onCopyList: () => void;
  formatRub: (value: number) => string;
}) {
  const { t } = useI18n();
  const groups = useMemo(() => shoppingList(parts), [parts]);

  return (
    <Panel
      title={t("shoppingList")}
      className="border-b-0"
      action={
        <button
          type="button"
          onClick={onCopyList}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-surface-raised px-3 py-1.5 text-xs font-semibold text-ink-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-ink-primary"
        >
          {copyListState === "ok" ? (
            <CheckIcon className="h-3.5 w-3.5 text-sage" />
          ) : (
            <CopyIcon className="h-3.5 w-3.5" />
          )}
          <span>
            {copyListState === "ok"
              ? t("listCopied")
              : copyListState === "err"
                ? t("copyFailed")
                : t("copyList")}
          </span>
        </button>
      }
      bodyClassName="gap-5"
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {groups.map((group) => (
          <div
            key={group.vendor}
            className="flex flex-col gap-2 border-t border-border pt-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-brass">
                {group.vendor === VENDOR_UNAVAILABLE
                  ? t("unavailable")
                  : group.vendor}
              </h3>
              <span className="tabular font-mono text-xs font-semibold text-ink-secondary">
                {formatRub(group.totalRub)}
              </span>
            </div>
            <ul className="flex flex-col gap-1">
              {group.lines.map((line) => (
                <li
                  key={`${group.vendor}-${line.slotId}-${line.itemId}`}
                  className="flex items-baseline justify-between gap-3 text-sm"
                >
                  <span className="min-w-0 truncate text-ink-primary">
                    {line.shortName}{" "}
                    <span className="text-xs text-ink-muted">
                      ({line.slotName})
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-mono text-xs text-ink-secondary">
                    {formatRub(line.priceRub)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
        <span className="text-sm font-semibold text-ink-secondary">
          {t("total")}
        </span>
        <span className="tabular font-mono text-xl font-semibold text-ink-primary">
          {formatRub(costRub)}
        </span>
      </div>
    </Panel>
  );
}
