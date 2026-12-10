/**
 * Медиа баннера коллекции: картинка (включая анимированный GIF —
 * `<img>` его оживляет сам) или видео (mp4/webm — автоплей без звука).
 *
 * Видео — без контролов, muted + playsInline (иначе браузеры режут автоплей),
 * зациклено. Класс стилей — снаружи (cover-раскладка у каждого виджета своя).
 * Кеш баннеров — общий (Петя прогрел, Вася мгновенно), skeleton пока грузится.
 */
"use client";

import { useEffect, useRef, useState } from "react";

import styles from "./BannerMedia.module.css";

const VIDEO_RE = /\.(mp4|webm|mov)(\?|#|$)/i;

/**
 * Вечный клиентский кеш: какие URL уже грузились — скелетон не показываем.
 * localStorage (не session): переживает закрытие вкладки, срока годности нет —
 * ссылки на картинки коллекций неизменны, «протухать» тут нечему.
 * Сам файл картинки дополнительно лежит в HTTP-кеше браузера/CDN.
 */
const bannerCache = new Map<string, boolean>();
const LS_KEY = "opensea:bannerCache";
const LS_CAP = 500;

function readStored(): string[] {
  try {
    if (typeof window === "undefined") return [];
    // Миграция со старого session-ключа (одно чтение — дальше только local).
    const local = window.localStorage.getItem(LS_KEY);
    if (local) {
      const arr = JSON.parse(local) as string[];
      return Array.isArray(arr) ? arr : [];
    }
    const ses = window.sessionStorage.getItem(LS_KEY);
    if (ses) {
      const arr = JSON.parse(ses) as string[];
      if (Array.isArray(arr) && arr.length > 0) {
        try {
          window.localStorage.setItem(LS_KEY, JSON.stringify(arr.slice(-LS_CAP)));
        } catch {
          /* ignore */
        }
        return arr;
      }
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Локальное хранилище видео (IndexedDB): HTTP-кеш видео ненадёжен
 * (докачка без Range, вытеснение больших файлов) — после перезагрузки
 * браузер качает 11–27 МБ заново. Кладём файл сюда один раз —
 * следующий показ идёт с диска мгновенно, сеть вообще не дёргается.
 */
const IDB_DB = "opensea-media";
const IDB_STORE = "video";

function idbOpen(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(IDB_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(url: string): Promise<Blob | null> {
  try {
    const db = await idbOpen();
    if (!db) return null;
    const tx = db.transaction(IDB_STORE, "readonly");
    const hit = await new Promise<Blob | null>((resolve) => {
      const q = tx.objectStore(IDB_STORE).get(url);
      q.onsuccess = () => resolve((q.result as Blob) ?? null);
      q.onerror = () => resolve(null);
    });
    db.close();
    return hit instanceof Blob ? hit : null;
  } catch {
    return null;
  }
}

async function idbPut(url: string, blob: Blob): Promise<void> {
  try {
    const db = await idbOpen();
    if (!db) return;
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(blob, url);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    /* приватный режим/квота — переживём без локального кеша */
  }
}

function isPersisted(src: string): boolean {
  try {
    if (bannerCache.has(src)) return true;
    return readStored().includes(src);
  } catch {
    return false;
  }
}
function persist(src: string): void {
  bannerCache.set(src, true);
  try {
    const arr = readStored();
    if (!arr.includes(src)) {
      arr.push(src);
      const cut = arr.slice(-LS_CAP);
      window.localStorage.setItem(LS_KEY, JSON.stringify(cut));
    }
  } catch {
    /* приватный режим/квота — не страшно, останется память вкладки */
  }
}

export function isVideoUrl(url: string): boolean {
  return VIDEO_RE.test(url);
}

export function BannerMedia({
  src,
  className,
  priority = false,
  poster,
}: {
  src: string;
  className?: string;
  /** P2-9: только первый видимый баннер — high/eager, остальные lazy. */
  priority?: boolean;
  /**
   * Постер для видео-баннеров: тяжёлое видео (десятки МБ) качается долго,
   * чтобы не висел чёрный экран — сразу показываем картинку.
   */
  poster?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  /**
   * Видео под троттлингом CDN не только падает с ошибкой, но и ВИСНЕТ
   * молча (нет данных, нет ошибки, нет таймаута у тега) — это и есть
   * «чёрный экран после перезагрузки». Лечим двумя контурами:
   * ошибка → повтор, тишина 8с → тоже повтор; после 5 попыток —
   * статичный постер вместо вечной темноты (чёрного экрана не будет никогда).
   */
  const [videoTry, setVideoTry] = useState(0);
  const [videoDead, setVideoDead] = useState(false);
  /**
   * Локальный файл видео (blob URL из IndexedDB): если есть — играем
   * сразу с диска, сеть не ждём вообще. Нет — стримим и кладём в запас.
   */
  const [videoLocal, setVideoLocal] = useState<string | null>(null);
  const loadedRef = useRef(false);
  loadedRef.current = loaded;

  useEffect(() => {
    setVideoTry(0);
    setVideoDead(false);
    setVideoLocal(null);
    // Мгновенный рестарт: файл уже лежит локально — играем с диска.
    if (isVideoUrl(src)) {
      let alive = true;
      void idbGet(src).then((blob) => {
        if (!alive || !blob) return;
        try {
          setVideoLocal(URL.createObjectURL(blob));
        } catch {
          /* ignore */
        }
      });
      return () => {
        alive = false;
      };
    }
  }, [src]);

  // Чистим blob URL, чтобы не текла память вкладки.
  useEffect(
    () => () => {
      if (videoLocal) {
        try {
          URL.revokeObjectURL(videoLocal);
        } catch {
          /* ignore */
        }
      }
    },
    [videoLocal],
  );

  const isVideoStatic = isVideoUrl(src);
  useEffect(() => {
    if (!isVideoStatic || videoDead) return;
    // Сторож тишины: данные не пошли за 8с — дёргаем повтор.
    const timer = setTimeout(() => {
      if (!loadedRef.current) {
        setVideoTry((t) => {
          if (t >= 5) {
            setVideoDead(true);
            return t;
          }
          return t + 1;
        });
      }
    }, 8000);
    return () => clearTimeout(timer);
  }, [src, videoTry, videoDead, isVideoStatic]);

  useEffect(() => {
    if (isPersisted(src)) {
      // кеш есть — но всё равно проверим декод, чтобы не было щели.
      // Видео через new Image() не проверяем: он мгновенно падает в onerror
      // и помечает «готово» при чёрном экране — было причиной вечной
      // темноты после перезагрузки. Видео ждёт свои onLoadedData.
      if (isVideoUrl(src)) {
        setLoaded(false);
        return;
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
    if (priority) {
      // @ts-ignore
      img.fetchPriority = "high";
    } else {
      // @ts-ignore
      img.fetchPriority = "low";
      img.loading = "lazy";
    }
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
      {isVideo && !videoDead ? (
        <video
          key={`${videoLocal ?? src}#${videoTry}`}
          src={videoLocal ?? src}
          poster={poster}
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
            // В запас на следующий раз: докачиваем файл целиком в IndexedDB
            // (только если его там ещё нет — иначе двойной трафик).
            if (!videoLocal) {
              void (async () => {
                try {
                  const res = await fetch(src);
                  if (!res.ok) return;
                  const blob = await res.blob();
                  if (blob.size > 0) await idbPut(src, blob);
                } catch {
                  /* сеть/квота — переживём */
                }
              })();
            }
          }}
          onError={() => {
            // Скелетон НЕ прячем, в кеш НЕ пишем — повторяем запрос c паузой.
            setVideoTry((t) => {
              if (t >= 5) {
                setVideoDead(true);
                return t;
              }
              return t + 1;
            })}
          }
        />
      ) : isVideo && videoDead && poster ? (
        // Видео сдалось после 5 попыток — показываем постер, а не темноту.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          onLoad={() => setLoaded(true)}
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
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          aria-hidden="true"
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          // @ts-ignore
          fetchPriority={priority ? "high" : "low"}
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
