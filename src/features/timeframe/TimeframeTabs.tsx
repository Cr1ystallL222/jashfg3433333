/**
 * Табы таймфрейма (30d/7d/1d/1h/15m/5m/1m) — обёртка над shared/ui/Tabs.
 *
 * Хранит допустимые значения в entities (TIMEFRAMES),
 * чтобы витрина и API использовали один enum.
 */
"use client";

import { Tabs } from "@/shared/ui/Tabs";
import { TIMEFRAMES, type Timeframe } from "@/entities/collection/types";
import { useLanguage } from "@/shared/i18n/LanguageProvider";

function localizeTf(tf: Timeframe, h: string, d: string, m: string): string {
  if (tf.endsWith("h")) return tf.slice(0, -1) + h;
  if (tf.endsWith("d")) return tf.slice(0, -1) + d;
  if (tf.endsWith("m")) return tf.slice(0, -1) + m;
  return tf;
}

export function TimeframeTabs({
  value,
  onChange,
}: {
  value: Timeframe;
  onChange: (v: Timeframe) => void;
}) {
  const { t } = useLanguage();
  const h = t("market.hourShort");
  const d = t("market.dayShort");
  const m = t("market.minShort");
  return (
    <Tabs
      value={value}
      onChange={onChange}
      options={TIMEFRAMES.map((tf) => ({ value: tf, label: localizeTf(tf, h, d, m) }))}
    />
  );
}
