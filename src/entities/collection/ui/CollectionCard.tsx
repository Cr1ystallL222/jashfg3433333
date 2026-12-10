/**
 * Карточка коллекции для секции Featured (глупый UI слоя entities).
 *
 * Баннер — живой `bannerUrl`, нет его — градиент с буквой как раньше.
 * Тело — аватар + имя с галочкой + флор. Вся карточка — ссылка.
 */
"use client";
import Link from "next/link";
import { Avatar } from "@/shared/ui/Avatar";
import { Verified } from "@/shared/ui/Verified";
import { BannerMedia } from "@/shared/ui/BannerMedia";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import type { Collection } from "../types";
import styles from "./CollectionCard.module.css";

/** Детерминированный hue из строки (как в Avatar, но свой сдвиг для баннера) */
function hueOf(seed: string): number {
  let hash = 7;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return hash % 360;
}

export function CollectionCard({
  item,
  poster = false,
  muted = false,
}: {
  item: Collection;
  poster?: boolean;
  muted?: boolean;
}) {
  const { t } = useLanguage();
  const { fmtMoney } = useCurrency();
  const hue = hueOf(item.slug);
  return (
    <Link
      href={`/collection/${item.slug}`}
      className={cn(styles.card, poster && styles.poster, muted && styles.mutedCard)}
    >
      <span
        className={styles.banner}
        aria-hidden="true"
        style={{
          background: `linear-gradient(135deg, hsl(${hue} 65% 42%), hsl(${(hue + 60) % 360} 70% 26%))`,
        }}
      >
        {item.bannerUrl ? (
          <BannerMedia src={item.bannerUrl} className={styles.bannerImg} />
        ) : (
          <span className={styles.bannerLetter}>{item.name.slice(0, 1).toUpperCase()}</span>
        )}
      </span>
      <span className={styles.body}>
        <Avatar name={item.name} imageUrl={item.imageUrl} size={40} />
        <span className={styles.meta}>
          <span className={styles.name}>
            {item.name}
            {item.verified ? <Verified size={15} /> : null}
          </span>
          <span className={styles.floor}>
            {t("home.floor")}: {fmtMoney(item.floor, item.floorSymbol)}
            {poster ? (
              <span className={styles.change}>
                <ChangeBadge value={item.change} size={13} />
              </span>
            ) : null}
          </span>
        </span>
      </span>
    </Link>
  );
}
