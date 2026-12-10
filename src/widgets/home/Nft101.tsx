/**
 * Секция NFT 101 под Featured Collections: три обучающие карточки
 * (локальные webp из public/learn). Клик — на /help.
 */
"use client";

import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./Nft101.module.css";

const CARDS = [
  { img: "/learn/what-is-nft.webp", alt: "What is NFT", key: "learnWhat", href: "/academy#what" },
  { img: "/learn/how-to-buy-nft.webp", alt: "How to buy NFT", key: "learnHow", href: "/academy#how" },
  { img: "/learn/what-is-minting.webp", alt: "What is minting", key: "learnMint", href: "/academy#mint" },
] as const;

export function Nft101() {
  const { t } = useLanguage();
  return (
    <section className={styles.sec} aria-label={t("home.learnTitle")}>
      <h2 className={styles.title}>{t("home.learnTitle")}</h2>
      <p className={styles.sub}>{t("home.learnSub")}</p>
      <div className={styles.grid}>
        {CARDS.map((c) => (
          <Link key={c.img} href={c.href} className={styles.card}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.img}
              alt={c.alt}
              width={500}
              height={333}
              loading="lazy"
              decoding="async"
              className={styles.img}
            />
            <span className={styles.caption}>
              {t(`home.${c.key}`)}
              <Icon name="arrowRight" size={16} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
