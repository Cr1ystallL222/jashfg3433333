/**
 * Медиа баннера коллекции: картинка (включая анимированный GIF —
 * `<img>` его оживляет сам) или видео (mp4/webm — автоплей без звука).
 *
 * Видео — без контролов, muted + playsInline (иначе браузеры режут автоплей),
 * зациклено. Класс стилей — снаружи (cover-раскладка у каждого виджета своя).
 * Кеш баннеров — общий (Петя прогрел, Вася мгновенно), skeleton пока грузится.
 */
"use client";

import { useEffect, useState } from "react";

import styles from "./BannerMedia.module.css";

const VIDEO_RE = /\.(mp4|webm|mov)(\?|#|$)/i;

const bannerCache = new Map<string, boolean>();
const LS_KEY = "opensea:bannerCache";

function isPersisted(src: string): boolean {
  try {
    if (bannerCache.has(src)) return true;
    const raw = typeof window !== "undefined" ? window.sessionStorage.getItem(LS_KEY) : null;
    if (!raw) return false;
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) && arr.includes(src);
  } catch {
    return false;
  }
}
function persist(src: string): void {
  bannerCache.set(src, true);
  try {
    const raw = window.sessionStorage.getItem(LS_KEY);
    const arr: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!arr.includes(src)) {
      arr.push(src);
      if (arr.length > 40) arr.shift();
      window.sessionStorage.setItem(LS_KEY, JSON.stringify(arr));
    }
  } catch {
    /* ignore */
  }
}

export function isVideoUrl(url: string): boolean {
  return VIDEO_RE.test(url);
}

export function BannerMedia({ src, className }: { src: string; className?: string }) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (isPersisted(src)) {
      // кеш есть — но всё равно проверим декод, чтобы не было щели
      if (isVideoUrl(src)) {
        setLoaded(false);
      } else {
        const img = new window.Image();
        img.src = src;
        if (img.complete && img.naturalWidth > 0) {
          setLoaded(true);
          return;
        }
        setLoaded(false);
      }
    } else if (isVideoUrl(src)) {
      setLoaded(false);
      return;
    }
    const img = new window.Image();
    img.decoding = "async";
    // @ts-ignore
    img.fetchPriority = "high";
    img.src = src;
    if (img.complete && img.naturalWidth > 0) {
      persist(src);
      setLoaded(true);
      return;
    }
    const onDone = () => {
      persist(src);
      setLoaded(true);
    };
    img.onload = onDone;
    img.onerror = onDone;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  const isVideo = isVideoUrl(src);

  // скелет + медиа вместе — нет щели темно-синего фона между ними
  return (
    <span className={className} aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden", display: "block" }}>
      {!loaded && <span className={styles.skeleton} style={{ position: "absolute", inset: 0 }} aria-hidden="true" />}
      {isVideo ? (
        <video
          src={src}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: loaded ? 1 : 0,
            transition: "opacity 0.2s ease",
          }}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onLoadedData={() => {
            persist(src);
            setLoaded(true);
          }}
          onError={() => {
            persist(src);
            setLoaded(true);
          }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          // @ts-ignore
          fetchPriority="high"
          onLoad={() => {
            persist(src);
            setLoaded(true);
          }}
          onError={() => {
            persist(src);
            setLoaded(true);
          }}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: loaded ? 1 : 0,
            transition: "opacity 0.2s ease",
          }}
        />
      )}
    </span>
  );
}
