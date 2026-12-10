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
import type { Collection, NftThumb } from "@/entities/collection/types";
import styles from "./HeroCarousel.module.css";

/** Докачанные превью (модуль-кеш переживает ремаунты и смену слайдов) */
const thumbCache = new Map<string, NftThumb[]>();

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

/** Большая картинка для попапа: ужатые превью (?w=256) просим крупнее. */
function popUrl(url: string): string {
  return url.includes("?w=256") ? url.replace("?w=256", "?w=640") : url;
}

/**
 * Попап плашки как в оригинале: большая картинка слева, справа имя NFT,
 * флор коллекции и таблица трейтов. Отдельным компонентом: если большая
 * картинка не загрузилась — прячем её, а имя+трейты показываем всегда.
 */
function ThumbPop({
  thumb,
  collectionName,
  floor,
  dx = 0,
  dy = 0,
}: {
  thumb: NftThumb;
  collectionName: string;
  floor: string;
  dx?: number;
  dy?: number;
}) {
  const { t } = useLanguage();
  const [imgOk, setImgOk] = useState(true);
  useEffect(() => setImgOk(true), [thumb.url]);
  const title = thumb.name !== "" ? thumb.name : collectionName;
  return (
    <span
      className={styles.thumbPop}
      aria-hidden="true"
      style={{ transform: `translate(${dx}px, ${dy}px)` }}
    >
      <span className={styles.thumbPopBody}>
        {imgOk ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={popUrl(thumb.url)}
            alt=""
            className={styles.thumbPopImg}
            loading="eager"
            onError={() => setImgOk(false)}
          />
        ) : null}
        <span className={styles.thumbPopMeta}>
          <span className={styles.thumbPopName}>{title}</span>
          <span className={styles.thumbPopFloor}>
            {t("home.floorPrice")}: {floor}
          </span>
          {thumb.traits.length > 0 ? (
            <span className={styles.thumbPopTable}>
              <span className={`${styles.thumbPopRow} ${styles.thumbPopHead}`}>
                <span>{t("home.traitAttribute")}</span>
                <span>{t("home.traitTrait")}</span>
              </span>
              {thumb.traits.slice(0, 6).map((tr) => (
                <span key={`${tr.type}:${tr.value}`} className={styles.thumbPopRow}>
                  <span>{tr.type}</span>
                  <span>{tr.value}</span>
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </span>
    </span>
  );
}

export function HeroCarousel({ items }: { items: Collection[] }) {
  const { t } = useLanguage();
  const { fmtMoney, fmtMcap } = useCurrency();
  const [idx, setIdx] = useState(0);
  // Ховер-превью плашки: какая плашка какого слайда под курсором.
  const [hover, setHover] = useState<{ slug: string; thumb: NftThumb } | null>(null);
  // Сдвиг плашки за курсором внутри миниатюры (±40 по X, ±30 по Y).
  const [followDx, setFollowDx] = useState(0);
  const [followDy, setFollowDy] = useState(0);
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

  // Автоплей; сброс при смене НАБОРА слайдов (по slug, а не по ссылке:
  // byVolume.slice создаёт новый массив каждый рендер и вечно гасил бы таймер)
  const slidesKey = items
    .slice(0, 5)
    .map((s) => s.slug)
    .join("|");
  useEffect(() => setIdx(0), [slidesKey]);
  // Таймер зависит от idx: ручной клик по точке перезапускает отсчёт 6с.
  // Пока открыта ховер-карточка — пауза, слайд не убегает из-под носа.
  useEffect(() => {
    if (slides.length < 2 || hover) return;
    const timer = setInterval(() => setIdx((i) => (i + 1) % slides.length), 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.length, idx, hover]);

  // Добивка превью: у фолбэк-слайдов (топ по объёму) thumbs нет —
  // тянем клиентским запросом. Серверный thumbs.json уже тёплый,
  // биржу не дёргаем, результат кешируем в модуле.
  const [extraThumbs, setExtraThumbs] = useState<Record<string, NftThumb[]>>({});
  useEffect(() => {
    let alive = true;
    const missing = slides.filter(
      (s) => !(s.thumbs && s.thumbs.length > 0) && !thumbCache.has(s.slug),
    );
    if (missing.length === 0) return;
    void (async () => {
      const got: Record<string, NftThumb[]> = {};
      await Promise.all(
        missing.map(async (s) => {
          try {
            // limit=10: у части коллекций первые NFT без картинок
            // (не раскрыты) — берём первые годные, кеш серверный
            const r = await fetch(
              `/api/collections/${encodeURIComponent(s.slug)}/thumbs?limit=10`,
              { cache: "no-store" },
            );
            const d = await r.json();
            if (Array.isArray(d.thumbs) && d.thumbs.length > 0) {
              thumbCache.set(s.slug, d.thumbs as NftThumb[]);
              got[s.slug] = d.thumbs as NftThumb[];
            }
          } catch {
            /* останется логотип-заглушка */
          }
        }),
      );
      if (alive && Object.keys(got).length > 0) {
        setExtraThumbs((prev) => ({ ...prev, ...got }));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slidesKey]);
  const thumbsOf = (s: Collection): NftThumb[] =>
    s.thumbs && s.thumbs.length > 0 ? s.thumbs : (extraThumbs[s.slug] ?? []);

  // P2-9: греем только первый + следующий (было: все слайды сразу).
  // Остальные — lazy через BannerMedia priority=false.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const warm = [slides[0]?.bannerUrl, slides[(idx + 1) % slides.length]?.bannerUrl].filter(Boolean);
    for (const url of new Set(warm)) {
      const img = new window.Image();
      img.decoding = "async";
      img.src = url as string;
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
              {s.bannerUrl ? (
                // Без постера: вспышка логотипа на 0.1с вместо баннера
                // выглядит багом. До кадров — нейтральный шиммер как у картинок.
                <BannerMedia src={s.bannerUrl} className={styles.bannerMain} priority={i === 0} />
              ) : (
                <div className={`${styles.bannerMain} ${styles.bannerSkeleton}`} aria-hidden="true" />
              )}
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
              <span
                className={styles.thumbs}
                aria-hidden="true"
                onMouseLeave={() => {
                  setHover(null);
                  setFollowDx(0);
                  setFollowDy(0);
                }}
              >
                {(() => {
                  // Три РАЗНЫХ: дубли выкидываем (логотип-заглушка — максимум
                  // один раз, а не три одинаковых как раньше при пустых thumbs).
                  const uniq: NftThumb[] = [];
                  const seen = new Set<string>();
                  const logo: NftThumb = {
                    url: s.imageUrl ?? "",
                    name: s.name,
                    id: "",
                    traits: [],
                  };
                  for (const th of [...thumbsOf(s), logo]) {
                    if (!th.url || seen.has(th.url)) continue;
                    seen.add(th.url);
                    uniq.push(th);
                  }
                  return [0, 1, 2].map((j) => {
                    const th = uniq[j];
                    if (!th) {
                      return (
                        <span key={j} className={styles.thumbFall} aria-hidden="true">
                          {s.name.slice(0, 1).toUpperCase()}
                        </span>
                      );
                    }
                    const isVideo = /\.(mp4|webm|mov)(\?|#|$)/i.test(th.url);
                    /* eslint-disable-next-line @next/next/no-img-element */
                    const media = isVideo ? (
                      <video src={th.url} autoPlay muted loop playsInline className={styles.thumbMedia} />
                    ) : (
                      <img src={th.url} alt="" className={styles.thumbMedia} />
                    );
                    // Ховер только по настоящим превью (не по видео/заглушкам).
                    if (isVideo) return <span key={j}>{media}</span>;
                    return (
                      <span
                        key={j}
                        className={styles.thumbHover}
                        onMouseEnter={() => setHover({ slug: s.slug, thumb: th })}
                        onMouseMove={(e) => {
                          // Плашка едет за курсором: ±40 по X, ±30 по Y.
                          const r = e.currentTarget.getBoundingClientRect();
                          const kx = r.width > 0 ? (e.clientX - r.left) / r.width - 0.5 : 0;
                          const ky = r.height > 0 ? (e.clientY - r.top) / r.height - 0.5 : 0;
                          setFollowDx(Math.max(-40, Math.min(40, Math.round(kx * 80))));
                          setFollowDy(Math.max(-30, Math.min(30, Math.round(ky * 60))));
                        }}
                      >
                        {media}
                      </span>
                    );
                  });
                })()}
              </span>
              {/* Попап на уровне слайда (не внутри .thumbs): широкий не режется краем. */}
              {hover && hover.slug === s.slug ? (
                <ThumbPop
                  thumb={hover.thumb}
                  collectionName={s.name}
                  floor={fmtMoney(s.floor, s.floorSymbol)}
                  dx={followDx}
                  dy={followDy}
                />
              ) : null}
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
