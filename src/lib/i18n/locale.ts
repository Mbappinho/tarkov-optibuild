export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const LOCALE_STORAGE_KEY = "optibuild-lang";

export function parseLocale(value: unknown): Locale {
  return value === "fr" ? "fr" : "en";
}

export function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "en";
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return stored === "fr" || stored === "en" ? stored : "en";
  } catch {
    return "en";
  }
}

export function writeStoredLocale(locale: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors (private mode, disabled storage, quota).
  }
}
