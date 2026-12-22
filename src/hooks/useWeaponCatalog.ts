"use client";

import { useCallback, useEffect, useState } from "react";
import { isI18nError, mapApiError, type I18nError } from "@/lib/i18n/api-error";
import type { Locale } from "@/lib/i18n/locale";
import type { WeaponSummary } from "@/lib/tarkov/types";

export type CatalogMeta = {
  items: number;
  fetchedAt: string;
};

type CatalogState = {
  loadedLocale: Locale | null;
  weapons: WeaponSummary[];
  meta: CatalogMeta | null;
  error: I18nError | null;
};

export function useWeaponCatalog(locale: Locale, ready: boolean) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<CatalogState>({
    loadedLocale: null,
    weapons: [],
    meta: null,
    error: null,
  });

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();

    fetch(`/api/weapons?lang=${locale}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          retryAfterSec?: number;
          weapons?: WeaponSummary[];
          meta?: CatalogMeta;
        } | null;
        if (!response.ok) {
          throw payload?.error ? mapApiError(payload) : { key: "errNetwork" };
        }
        if (!payload?.weapons || !payload?.meta) throw { key: "errNetwork" };
        if (controller.signal.aborted) return;
        setState({
          loadedLocale: locale,
          weapons: payload.weapons,
          meta: payload.meta,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          ...current,
          loadedLocale: locale,
          error: isI18nError(error) ? error : { key: "errNetwork" },
        }));
      });

    return () => {
      controller.abort();
    };
  }, [locale, ready, attempt]);

  const retry = useCallback(() => {
    setState((current) => ({ ...current, error: null }));
    setAttempt((current) => current + 1);
  }, []);

  const loading = !ready || (state.weapons.length === 0 && !state.error);
  return {
    weapons: state.weapons,
    meta: state.meta,
    error: state.error,
    loading,
    retry,
  };
}
