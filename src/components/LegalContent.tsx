"use client";

import Link from "next/link";
import {
  GITHUB_ISSUES_URL,
  GITHUB_REPO,
  JSON_TARKOV_DEV,
  KOFI_URL,
  TARKOV_DEV,
} from "@/lib/site";
import { useI18n } from "./I18nProvider";
import { LanguageToggle } from "./LanguageToggle";

export function LegalContent() {
  const { t } = useI18n();

  return (
    <article className="mx-auto flex w-full max-w-[65ch] flex-1 flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-8 items-center text-sm font-medium text-ink-secondary underline-offset-4 transition-colors hover:text-brass hover:underline"
        >
          {t("legalBack")}
        </Link>
        <LanguageToggle />
      </div>

      <header className="flex flex-col gap-1 border-b border-border pb-5">
        <p className="text-xs font-semibold text-brass">{t("legalKicker")}</p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink-primary">
          {t("legalTitle")}
        </h1>
      </header>

      <section className="flex flex-col gap-3 border-b border-border pb-6">
        <h2 className="text-base font-semibold text-ink-primary">
          {t("legalDisclaimer")}
        </h2>
        <p className="text-sm leading-6 text-ink-primary">
          {t("legalDisclaimerP1")}
        </p>
        <p className="text-sm leading-6 text-ink-secondary">
          {t("legalDisclaimerP2")}
        </p>
      </section>

      <section className="flex flex-col gap-3 border-b border-border pb-6">
        <h2 className="text-base font-semibold text-ink-primary">
          {t("legalData")}
        </h2>
        <p className="text-sm leading-6 text-ink-primary">
          {t("legalDataP1Before")}{" "}
          <a
            href={TARKOV_DEV}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            tarkov.dev
          </a>{" "}
          {t("legalDataP1Via")}{" "}
          <a
            href={JSON_TARKOV_DEV}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            json.tarkov.dev
          </a>
          {t("legalDataP1After")}
        </p>
      </section>

      <section className="flex flex-col gap-3 border-b border-border pb-6">
        <h2 className="text-base font-semibold text-ink-primary">
          {t("legalPrivacy")}
        </h2>
        <p className="text-sm leading-6 text-ink-primary">
          {t("legalPrivacyP1")}
        </p>
        <p className="text-sm leading-6 text-ink-secondary">
          {t("legalPrivacyP2")}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-ink-primary">
          {t("legalPublisher")}
        </h2>
        <p className="text-sm leading-6 text-ink-primary">
          {t("legalPublisherP1Before")}{" "}
          <a
            href={`https://github.com/${GITHUB_REPO}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            {GITHUB_REPO}
          </a>
          {t("legalPublisherP1Contact")}{" "}
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            {t("legalPublisherP1Issues")}
          </a>
          .
        </p>
        <p className="text-sm leading-6 text-ink-secondary">
          {t("legalHost")}{" "}
          <a
            href="https://vercel.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            Vercel Inc.
          </a>
          {t("legalHostAddress")}
        </p>
        <p className="text-sm leading-6 text-ink-secondary">
          {t("legalKofiBefore")}{" "}
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brass underline underline-offset-4 hover:text-brass-hover"
          >
            Ko-fi
          </a>{" "}
          {t("legalKofiAfter")}
        </p>
      </section>
    </article>
  );
}
