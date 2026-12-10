"use client";

/** Trending Tokens: сетка на десктопе, двухстрочная лента на мобильном. */
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { useHorizontalSnap } from "@/shared/lib/useHorizontalSnap";
import { Sparkline } from "@/shared/ui/Sparkline";
import { Verified } from "@/shared/ui/Verified";
import { Avatar } from "@/shared/ui/Avatar";
import { cn } from "@/shared/lib/cn";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Token } from "@/entities/token/types";
import styles from "./TokensGrid.module.css";

export function TokensGrid({ tokens }: { tokens: Token[] }) {
  const { t } = useLanguage();
  const { fmtMcap } = useCurrency();
  const { activeIndex, onScroll, onKeyDown } = useHorizontalSnap(Math.ceil(tokens.length / 2));

  return (
    <section className={styles.sec} aria-label={t("home.tokensTitle")}>
      <h2 className={styles.title}>{t("home.tokensTitle")}</h2>
      <p className={styles.sub}>{t("home.tokensSub")}</p>
      {tokens.length === 0 ? (
        <p className={styles.empty}>{t("home.empty")}</p>
      ) : (
        <div className={styles.viewport}>
          <div
            className={styles.grid}
            role="region"
            aria-roledescription="carousel"
            aria-label={t("home.tokensTitle")}
            tabIndex={0}
            onScroll={onScroll}
            onKeyDown={onKeyDown}
          >
            {tokens.map((tk, index) => (
              <div
                key={tk.slug}
                className={cn(styles.card, Math.floor(index / 2) !== activeIndex && styles.cardInactive)}
              >
                <span className={styles.icon} aria-hidden="true">
                  <Avatar name={tk.symbol || tk.name} size={48} imageUrl={tk.imageUrl} eager />
                </span>
                <span className={styles.meta}>
                  <span className={styles.name}>
                    {tk.name}
                    {tk.verified ? <Verified size={14} /> : null}
                  </span>
                  <span className={styles.line}>
                    <span className={styles.hasTip}>
                      {fmtMcap(tk.mcapUsd)}
                      <span className={styles.tip} aria-hidden="true">
                        {t("home.tokensTipMcap")}
                      </span>
                    </span>
                    <span className={styles.hasTip}>
                      <ChangeBadge value={tk.change} size={14} />
                      <span className={styles.tip} aria-hidden="true">
                        {t("home.tokensTipChange")}
                      </span>
                    </span>
                  </span>
                </span>
                <span className={styles.spark}>
                  <Sparkline data={tk.spark} positive={tk.change >= 0} width={52} height={32} />
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
