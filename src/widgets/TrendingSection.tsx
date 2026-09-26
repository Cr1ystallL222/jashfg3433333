/**
 * Секция «В тренде» (главная витрина оригинала).
 *
 * - Табы типа: NFTs / Tokens (tokens — заглушка под будущий entity).
 * - Табы таймфрейма: 30d...1m.
 * - Таблица топ-10 по объёму.
 *
 * Интерактив — клиентский (`useState`), данные — проп `items`,
 * загруженные серверным компонентом страницы. Так таблица
 * рендерится сразу (SEO), а фильтры работают без перезагрузки.
 */
"use client";

import { useMemo, useState } from "react";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { Tabs } from "@/shared/ui/Tabs";
import { TimeframeTabs } from "@/features/timeframe/TimeframeTabs";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { CollectionTable } from "./CollectionTable";
import type { Collection, Timeframe } from "@/entities/collection/types";
import styles from "./TrendingSection.module.css";

type AssetTab = "nfts" | "tokens";

export function TrendingSection({ items }: { items: Collection[] }) {
  const { t } = useLanguage();
  const [asset, setAsset] = useState<AssetTab>("nfts");
  const [timeframe, setTimeframe] = useState<Timeframe>("1d");

  const visible = useMemo(() => {
    if (asset === "tokens") return [];
    // таймфрейм реально меняет порядок — разные метрики на разный tf
    if (timeframe === "30d" || timeframe === "7d") return [...items].sort((a, b) => b.change - a.change).slice(0, 10);
    if (timeframe === "1d") return [...items].sort((a, b) => b.volume - a.volume).slice(0, 10);
    if (timeframe === "1h") return [...items].sort((a, b) => b.floor - a.floor).slice(0, 10);
    return [...items].sort((a, b) => a.slug.localeCompare(b.slug)).slice(0, 10);
  }, [items, asset, timeframe]);

  return (
    <section className={styles.section} aria-label={t("trending.title")}>
      <SectionHeader
        title={t("trending.title")}
        subtitle={`${t("trending.sub")} · ${t("trending.timeframe")} ${timeframe}`}
        action={
          <>
            <Tabs
              value={asset}
              onChange={setAsset}
              options={[
                { value: "nfts", label: t("trending.nfts") },
                { value: "tokens", label: t("trending.tokens") },
              ]}
            />
            <TimeframeTabs value={timeframe} onChange={setTimeframe} />
          </>
        }
      />
      {asset === "tokens" ? (
        <p className={styles.placeholder}>{t("trending.tokensSoon")}</p>
      ) : (
        <CollectionTable items={visible} />
      )}
    </section>
  );
}
