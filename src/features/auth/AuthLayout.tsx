/**
 * Сплит-layout страниц `/login` и `/register` (по макету + улучшения):
 *
 * Слева — промо-панель: eyebrow, крупный заголовок, подзаголовок,
 * разделитель, три статы. Справа — карточка с формой (children).
 * Внизу слева — «← Вернуться на маркетплейс».
 *
 * - `variant` выбирает тексты (register — «Присоединиться»,
 *   login — «С возвращением»), всё через словари.
 * - Улучшения против макета: Google-кнопка остаётся (ставится формой
 *   сверху), адаптив — на <1024px колонки складываются, статы прячутся
 *   в компактный ряд, карточка на всю ширину.
 */
"use client";

import Link from "next/link";
import { LogoMark } from "@/shared/ui/Logo";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { ReactNode } from "react";
import styles from "./AuthLayout.module.css";

export function AuthLayout({
  variant,
  children,
}: {
  variant: "login" | "register";
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const isLogin = variant === "login";

  const eyebrow = t(isLogin ? "auth.welcomeEyebrow" : "auth.promoEyebrow");
  const titleA = t(isLogin ? "auth.welcomeTitleA" : "auth.promoTitleA");
  const titleB = t(isLogin ? "auth.welcomeTitleB" : "auth.promoTitleB");
  const sub = t(isLogin ? "auth.welcomeSub" : "auth.promoSub");
  /** Заголовок карточки повторяет промо-заголовок (как в макете) */
  const cardTitle = `${titleA} ${titleB}`;

  const stats = [
    { value: t("auth.stat1v"), label: t("auth.stat1l") },
    { value: t("auth.stat2v"), label: t("auth.stat2l") },
    { value: t("auth.stat3v"), label: t("auth.stat3l") },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.grid}>
        {/* Промо слева */}
        <div className={styles.promo}>
          <p className={styles.eyebrow}>{eyebrow}</p>
          <h1 className={styles.title}>
            {titleA}
            <br />
            {titleB}
          </h1>
          <p className={styles.sub}>{sub}</p>
          <hr className={styles.divider} />
          <dl className={styles.stats}>
            {stats.map((s) => (
              <div key={s.label}>
                <dt>{s.value}</dt>
                <dd>{s.label}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Карточка справа */}
        <div className={styles.card}>
          <div className={styles.cardHead}>
            <LogoMark size={40} />
            <div>
              <p className={styles.cardEyebrow}>{eyebrow}</p>
              <h2 className={styles.cardTitle}>{cardTitle}</h2>
            </div>
          </div>
          <hr className={styles.divider} />
          {children}
        </div>
      </div>

      <Link href="/" className={styles.back}>
        <span aria-hidden="true">←</span> {t("auth.backMarket")}
      </Link>
    </div>
  );
}
