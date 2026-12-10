/**
 * Горизонтальная лента коллекций: однострочный скролл со снэпом,
 * стрелки по ховеру, затемнение невидимых, затухание обрезанных краёв.
 * Используется для Featured / топа по объёму / лидеров роста.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { useHorizontalSnap } from "@/shared/lib/useHorizontalSnap";
import { Icon } from "@/shared/ui/Icon";
import { CollectionCard } from "@/entities/collection/ui/CollectionCard";
import type { Collection } from "@/entities/collection/types";
import styles from "./CollectionStrip.module.css";

export function CollectionStrip({
  title,
  sub,
  items,
  mobileOrder,
}: {
  title: string;
  sub: string;
  items: Collection[];
  /** Порядок в мобильной ленте (featured — 7) */
  mobileOrder: number;
}) {
  const snap = useHorizontalSnap(items.length);
  const gridRef = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animRef = useRef<number | null>(null);
  const [visibleCols, setVisibleCols] = useState(4);
  const [atEnd, setAtEnd] = useState(false);
  const [atStart, setAtStart] = useState(true);
  // Какие колонки реально видны (пересечение ≥60%): только они яркие
  const [visible, setVisible] = useState<number[]>([]);

  useEffect(() => {
    const root = gridRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev);
          let changed = false;
          for (const e of entries) {
            const i = Number((e.target as HTMLElement).dataset.index);
            if (!Number.isFinite(i)) continue;
            const vis = e.isIntersecting && e.intersectionRatio >= 0.6;
            const has = next.has(i);
            if (vis && !has) {
              next.add(i);
              changed = true;
            } else if (!vis && has) {
              next.delete(i);
              changed = true;
            }
          }
          return changed ? [...next].sort((a, b) => a - b) : prev;
        });
      },
      { root, threshold: [0, 0.6, 1] },
    );
    for (const child of root.children) io.observe(child);
    return () => io.disconnect();
  }, [items.length]);

  const sync = () => {
    const el = gridRef.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = (first?.offsetWidth ?? 300) + gap;
    setVisibleCols(Math.max(1, Math.round((el.clientWidth + gap) / step)));
    setAtEnd(el.scrollWidth - el.scrollLeft - el.clientWidth < 8);
    setAtStart(el.scrollLeft <= 8);
  };
  useEffect(() => {
    sync();
    window.addEventListener("resize", sync);
    return () => {
      window.removeEventListener("resize", sync);
      if (snapTimer.current !== null) clearTimeout(snapTimer.current);
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, [items.length]);

  // Своя анимация с easing вместо нативного smooth: мягко, цель ровно по колонкам
  const scroll = (dir: 1 | -1) => {
    const el = gridRef.current;
    if (!el) return;
    if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    if (snapTimer.current !== null) clearTimeout(snapTimer.current);
    el.style.scrollSnapType = "none";
    const first = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = (first?.offsetWidth ?? 300) + gap;
    const max = el.scrollWidth - el.clientWidth;
    const target = Math.min(max, Math.max(0, Math.round((el.scrollLeft + dir * step) / step) * step));
    const start = el.scrollLeft;
    const dist = target - start;
    if (dist === 0) {
      el.style.scrollSnapType = "";
      sync();
      return;
    }
    const dur = 550;
    const t0 = performance.now();
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      el.scrollLeft = start + dist * easeInOut(p);
      if (p < 1) {
        animRef.current = requestAnimationFrame(frame);
      } else {
        animRef.current = null;
        sync();
        snapTimer.current = setTimeout(() => {
          el.style.scrollSnapType = "";
        }, 120);
      }
    };
    animRef.current = requestAnimationFrame(frame);
  };

  return (
    <section className={styles.sec} style={{ ["--m-order" as string]: mobileOrder }} aria-label={title}>
      <h2 className={styles.secTitle}>{title}</h2>
      <p className={styles.secSub}>{sub}</p>
      <div className={styles.wrap}>
        <div
          ref={gridRef}
          className={cn(styles.grid, atStart && styles.noFadeL, atEnd && styles.noFadeR)}
          role="region"
          aria-roledescription="carousel"
          aria-label={title}
          tabIndex={0}
          onScroll={(e) => {
            snap.onScroll(e);
            sync();
          }}
          onKeyDown={snap.onKeyDown}
        >
          {items.map((c, index) => (
            <div key={c.slug} className={styles.item} data-index={index}>
              <CollectionCard item={c} poster muted={!visible.includes(index)} />
            </div>
          ))}
        </div>
        {!atStart ? (
          <button
            type="button"
            className={`${styles.arrow} ${styles.arrowBack}`}
            onClick={() => scroll(-1)}
            aria-label="Previous"
          >
            <Icon name="chevronsLeft" size={18} />
          </button>
        ) : null}
        {!atEnd && items.length > visibleCols ? (
          <button type="button" className={styles.arrow} onClick={() => scroll(1)} aria-label="Next">
            <Icon name="arrowRight" size={18} />
          </button>
        ) : null}
      </div>
    </section>
  );
}
