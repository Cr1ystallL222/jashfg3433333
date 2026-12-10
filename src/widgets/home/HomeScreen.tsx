/**
 * Новая главная (как в оригинале): тулбар-фильтры, хиро-карусель +
 * боковые рейтинги, Trending Tokens, Featured Collections.
 *
 * Server (page.tsx) грузит коллекции/токены, весь интерактив
 * (пилюли, табы, карусель) — здесь, без перезагрузок.
 */
"use client";

import { useMemo, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection, Timeframe } from "@/entities/collection/types";
import type { Token } from "@/entities/token/types";
import { HomeToolbar, type AssetTab, type ChainFilter, type HomeCat } from "./HomeToolbar";
import { HeroCarousel } from "./HeroCarousel";
import { RankingsPanel, RankingsTopbar, type PanelView } from "./RankingsPanel";
import { TokensGrid } from "./TokensGrid";
import { CollectionStrip } from "./CollectionStrip";
import { TrendingCollections } from "./TrendingCollections";
import { Nft101 } from "./Nft101";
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
  const [panelView, setPanelView] = useState<PanelView>("list");
  const [panelWide, setPanelWide] = useState(false);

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
  const topVolume = useMemo(
    () => [...collections].sort((a, b) => b.volume - a.volume).slice(0, 8),
    [collections],
  );
  const topGainers = useMemo(
    () => [...collections].sort((a, b) => b.change - a.change).slice(0, 8),
    [collections],
  );
  const trendingNow = useMemo(
    () => [...collections].sort((a, b) => b.change - a.change).slice(0, 24),
    [collections],
  );

  return (
    <div className={styles.page}>
      {/* Верхний ряд: слева тулбар (категории+сети), справа пилюли
          NFTs/Tokens + таймфрейм — строго на одной линии */}
      <div className={cn(styles.topRow, panelWide && styles.wide)}>
        <HomeToolbar cat={cat} onCat={setCat} chain={chain} onChain={setChain} />
        <RankingsTopbar
          asset={asset}
          timeframe={timeframe}
          onAsset={setAsset}
          onTimeframe={setTimeframe}
          view={panelView}
          onView={setPanelView}
          wide={panelWide}
          onWide={setPanelWide}
        />
      </div>
      <div className={cn(styles.main, panelWide && styles.wide)}>
        <div className={styles.feed}>
          <HeroCarousel
            items={heroSlides.length >= 2 ? heroSlides : byVolume.slice(0, 5)}
          />
          <TokensGrid tokens={visibleTokens.slice(0, 12)} />
        </div>
        <aside className={styles.side}>
          <RankingsPanel
            asset={asset}
            collections={byVolume}
            tokens={visibleTokens}
            timeframe={timeframe}
            view={panelView}
          />
        </aside>
      </div>
      <CollectionStrip
        title={t("home.featuredTitle")}
        sub={t("home.featuredSub")}
        items={featured}
        mobileOrder={7}
      />
      <CollectionStrip
        title={t("home.volTitle")}
        sub={t("home.volSub")}
        items={topVolume}
        mobileOrder={8}
      />
      <TrendingCollections items={trendingNow} mobileOrder={9} />
      <CollectionStrip
        title={t("home.gainTitle")}
        sub={t("home.gainSub")}
        items={topGainers}
        mobileOrder={10}
      />
      <Nft101 />
    </div>
  );
}
