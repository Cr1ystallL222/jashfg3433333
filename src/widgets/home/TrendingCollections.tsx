/**
 * Лента Trending Collections: двухстрочный горизонтальный скролл
 * карточками (аватар + имя + флор + изменение), как токены, но без спарка.
 */
"use client";

import { Avatar } from "@/shared/ui/Avatar";
import { Verified } from "@/shared/ui/Verified";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { useHorizontalSnap } from "@/shared/lib/useHorizontalSnap";
import { cn } from "@/shared/lib/cn";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection } from "@/entities/collection/types";
import styles from "./TrendingCollections.module.css";

export function TrendingCollections({
  items,
  mobileOrder,
}: {
  items: Collection[];
  /** Порядок в мобильной ленте */
  mobileOrder: number;
}) {
  const { t } = useLanguage();
  const { fmtMoney } = useCurrency();
  const { activeIndex, onScroll, onKeyDown } = useHorizontalSnap(Math.ceil(items.length / 2));
  if (items.length === 0) return null;
  return (
    <section className={styles.sec} style={{ ["--m-order" as string]: mobileOrder }} aria-label={t("home.trendTitle")}>
      <h2 className={styles.secTitle}>{t("home.trendTitle")}</h2>
      <p className={styles.secSub}>{t("home.trendSub")}</p>
      <div
        className={styles.grid}
        role="region"
        aria-roledescription="carousel"
        aria-label={t("home.trendTitle")}
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        {items.map((c, index) => (
          <div
            key={c.slug}
            className={cn(styles.card, Math.floor(index / 2) !== activeIndex && styles.cardInactive)}
          >
            <span className={styles.icon} aria-hidden="true">
              <Avatar name={c.name} imageUrl={c.imageUrl} size={80} radius={10} eager />
            </span>
            <span className={styles.meta}>
              <span className={styles.name}>
                {c.name}
                {c.verified ? <Verified size={14} /> : null}
              </span>
              <span className={styles.line}>
                {fmtMoney(c.floor, c.floorSymbol)}
                <ChangeBadge value={c.change} size={14} />
              </span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
