"use client";

import type { Locale } from "@/lib/i18n/locale";
import { useI18n } from "./I18nProvider";

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();
  const options: { id: Locale; label: string }[] = [
    { id: "en", label: t("langEn") },
    { id: "fr", label: t("langFr") },
  ];

  return (
    <div
      role="group"
      aria-label={t("langAria")}
      className="inline-flex items-center rounded-md border border-border bg-recessed p-0.5"
    >
      {options.map((option) => {
        const active = locale === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => setLocale(option.id)}
            className={`min-h-7 min-w-8 rounded-sm px-2 py-0.5 font-mono text-xs font-semibold transition-colors ${
              active
                ? "bg-surface-raised text-brass"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
