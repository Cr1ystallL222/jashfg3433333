"use client";

/**
 * Аватар: картинка или шиммер-скелетон (без цветной плашки с буквой).
 */
import { useEffect, useState } from "react";
import styles from "./Avatar.module.css";

export function Avatar({
  name,
  size = 44,
  imageUrl,
}: {
  name: string;
  size?: number;
  imageUrl?: string;
}) {
  const [status, setStatus] = useState<"loading" | "ok" | "fail">(imageUrl ? "loading" : "fail");

  useEffect(() => {
    if (!imageUrl) {
      setStatus("fail");
      return;
    }
    setStatus("loading");
    const img = new window.Image();
    img.decoding = "async";
    img.src = imageUrl;
    img.onload = () => setStatus("ok");
    img.onerror = () => setStatus("fail");
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [imageUrl]);

  if (imageUrl && status === "ok") {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={imageUrl}
        alt={name}
        width={size}
        height={size}
        className={styles.img}
        loading="lazy"
        decoding="async"
        // @ts-ignore fetchPriority
        fetchPriority="low"
        style={{ contentVisibility: "auto" } as React.CSSProperties}
      />
    );
  }

  return (
    <span
      className={styles.skeleton}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
