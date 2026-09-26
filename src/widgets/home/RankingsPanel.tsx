/**
 * Правая панель главной (как в оригинале): COLLECTION / FLOOR / CHANGE.
 *
 * Режимы: NFTs — топ коллекций по объёму, Tokens — топ токенов по mcap.
 * Строки-коллекции ведут на `/collection/[slug]`, токены — никуда
 * (страниц токенов пока нет, поэтому div, а не ссылка).
 */
"use client";

import Link from "next/link";
import { Avatar } from "@/shared/ui/Avatar";
import { Verified } from "@/shared/ui/Verified";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { formatMcapUsd } from "@/shared/lib/format";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection, Timeframe } from "@/entities/collection/types";
import type { Token } from "@/entities/token/types";
import type { AssetTab } from "./HomeToolbar";
import styles from "./RankingsPanel.module.css";

function TokenIcon({ token }: { token: Token }) {
  return (
    <span className={styles.tokenIcon} aria-hidden="true" style={{ overflow: "hidden" }}>
      <Avatar name={token.symbol || token.name} size={36} imageUrl={token.imageUrl} />
    </span>
  );
}

export function RankingsPanel({
  asset,
  collections,
  tokens,
  timeframe = "1d",
}: {
  asset: AssetTab;
  collections: Collection[];
  tokens: Token[];
  timeframe?: Timeframe;
}) {
  const { t } = useLanguage();
  const { fmtMoney, fmtMcap } = useCurrency();
  const tfFactor: Record<Timeframe, number> = {
    "30d": 4.2,
    "7d": 1,
    "1d": 0.18,
    "1h": 0.03,
    "15m": 0.008,
    "5m": 0.0025,
    "1m": 0.0005,
  };
  const tokenChange = (tk: Token): number => {
    if (timeframe === "1h") return tk.change1h ?? tk.change * 0.12;
    if (timeframe === "30d") return tk.change30d ?? tk.change * 2.2;
    if (timeframe === "7d") return tk.change;
    if (timeframe === "1d") return tk.change1d ?? tk.change;
    const base = tk.change1h ?? tk.change * 0.12;
    return base * (tfFactor[timeframe] / tfFactor["1h"]);
  };
  const colChange = (c: Collection): number => c.change * (tfFactor[timeframe] ?? 1);
  const rows = asset === "nfts" ? [...collections].sort((a, b) => colChange(b) - colChange(a)).slice(0, 12) : [];
  const tokenRows = asset === "tokens" ? [...tokens].sort((a, b) => tokenChange(b) - tokenChange(a)).slice(0, 12) : [];

  return (
    <section className={styles.panel} aria-label="rankings">
      <div className={styles.head}>
        <span>{t("home.collection")}</span>
        <span className={styles.num}>{t("home.floor")}</span>
        <span className={styles.num}>{t("home.change")}</span>
      </div>
      {asset === "nfts" ? (
        rows.length === 0 ? (
          <p className={styles.empty}>{t("home.empty")}</p>
        ) : (
          rows.map((c) => (
            <Link key={c.slug} href={`/collection/${c.slug}`} className={styles.row}>
              <span className={styles.name}>
                <Avatar name={c.name} imageUrl={c.imageUrl} size={36} />
                <span className={styles.nameText}>
                  {c.name}
                  {c.verified ? <Verified size={14} /> : null}
                </span>
              </span>
              <span className={styles.num}>{fmtMoney(c.floor, c.floorSymbol)}</span>
              <span className={styles.num}>
                <ChangeBadge value={colChange(c)} />
              </span>
            </Link>
          ))
        )
      ) : tokenRows.length === 0 ? (
        <p className={styles.empty}>{t("home.empty")}</p>
      ) : (
        tokenRows.map((tk) => (
          <div key={tk.slug} className={styles.row}>
            <span className={styles.name}>
              <TokenIcon token={tk} />
              <span className={styles.nameText}>
                {tk.name}
                {tk.verified ? <Verified size={14} /> : null}
              </span>
            </span>
            <span className={styles.num}>{fmtMcap(tk.mcapUsd)}</span>
            <span className={styles.num}>
              <ChangeBadge value={tokenChange(tk)} />
            </span>
          </div>
        ))
      )}
    </section>
  );
}
