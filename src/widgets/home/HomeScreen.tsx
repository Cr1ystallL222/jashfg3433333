/**
 * Новая главная (как в оригинале): тулбар-фильтры, хиро-карусель +
 * боковые рейтинги, Trending Tokens, Featured Collections.
 *
 * Server (page.tsx) грузит коллекции/токены, весь интерактив
 * (пилюли, табы, карусель) — здесь, без перезагрузок.
 */
"use client";

import { useMemo, useState } from "react";
import { CollectionCard } from "@/entities/collection/ui/CollectionCard";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection, Timeframe } from "@/entities/collection/types";
import type { Token } from "@/entities/token/types";
import { HomeToolbar, type AssetTab, type ChainFilter, type HomeCat } from "./HomeToolbar";
import { HeroCarousel } from "./HeroCarousel";
import { RankingsPanel } from "./RankingsPanel";
import { TokensGrid } from "./TokensGrid";
import styles from "./HomeScreen.module.css";

export function HomeScreen({
  collections,
  tokens,
  heroSlides = [],
}: {
  collections: Collection[];
  tokens: Token[];
  /** Закреплённые слайды героя (с сервера); пусто — топ по объёму как раньше */
  heroSlides?: Collection[];
}) {
  const { t } = useLanguage();
  const [cat, setCat] = useState<HomeCat>("all");
  const [chain, setChain] = useState<ChainFilter>("all");
  const [asset, setAsset] = useState<AssetTab>("nfts");
  const [timeframe, setTimeframe] = useState<Timeframe>("1d");

  const tfFactor: Record<Timeframe, number> = {
    "30d": 4.2,
    "7d": 1,
    "1d": 0.18,
    "1h": 0.03,
    "15m": 0.008,
    "5m": 0.0025,
    "1m": 0.0005,
  };
  const tokenChangeForTf = (tk: Token, tf: Timeframe): number => {
    if (tf === "1h") return tk.change1h ?? tk.change * 0.12;
    if (tf === "30d") return tk.change30d ?? tk.change * 2.2;
    if (tf === "7d") return tk.change;
    if (tf === "1d") return tk.change1d ?? tk.change;
    // 15m/5m/1m — доля от часового
    const base = tk.change1h ?? tk.change * 0.12;
    return base * (tfFactor[tf] / tfFactor["1h"]);
  };
  const collectionChangeForTf = (c: Collection, tf: Timeframe): number => c.change * (tfFactor[tf] ?? 1);

  const filtered = useMemo(
    () => (cat === "all" ? collections : collections.filter((c) => c.category === cat)),
    [collections, cat],
  );
  const byVolume = useMemo(() => {
    const sorted = [...filtered].sort((a, b) => {
      if (timeframe === "30d" || timeframe === "7d" || timeframe === "1d") {
        return collectionChangeForTf(b, timeframe) - collectionChangeForTf(a, timeframe);
      }
      return b.volume - a.volume;
    });
    return sorted;
  }, [filtered, timeframe]);
  const visibleTokens = useMemo(() => {
    const base = (chain === "all" ? tokens : tokens.filter((tk) => tk.chain === chain)).filter((tk) => !!tk.imageUrl);
    return [...base].sort((a, b) => tokenChangeForTf(b, timeframe) - tokenChangeForTf(a, timeframe));
  }, [tokens, chain, timeframe]);
  const featured = useMemo(() => {
    // Страховка: баннеры хиро (детали коллекций) подливаем в витрину по slug —
    // тренд-выдача баннеры часто не привозит, а хиро их уже видела
    const heroBanner = new Map(heroSlides.map((h) => [h.slug, h.bannerUrl] as const));
    const pool = collections
      .filter((c) => c.category === "notable" || c.category === "top")
      .map((c) => {
        const hb = heroBanner.get(c.slug);
        return !c.bannerUrl && hb ? { ...c, bannerUrl: hb } : c;
      });
    // В подборку — сначала с живыми баннерами (безбаннерные уезжают вниз)
    const withBanner = pool.filter((c) => c.bannerUrl);
    const without = pool.filter((c) => !c.bannerUrl);
    return [...withBanner, ...without].slice(0, 8);
  }, [collections, heroSlides]);

  return (
    <div className={styles.page}>
      <HomeToolbar
        cat={cat}
        onCat={setCat}
        chain={chain}
        onChain={setChain}
        asset={asset}
        onAsset={setAsset}
        timeframe={timeframe}
        onTimeframe={setTimeframe}
      />
      <div className={styles.main}>
        <div className={styles.feed}>
          <HeroCarousel items={heroSlides.length > 0 ? heroSlides : byVolume.slice(0, 5)} />
          <TokensGrid tokens={visibleTokens.slice(0, 12)} />
        </div>
        <aside className={styles.side}>
          <RankingsPanel
            asset={asset}
            collections={byVolume.slice(0, 12)}
            tokens={visibleTokens}
            timeframe={timeframe}
          />
        </aside>
      </div>
      <section aria-label={t("home.featuredTitle")}>
        <h2 className={styles.secTitle}>{t("home.featuredTitle")}</h2>
        <p className={styles.secSub}>{t("home.featuredSub")}</p>
        <div className={styles.featuredGrid}>
          {featured.map((c) => (
            <CollectionCard key={c.slug} item={c} />
          ))}
        </div>
      </section>
    </div>
  );
}
