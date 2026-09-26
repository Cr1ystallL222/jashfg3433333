/**
 * Тулбар главной (как в оригинале): пилюли категорий слева, сетей
 * по центру, справа — переключатель NFTs/Tokens и таймфрейм.
 *
 * Глупый: состояние живёт в HomeScreen, сюда едут value + onChange.
 * На мобайле группы скроллятся горизонтально.
 */
"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { TimeframeTabs } from "@/features/timeframe/TimeframeTabs";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import type { Chain } from "@/entities/token/types";
import type { Timeframe } from "@/entities/collection/types";
import styles from "./HomeToolbar.module.css";

export type HomeCat = "all" | "gaming" | "art" | "pfp" | "cards";
export type AssetTab = "nfts" | "tokens";
export type ChainFilter = Chain | "all";

/** Цвета точек сетей (ETH/SOL/BASE/POL/ARB — как в поиске) */
const CHAIN_COLORS: Record<Chain, string> = {
  ethereum: "#627eea",
  solana: "#9945ff",
  base: "#0052ff",
  polygon: "#8247e5",
  arbitrum: "#28a0f0",
  optimism: "#ff0420",
  avalanche: "#e84142",
  bnb: "#f0b90b",
};

const CHAINS: Chain[] = [
  "ethereum",
  "solana",
  "base",
  "polygon",
  "arbitrum",
  "optimism",
  "avalanche",
  "bnb",
];

interface Props {
  cat: HomeCat;
  onCat: (c: HomeCat) => void;
  chain: ChainFilter;
  onChain: (c: ChainFilter) => void;
  asset: AssetTab;
  onAsset: (a: AssetTab) => void;
  timeframe: Timeframe;
  onTimeframe: (t: Timeframe) => void;
}

export function HomeToolbar({ cat, onCat, chain, onChain, asset, onAsset, timeframe, onTimeframe }: Props) {
  const { t } = useLanguage();
  const cats: Array<{ value: HomeCat; label: string; icon?: IconName }> = [
    { value: "all", label: t("home.all") },
    { value: "gaming", label: t("home.gaming"), icon: "gamepad" },
    { value: "art", label: t("home.art"), icon: "brush" },
    { value: "pfp", label: t("home.pfps"), icon: "users" },
    { value: "cards", label: t("home.cards"), icon: "gem" },
  ];
  return (
    <div className={styles.bar}>
      <div className={styles.group} role="group" aria-label="categories">
        {cats.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={cat === c.value}
            className={cn(styles.pill, cat === c.value && styles.active)}
            onClick={() => onCat(c.value)}
          >
            {c.icon ? <Icon name={c.icon} size={16} /> : null}
            {c.label}
          </button>
        ))}
        <Link href="/collections" className={styles.pill}>
          {t("home.more")}
        </Link>
      </div>

      <div className={styles.group} role="group" aria-label="chains">
        <button
          type="button"
          aria-pressed={chain === "all"}
          className={cn(styles.pill, chain === "all" && styles.active)}
          onClick={() => onChain("all")}
        >
          {t("home.allChains")}
        </button>
        {CHAINS.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={chain === c}
            aria-label={c}
            className={cn(styles.pill, styles.chainPill, chain === c && styles.active)}
            onClick={() => onChain(chain === c ? "all" : c)}
          >
            <span className={styles.dot} style={{ background: CHAIN_COLORS[c] }} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className={styles.group} role="group" aria-label="assets">
        <button
          type="button"
          aria-pressed={asset === "nfts"}
          className={cn(styles.pill, asset === "nfts" && styles.active)}
          onClick={() => onAsset("nfts")}
        >
          {t("home.nfts")}
        </button>
        <button
          type="button"
          aria-pressed={asset === "tokens"}
          className={cn(styles.pill, asset === "tokens" && styles.active)}
          onClick={() => onAsset("tokens")}
        >
          {t("home.tokens")}
        </button>
        <TimeframeTabs value={timeframe} onChange={onTimeframe} />
      </div>
    </div>
  );
}
