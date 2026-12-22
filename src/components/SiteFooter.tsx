"use client";

import Link from "next/link";
import { KOFI_URL, TARKOV_DEV } from "@/lib/site";
import { useI18n } from "./I18nProvider";

export function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer className="mt-auto border-t border-border bg-canvas">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-2 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="leading-5">
            {t("footerDisclaimer")}{" "}
            <a
              href={TARKOV_DEV}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink-secondary underline underline-offset-4 transition-colors hover:text-brass"
            >
              tarkov.dev
            </a>
          </p>
          <Link
            href="/legal"
            className="inline-flex min-h-8 items-center text-ink-secondary underline-offset-4 transition-colors hover:text-brass hover:underline"
          >
            {t("footerLegal")}
          </Link>
        </div>
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-8 items-center text-brass underline-offset-4 transition-colors hover:text-brass-hover hover:underline"
        >
          {t("footerKofi")}
        </a>
      </div>
    </footer>
  );
}
