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
import { ChainIcon } from "@/shared/ui/ChainIcon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import type { Chain } from "@/entities/token/types";
import styles from "./HomeToolbar.module.css";

export type HomeCat = "all" | "gaming" | "art" | "pfp" | "cards";
export type AssetTab = "nfts" | "tokens";
export type ChainFilter = Chain | "all";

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
}

export function HomeToolbar({ cat, onCat, chain, onChain }: Props) {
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
            title={c}
            className={cn(styles.pill, styles.chainPill, chain === c && styles.active)}
            onClick={() => onChain(chain === c ? "all" : c)}
          >
            <ChainIcon chain={c} size={22} />
          </button>
        ))}
      </div>

    </div>
  );
}
