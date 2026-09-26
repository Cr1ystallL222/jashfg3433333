/**
 * Таблица коллекций — главная витрина оригинала.
 *
 * Колонки: # | Коллекция | Флор | Объём | Изменение.
 * - На мобайле объём прячется (CSS), чтобы не ломать вёрстку.
 * - Строка — ссылка на `/collection/[slug]`.
 * - Заголовки — из словарей (компонент клиентский).
 */
"use client";

import Link from "next/link";
import { Avatar } from "@/shared/ui/Avatar";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { formatCount } from "@/shared/lib/format";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection } from "@/entities/collection/types";
import styles from "./CollectionTable.module.css";

export function CollectionTable({ items }: { items: Collection[] }) {
  const { t } = useLanguage();
  const { fmtMoney } = useCurrency();

  if (items.length === 0) {
    return <p className={styles.empty}>{t("table.empty")}</p>;
  }

  return (
    <div className={styles.wrap} role="table" aria-label={t("collections.title")}>
      <div className={styles.head} role="row">
        <span>#</span>
        <span>{t("table.collection")}</span>
        <span className={styles.num}>{t("table.floor")}</span>
        <span className={`${styles.num} ${styles.hideMobile}`}>{t("table.volume")}</span>
        <span className={styles.num}>{t("table.change")}</span>
      </div>
      {items.map((c, i) => (
        <Link key={c.slug} href={`/collection/${c.slug}`} className={styles.row} role="row">
          <span className={styles.rank}>{i + 1}</span>
          <span className={styles.name}>
            <Avatar name={c.name} imageUrl={c.imageUrl} size={40} />
            <span className={styles.nameText}>
              <strong>{c.name}</strong>
              <small>
                {formatCount(c.supply)} {t("table.pieces")}
              </small>
            </span>
          </span>
          <span className={styles.num}>{fmtMoney(c.floor, c.floorSymbol)}</span>
          <span className={`${styles.num} ${styles.hideMobile}`}>{fmtMoney(c.volume, c.volumeSymbol)}</span>
          <span className={styles.num}>
            <ChangeBadge value={c.change} />
          </span>
        </Link>
      ))}
    </div>
  );
}
