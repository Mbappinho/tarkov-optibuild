"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { isI18nError, mapApiError, type I18nError } from "@/lib/i18n/api-error";
import type { Locale } from "@/lib/i18n/locale";
import type { OptimizeResult } from "@/lib/optimizer/optimize";
import type { SnapshotPart } from "@/lib/optimizer/types";
import {
  parseShareQuery,
  sanitizeBudgetDigits,
  serializeShareQuery,
  snapshotFromResult,
} from "@/lib/share/query";
import { defaultTraderLevels } from "@/lib/tarkov/defaults";
import {
  GUN_TRADERS,
  type MagazineClass,
  type Objective,
  type TraderLevels,
  type TraderName,
  type WeaponSummary,
} from "@/lib/tarkov/types";

export type OptimizerFormState = {
  weaponId: string;
  objective: Objective;
  requireSuppressor: boolean;
  magazineClass: MagazineClass;
  flea: boolean;
  includeQuestLocked: boolean;
  includeLoot: boolean;
  budgetInput: string;
  traders: TraderLevels;
  snapshotParts: SnapshotPart[];
};

type FormAction =
  | { type: "SELECT_WEAPON"; weapon: WeaponSummary }
  | { type: "SET_OBJECTIVE"; objective: Objective }
  | { type: "SET_REQUIRE_SUPPRESSOR"; value: boolean }
  | { type: "SET_MAGAZINE_CLASS"; value: MagazineClass }
  | { type: "SET_BUDGET"; value: string }
  | { type: "SET_FLEA"; value: boolean }
  | { type: "SET_QUEST_LOCKED"; value: boolean }
  | { type: "SET_LOOT"; value: boolean }
  | { type: "SET_TRADER"; trader: TraderName; level: number }
  | { type: "SET_ALL_TRADERS"; level: number }
  | { type: "SET_SNAPSHOT"; parts: SnapshotPart[] };

type BootInfo = {
  form: OptimizerFormState;
  hydrate: SnapshotPart[] | null;
  auto: boolean;
};

function bootFromSearch(searchParams: URLSearchParams): BootInfo {
  const parsed = parseShareQuery(searchParams);
  const snapshotParts = parsed.parts ?? [];
  return {
    form: {
      weaponId: parsed.weaponId ?? "",
      objective: parsed.objective ?? "balanced",
      requireSuppressor: Boolean(parsed.requireSuppressor),
      magazineClass: parsed.magazineClass ?? "std",
      flea: parsed.flea !== false,
      includeQuestLocked: Boolean(parsed.includeQuestLocked),
      includeLoot: parsed.includeLoot !== false,
      budgetInput: parsed.budget ?? "",
      traders: parsed.traders ?? defaultTraderLevels(),
      snapshotParts,
    },
    hydrate: snapshotParts.length > 0 ? snapshotParts : null,
    auto: Boolean(parsed.weaponId && snapshotParts.length === 0),
  };
}

function formReducer(
  state: OptimizerFormState,
  action: FormAction,
): OptimizerFormState {
  switch (action.type) {
    case "SELECT_WEAPON":
      return {
        ...state,
        weaponId: action.weapon.id,
        magazineClass: action.weapon.hasDrumMagazine ? state.magazineClass : "std",
        snapshotParts: [],
      };
    case "SET_OBJECTIVE":
      return { ...state, objective: action.objective, snapshotParts: [] };
    case "SET_REQUIRE_SUPPRESSOR":
      return { ...state, requireSuppressor: action.value, snapshotParts: [] };
    case "SET_MAGAZINE_CLASS":
      return { ...state, magazineClass: action.value, snapshotParts: [] };
    case "SET_BUDGET":
      return { ...state, budgetInput: action.value, snapshotParts: [] };
    // Price/availability filters preserve frozen snapshot parts for price recalculation.
    case "SET_FLEA":
      return { ...state, flea: action.value };
    case "SET_QUEST_LOCKED":
      return { ...state, includeQuestLocked: action.value };
    case "SET_LOOT":
      return { ...state, includeLoot: action.value };
    case "SET_TRADER":
      return {
        ...state,
        traders: { ...state.traders, [action.trader]: action.level },
      };
    case "SET_ALL_TRADERS": {
      const nextTraders = { ...state.traders };
      for (const trader of GUN_TRADERS) {
        nextTraders[trader] = action.level;
      }
      return { ...state, traders: nextTraders };
    }
    case "SET_SNAPSHOT":
      return { ...state, snapshotParts: action.parts };
  }
}

export function useBuildOptimizer(input: {
  initialSearch: string;
  pathname: string;
  locale: Locale;
  ready: boolean;
  weapons: WeaponSummary[];
}) {
  const { initialSearch, pathname, locale, ready, weapons } = input;
  const [boot] = useState(() => bootFromSearch(new URLSearchParams(initialSearch)));
  const [form, dispatch] = useReducer(formReducer, boot.form);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [optError, setOptError] = useState<I18nError | null>(null);

  const pendingAutoRef = useRef(boot.auto);
  const pendingHydrateRef = useRef<SnapshotPart[] | null>(boot.hydrate);
  const snapshotRef = useRef(form.snapshotParts);
  const prevLocaleRef = useRef<Locale | null>(null);
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    snapshotRef.current = form.snapshotParts;
  }, [form.snapshotParts]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selected = weapons.find((weapon) => weapon.id === form.weaponId) ?? null;
  const magazineClassForBuild: MagazineClass =
    selected && !selected.hasDrumMagazine && form.magazineClass === "drum"
      ? "std"
      : form.magazineClass;

  const effectiveForm: OptimizerFormState = {
    ...form,
    magazineClass: magazineClassForBuild,
  };

  useEffect(() => {
    if (!ready) return;
    const serialized = serializeShareQuery(
      {
        weaponId: form.weaponId,
        objective: form.objective,
        requireSuppressor: form.requireSuppressor,
        magazineClass: magazineClassForBuild,
        flea: form.flea,
        includeQuestLocked: form.includeQuestLocked,
        includeLoot: form.includeLoot,
        budget: form.budgetInput,
        traders: form.traders,
        parts: form.snapshotParts,
      },
      locale,
    );
    const next = serialized ? `${pathname}?${serialized}` : pathname;
    const current = `${window.location.pathname}${window.location.search}`;
    if (next !== current) {
      window.history.replaceState(null, "", next);
    }
  }, [
    form.budgetInput,
    form.flea,
    form.includeLoot,
    form.includeQuestLocked,
    form.objective,
    form.requireSuppressor,
    form.snapshotParts,
    form.traders,
    form.weaponId,
    locale,
    magazineClassForBuild,
    pathname,
    ready,
  ]);

  const requestBuild = useCallback(
    async (placed?: SnapshotPart[]) => {
      if (!form.weaponId) {
        setOptError({ key: "pickWeapon" });
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const requestId = ++requestIdRef.current;

      setBusy(true);
      setOptError(null);

      try {
        const budgetDigits = sanitizeBudgetDigits(form.budgetInput);
        const budget = budgetDigits ? Number(budgetDigits) : null;
        const response = await fetch("/api/optimize", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            weaponId: form.weaponId,
            objective: form.objective,
            flea: form.flea,
            budget: budget !== null && Number.isFinite(budget) && budget > 0 ? budget : null,
            includeQuestLocked: form.includeQuestLocked,
            includeLoot: form.includeLoot,
            requireSuppressor: form.requireSuppressor,
            magazineClass: magazineClassForBuild,
            traders: form.traders,
            parts: placed?.length ? placed : undefined,
            lang: locale,
          }),
        });
        const payload = (await response.json().catch(() => null)) as
          | OptimizeResult
          | { error?: string; retryAfterSec?: number }
          | null;
        if (requestId !== requestIdRef.current) return;
        if (!response.ok) {
          const errPayload = payload as {
            error?: string;
            retryAfterSec?: number;
          } | null;
          throw errPayload?.error
            ? mapApiError(errPayload)
            : { key: "errNetwork" };
        }
        if (!payload || !("parts" in payload)) throw { key: "errOptimize" };

        const optimized = payload as OptimizeResult;
        setResult(optimized);
        dispatch({
          type: "SET_SNAPSHOT",
          parts: snapshotFromResult(optimized.parts),
        });
        if (form.requireSuppressor && !optimized.hasSuppressor) {
          setOptError({ key: "noSuppressor" });
        }
      } catch (error: unknown) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setResult(null);
        setOptError(isI18nError(error) ? error : { key: "errGeneric" });
      } finally {
        if (requestId === requestIdRef.current) {
          setBusy(false);
        }
      }
    },
    [
      form.budgetInput,
      form.flea,
      form.includeLoot,
      form.includeQuestLocked,
      form.objective,
      form.requireSuppressor,
      form.traders,
      form.weaponId,
      locale,
      magazineClassForBuild,
    ],
  );

  // Re-hydrate frozen parts when switching UI language so part labels update.
  useEffect(() => {
    if (!ready) return;
    if (prevLocaleRef.current === null) {
      prevLocaleRef.current = locale;
      return;
    }
    if (prevLocaleRef.current === locale) return;
    prevLocaleRef.current = locale;
    const placed = snapshotRef.current;
    if (placed.length > 0) void requestBuild(placed);
  }, [locale, ready, requestBuild]);

  useEffect(() => {
    if (!ready || !form.weaponId || weapons.length === 0) return;
    if (pendingHydrateRef.current?.length) {
      const placed = pendingHydrateRef.current;
      pendingHydrateRef.current = null;
      void requestBuild(placed);
      return;
    }
    if (!pendingAutoRef.current) return;
    pendingAutoRef.current = false;
    void requestBuild();
  }, [form.weaponId, ready, requestBuild, weapons.length]);

  const selectWeapon = useCallback((weapon: WeaponSummary) => {
    abortRef.current?.abort();
    requestIdRef.current += 1;
    setBusy(false);
    setResult(null);
    setOptError(null);
    dispatch({ type: "SELECT_WEAPON", weapon });
  }, []);

  const shareUrl = useCallback(() => {
    const serialized = serializeShareQuery(
      {
        weaponId: form.weaponId,
        objective: form.objective,
        requireSuppressor: form.requireSuppressor,
        magazineClass: magazineClassForBuild,
        flea: form.flea,
        includeQuestLocked: form.includeQuestLocked,
        includeLoot: form.includeLoot,
        budget: form.budgetInput,
        traders: form.traders,
        parts: form.snapshotParts,
      },
      locale,
    );
    return `${window.location.origin}${pathname}${serialized ? `?${serialized}` : ""}`;
  }, [form, locale, magazineClassForBuild, pathname]);

  const actions = {
    selectWeapon,
    setObjective: (objective: Objective) =>
      dispatch({ type: "SET_OBJECTIVE", objective }),
    setMagazineClass: (value: MagazineClass) =>
      dispatch({ type: "SET_MAGAZINE_CLASS", value }),
    setRequireSuppressor: (value: boolean) =>
      dispatch({ type: "SET_REQUIRE_SUPPRESSOR", value }),
    setFlea: (value: boolean) => dispatch({ type: "SET_FLEA", value }),
    setQuestLocked: (value: boolean) =>
      dispatch({ type: "SET_QUEST_LOCKED", value }),
    setLoot: (value: boolean) => dispatch({ type: "SET_LOOT", value }),
    setBudget: (value: string) =>
      dispatch({ type: "SET_BUDGET", value: value.replace(/[^\d\s]/g, "") }),
    setTrader: (trader: TraderName, level: number) =>
      dispatch({ type: "SET_TRADER", trader, level }),
    setAllTraders: (level: number) =>
      dispatch({ type: "SET_ALL_TRADERS", level }),
    runOptimize: () => void requestBuild(),
  };

  return {
    form: effectiveForm,
    selected,
    busy,
    result,
    optError,
    shareUrl,
    actions,
  };
}
