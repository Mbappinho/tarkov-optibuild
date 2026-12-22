"use client";

import Link from "next/link";
import { KOFI_URL } from "@/lib/site";
import { useI18n } from "./I18nProvider";
import { LanguageToggle } from "./LanguageToggle";
import { BrandMark } from "./icons";

export function TopBar({
  weaponsCount,
  itemsCount,
  fetchedAt,
  onFeedback,
}: {
  weaponsCount: number;
  itemsCount: number | null;
  fetchedAt: string | null;
  onFeedback: () => void;
}) {
  const { t, numberLocale } = useI18n();
  const dataAge = fetchedAt
    ? new Date(fetchedAt).toLocaleString(numberLocale, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-canvas/95">
      <div className="mx-auto flex h-12 w-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex min-h-8 items-center gap-2 text-ink-primary transition-colors hover:text-white"
          >
            <BrandMark className="h-5 w-5 text-brass" />
            <span className="text-base font-semibold tracking-tight">
              Optibuild
            </span>
          </Link>
          <LanguageToggle />
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {weaponsCount > 0 ? (
            <p className="tabular hidden items-center gap-3 font-mono text-xs text-ink-muted md:flex">
              <span>
                {weaponsCount.toLocaleString(numberLocale)} {t("weapons")}
              </span>
              {itemsCount ? (
                <span className="hidden lg:inline">
                  {itemsCount.toLocaleString(numberLocale)} {t("partsMeta")}
                </span>
              ) : null}
              {dataAge ? (
                <span className="hidden xl:inline">
                  {t("data")} {dataAge}
                </span>
              ) : null}
            </p>
          ) : null}

          <button
            type="button"
            onClick={onFeedback}
            className="inline-flex min-h-8 items-center rounded-md px-2.5 py-1 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-raised hover:text-ink-primary"
          >
            {t("feedback")}
          </button>
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center rounded-md bg-brass-soft px-2.5 py-1 text-xs font-semibold text-brass transition-colors hover:bg-brass hover:text-brass-ink"
          >
            {t("kofi")}
          </a>
        </div>
      </div>
    </header>
  );
}
