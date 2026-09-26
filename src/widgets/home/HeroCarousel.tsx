/**
 * Хиро-карусель главной (как в оригинале): большой баннер коллекции,
 * поверх снизу — имя с галочкой, автор и статы FLOOR/ITEMS/TOTAL.
 *
 * Автоплей 6с + точки. Слайды — топ по объёму (решает HomeScreen).
 * Клик — на страницу коллекции.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/shared/ui/Avatar";
import { Verified } from "@/shared/ui/Verified";
import { BannerMedia } from "@/shared/ui/BannerMedia";
import { Icon } from "@/shared/ui/Icon";
import { formatCount, formatMoney } from "@/shared/lib/format";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import type { Collection } from "@/entities/collection/types";
import styles from "./HeroCarousel.module.css";

function hueOf(seed: string): number {
  let hash = 7;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return hash % 360;
}

/** Псевдо-автор как в оригинале ("By OriginalBlokyz_Treasury") */
function authorOf(name: string): string {
  const base = name.replace(/[^A-Za-z0-9]/g, "");
  return `${base || "Treasury"}_Treasury`;
}

export function HeroCarousel({ items }: { items: Collection[] }) {
  const { t } = useLanguage();
  const { fmtMoney, fmtMcap } = useCurrency();
  const [idx, setIdx] = useState(0);
  // Свайп на тачах: запоминаем точку старта, на конце — порог 50px
  const touchX = useRef<number | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null || slides.length < 2) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (dx > 50) setIdx((idx - 1 + slides.length) % slides.length);
    else if (dx < -50) setIdx((idx + 1) % slides.length);
  };
  const slides = items.slice(0, 5);
  const current = slides[idx % Math.max(slides.length, 1)];

  // Автоплей; сброс при смене набора слайдов
  useEffect(() => setIdx(0), [items]);
  // Таймер зависит от idx: ручной клик по точке перезапускает отсчёт 6с
  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => setIdx((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(timer);
  }, [slides.length, idx]);

  // Прогрев кеша баннеров — Петя загрузил, Вася мгновенно + предзагрузка соседних
  useEffect(() => {
    if (typeof window === "undefined") return;
    slides.forEach((s) => {
      if (!s.bannerUrl) return;
      const img = new window.Image();
      img.decoding = "async";
      img.src = s.bannerUrl;
    });
    // предзагрузка следующего слайда
    const next = slides[(idx + 1) % slides.length]?.bannerUrl;
    if (next) {
      const img = new window.Image();
      img.src = next;
    }
  }, [slides, idx]);

  if (slides.length === 0) return null;
  const activeIdx = idx % slides.length;

  return (
    <section className={styles.hero} aria-roledescription="carousel" aria-label="featured">
      <div className={styles.stack} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div
          className={styles.track}
          style={{ transform: `translateX(-${activeIdx * 100}%)` }}
        >
          {slides.map((s, i) => {
            const active = i === activeIdx;
            return (
              <Link
                key={s.slug}
                href={`/collection/${s.slug}`}
                className={styles.slide}
                aria-hidden={!active}
                tabIndex={active ? 0 : -1}
                style={{ background: "#0a0a12" }}
              >
              {s.bannerUrl ? <BannerMedia src={s.bannerUrl} className={styles.bannerMain} /> : <div className={`${styles.bannerMain} ${styles.bannerSkeleton}`} aria-hidden="true" />}
              <span className={styles.shade} aria-hidden="true" />
              <span className={styles.info}>
                <span className={styles.name}>
                  {s.name}
                  {s.verified ? <Verified size={20} /> : null}
                </span>
                <span className={styles.by}>
                  {t("home.heroBy")} {authorOf(s.name)}
                </span>
                <span className={styles.stats}>
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t("home.floorPrice")}</span>
                    <span className={styles.statValue}>{fmtMoney(s.floor, s.floorSymbol)}</span>
                  </span>
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t("home.items")}</span>
                    <span className={styles.statValue}>{formatCount(s.supply)}</span>
                  </span>
                <span className={styles.stat}>
                  <span className={styles.statLabel}>{t("home.total")}</span>
                  <span className={styles.statValue}>
                    {s.volumeSymbol === "USD" ? fmtMcap(s.volume) : formatMoney(s.volume, s.volumeSymbol)}
                  </span>
                </span>
                {typeof s.sales === "number" && s.sales > 0 ? (
                  <span className={styles.stat}>
                    <span className={styles.statLabel}>{t("home.sales")}</span>
                    <span className={styles.statValue}>{formatCount(s.sales)}</span>
                  </span>
                ) : null}
                </span>
              </span>
              <span className={styles.thumbs} aria-hidden="true">
                {[0, 1, 2].map((j) => {
                  const url = s.thumbs?.[j] ?? s.imageUrl;
                  if (!url) {
                    return (
                      <span key={j} className={styles.thumbFall} aria-hidden="true">
                        {s.name.slice(0, 1).toUpperCase()}
                      </span>
                    );
                  }
                  /* eslint-disable @next/next/no-img-element */
                  return /\.(mp4|webm|mov)(\?|#|$)/i.test(url) ? (
                    <video key={j} src={url} autoPlay muted loop playsInline className={styles.thumbMedia} />
                  ) : (
                    <img key={j} src={url} alt="" className={styles.thumbMedia} />
                  );
                })}
              </span>
            </Link>
            );
          })}
        </div>
      </div>
      {slides.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="‹"
            className={`${styles.navArrow} ${styles.navPrev}`}
            onClick={() => setIdx((idx - 1 + slides.length) % slides.length)}
          >
            <Icon name="chevDown" size={20} />
          </button>
          <button
            type="button"
            aria-label="›"
            className={`${styles.navArrow} ${styles.navNext}`}
            onClick={() => setIdx((idx + 1) % slides.length)}
          >
            <Icon name="chevDown" size={20} />
          </button>
        </>
      ) : null}
      {slides.length > 1 ? (
        <div className={styles.dots}>
          {slides.map((s, i) => (
            <button
              key={s.slug}
              type="button"
              aria-label={`${i + 1}`}
              className={cn(styles.dot, i === activeIdx && styles.dotActive)}
              onClick={() => setIdx(i)}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
