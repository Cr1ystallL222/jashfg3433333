/**
 * Академия OpenSea: hero + 3 карточки-якоря + 3 статьи с картинками.
 * Тексты — из словарей (home.learn*), картинки — локальные webp.
 */
"use client";

import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./AcademyPage.module.css";

const CARDS = [
  { href: "#what", img: "/learn/what-is-nft.webp", alt: "What is NFT", t: "learnWhat", d: "learnWhatD" },
  { href: "#how", img: "/learn/how-to-buy-nft.webp", alt: "How to buy NFT", t: "learnHow", d: "learnHowD" },
  { href: "#mint", img: "/learn/what-is-minting.webp", alt: "What is minting", t: "learnMintT", d: "learnMintD" },
] as const;

const ARTICLES = [
  { id: "what", num: "01", img: "/learn/what-is-nft.webp", alt: "What is NFT", t: "learnWhatA", b: ["learnWhatB1", "learnWhatB2"] },
  { id: "how", num: "02", img: "/learn/how-to-buy-nft.webp", alt: "How to buy NFT", t: "learnHowA", b: ["learnHowB1", "learnHowB2"] },
  { id: "mint", num: "03", img: "/learn/what-is-minting.webp", alt: "What is minting", t: "learnMintA", b: ["learnMintB1", "learnMintB2"] },
] as const;

export function AcademyPage() {
  const { t } = useLanguage();
  return (
    <div className="container">
      <section className={styles.hero}>
        <p className={styles.eyebrow}>{t("home.learnEyebrow")}</p>
        <h1 className={styles.title}>{t("home.learnHeroTitle")}</h1>
        <p className={styles.sub}>{t("home.learnSub")}</p>
        <Link href="/collections" className={styles.cta}>
          {t("home.learnCta")}
          <Icon name="arrowRight" size={16} />
        </Link>
      </section>

      <nav className={styles.cards} aria-label={t("home.learnTitle")}>
        {CARDS.map((c) => (
          <a key={c.href} href={c.href} className={styles.card}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.img} alt={c.alt} width={128} height={128} loading="lazy" className={styles.thumb} />
            <span className={styles.cardMeta}>
              <strong>{t(`home.${c.t}`)}</strong>
              <span>{t(`home.${c.d}`)}</span>
            </span>
            <Icon name="arrowRight" size={16} />
          </a>
        ))}
      </nav>

      {ARTICLES.map((a) => (
        <article key={a.id} id={a.id} className={styles.article}>
          <div>
            <p className={styles.num}>
              <Icon name="file" size={16} />
              {a.num}
            </p>
            <h2 className={styles.h}>{t(`home.${a.t}`)}</h2>
            {a.b.map((k) => (
              <p key={k} className={styles.p}>
                {t(`home.${k}`)}
              </p>
            ))}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.img} alt={a.alt} width={500} height={333} loading="lazy" className={styles.art} />
        </article>
      ))}
    </div>
  );
}
