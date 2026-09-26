/**
 * Страница 404 — как в OpenSea: тёмная карточка с сеткой, большим
 * градиентным "404", заголовком, описанием и быстрыми ссылками.
 * Полностью на токенах — одинаково красиво в dark и light.
 */
"use client";

import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import { LogoMark } from "@/shared/ui/Logo";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./not-found.module.css";

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <div className="container" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div className={styles.wrap}>
        {/* Декоративная сетка + свечение */}
        <div className={styles.card}>
          <div className={styles.grid} aria-hidden="true" />
          <div className={styles.glow} aria-hidden="true" />

          <div className={styles.head}>
            <LogoMark size={36} />
            <span className={styles.eyebrow}>{t("notFound.eyebrow")}</span>
          </div>

          <div className={styles.bigRow}>
            <span className={styles.big}>404</span>
            <span className={styles.bigGhost} aria-hidden="true">
              404
            </span>
          </div>

          <h1 className={styles.title}>{t("notFound.title")}</h1>
          <p className={styles.text}>{t("notFound.text")}</p>

          <div className={styles.actions}>
            <Link href="/" className={styles.primary}>
              {t("notFound.home")} <Icon name="arrowRight" size={16} />
            </Link>
            <Link href="/collections" className={styles.secondary}>
              <Icon name="grid" size={16} />
              {t("notFound.browse")}
            </Link>
            <Link href="/help" className={styles.secondary}>
              <Icon name="help" size={16} />
              {t("notFound.help")}
            </Link>
          </div>

          <div className={styles.art} aria-hidden="true">
            {/* Плавающий документ с лупой */}
            <svg viewBox="0 0 200 160" className={styles.artSvg}>
              <rect x="40" y="20" width="90" height="110" rx="12" fill="none" stroke="var(--border)" strokeWidth="1.5" opacity="0.5" />
              <rect x="55" y="10" width="90" height="110" rx="12" fill="var(--surface)" stroke="var(--border)" strokeWidth="1.5" />
              <rect x="75" y="35" width="50" height="32" rx="4" fill="var(--accent)" />
              <rect x="75" y="80" width="50" height="4" rx="2" fill="var(--border-soft)" />
              <rect x="75" y="90" width="36" height="4" rx="2" fill="var(--border-soft)" opacity="0.7" />
              <circle cx="145" cy="105" r="22" fill="none" stroke="var(--accent)" strokeWidth="2.5" />
              <line x1="160" y1="120" x2="175" y2="135" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
              <circle cx="30" cy="30" r="4" fill="none" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6" />
              <circle cx="175" cy="25" r="3" fill="none" stroke="var(--accent)" strokeWidth="1.2" opacity="0.5" />
            </svg>
          </div>
        </div>

        <p className={styles.hint}>
          Код: 404 · <Link href="/">opensea</Link>
        </p>
      </div>
    </div>
  );
}
