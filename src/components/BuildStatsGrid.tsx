"use client";

import type { OptimizeResult } from "@/lib/optimizer/optimize";
import { useI18n } from "./I18nProvider";
import { StatBar } from "./hud";

const RECOIL_V_SCALE = 150;
const RECOIL_H_SCALE = 350;
const ERGO_SCALE = 100;
const WEIGHT_SCALE_KG = 8;

function signedDelta(value: number, suffix = ""): string {
  const rounded = Math.round(value * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded}${suffix}`;
}

export function BuildStatsGrid({ result }: { result: OptimizeResult }) {
  const { t, numberLocale } = useI18n();
  const vsStock = t("vsStock");

  return (
    <section className="border-b border-border">
      <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-6">
        <div className="bg-canvas">
          <StatBar
            label={t("recoilV")}
            value={String(result.recoilVertical)}
            delta={`${signedDelta(result.recoilModifierSum, "%")} ${vsStock}`}
            fraction={result.recoilVertical / RECOIL_V_SCALE}
            tone="rust"
          />
        </div>
        <div className="bg-canvas">
          <StatBar
            label={t("recoilH")}
            value={String(result.recoilHorizontal)}
            delta={`${signedDelta(result.recoilModifierSum, "%")} ${vsStock}`}
            fraction={result.recoilHorizontal / RECOIL_H_SCALE}
            tone="rust"
          />
        </div>
        <div className="bg-canvas">
          <StatBar
            label={t("ergo")}
            value={String(result.ergonomics)}
            delta={`${signedDelta(result.ergonomicsModifierSum)} ${vsStock}`}
            fraction={result.ergonomics / ERGO_SCALE}
            tone="sage"
          />
        </div>
        <div className="bg-canvas">
          <StatBar
            label={t("weight")}
            value={result.weightKg.toLocaleString(numberLocale, {
              maximumFractionDigits: 2,
            })}
            unit="kg"
            fraction={result.weightKg / WEIGHT_SCALE_KG}
            tone="brass"
          />
        </div>
        <div className="bg-canvas">
          <StatBar
            label={t("heat")}
            value={signedDelta(result.heatPercent, "%")}
            delta={vsStock}
            tone={result.heatPercent > 0 ? "rust" : "sage"}
          />
        </div>
        <div className="bg-canvas">
          <StatBar
            label={t("cooling")}
            value={signedDelta(result.coolingPercent, "%")}
            delta={vsStock}
            tone={result.coolingPercent > 0 ? "sage" : "neutral"}
          />
        </div>
      </dl>
    </section>
  );
}
