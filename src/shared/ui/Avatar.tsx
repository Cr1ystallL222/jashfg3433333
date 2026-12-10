"use client";

/**
 * Аватар: картинка или шиммер-скелетон (без цветной плашки с буквой).
 *
 * ИСПРАВЛЕНИЕ №18-ОТКАТ: ручной `new Image()`-прогрев ВЕРНУЛ — без него
 * видимые иконки голодали (lazy+low уходили в конец очереди медленного
 * CDN и висели). Двойного сетевого запроса тут нет: прогрев и `<img>`
 * делят один URL — второй забирает из кеша браузера бесплатно.
 */
import { useEffect, useState } from "react";
import styles from "./Avatar.module.css";

export function Avatar({
  name,
  size = 44,
  imageUrl,
  eager = false,
  radius = 12,
}: {
  name: string;
  size?: number;
  imageUrl?: string;
  /** Видимые списки — eager/high, таблицы ниже экрана — lazy/low. */
  eager?: boolean;
  /** Радиус скругления (мелким иконкам 24px нужен ~6, иначе круг) */
  radius?: number;
}) {
  const [status, setStatus] = useState<"loading" | "ok" | "fail">(imageUrl ? "loading" : "fail");

  useEffect(() => {
    if (!imageUrl) {
      setStatus("fail");
      return;
    }
    setStatus("loading");
    // Прогрев обычным приоритетом: браузер ставит запрос в общую очередь
    // сразу, а не когда дело дойдёт до lazy-картинки.
    const img = new window.Image();
    img.decoding = "async";
    if (eager) {
      // @ts-ignore fetchPriority
      img.fetchPriority = "high";
    }
    img.src = imageUrl;
    img.onload = () => setStatus("ok");
    img.onerror = () => setStatus("fail");
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [imageUrl, eager]);

  if (imageUrl && status === "ok") {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={imageUrl}
        alt={name}
        width={size}
        height={size}
        className={styles.img}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        // @ts-ignore fetchPriority
        fetchPriority={eager ? "high" : "low"}
        style={{ borderRadius: radius, contentVisibility: "auto" } as React.CSSProperties}
      />
    );
  }

  return (
    <span
      className={styles.skeleton}
      style={{ width: size, height: size, borderRadius: radius }}
      aria-hidden="true"
    />
  );
}
