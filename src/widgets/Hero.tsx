/**
 * Hero главной: крупный заголовок + подзаголовок + поиск + быстрые статы.
 *
 * Поиск здесь и в шапке ведут на один роут `/collections?q=`,
 * фильтрация — на стороне страницы (entities/collection/api).
 * Тексты — из словарей через `t()` (переключаются языком на лету).
 */
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./Hero.module.css";

export function Hero() {
  const router = useRouter();
  const { t } = useLanguage();
  const [q, setQ] = useState("");

  // Статы витрины (демо-цифры; с бэкендом приедут из API)
  const stats = [
    { label: t("hero.statVolume"), value: "8 387 598 501 RUB" },
    { label: t("hero.statSold"), value: "313 389" },
    { label: t("hero.statCollections"), value: "9 998" },
  ];

  return (
    <section className={styles.hero}>
      <h1 className={styles.title}>
        {t("hero.titleA")}
        <br />
        {t("hero.titleB")}
      </h1>
      <p className={styles.sub}>{t("hero.sub")}</p>

      <form
        className={styles.search}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/collections${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
      >
        <Icon name="search" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("hero.searchPh")}
          type="search"
          aria-label={t("hero.searchAria")}
        />
        <button type="submit">{t("hero.find")}</button>
      </form>

      <dl className={styles.stats}>
        {stats.map((s) => (
          <div key={s.label} className={styles.stat}>
            <dt>{s.label}</dt>
            <dd>{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
