"use client";

/**
 * Иконка сети: логотип с llamao; пока грузится (или упал) — скелет-кружок,
 * а не цветная точка и не буква.
 */
import { useEffect, useState } from "react";
import styles from "./ChainIcon.module.css";

/** Исключения имён llamao (как в server/chains.ts). */
const LLAMA_FIX: Record<string, string> = { bnb: "bsc" };

export function chainIconUrl(chain: string): string {
  const key = (LLAMA_FIX[chain.toLowerCase()] ?? chain).toLowerCase();
  return `https://icons.llamao.fi/icons/chains/rsz_${key}.jpg`;
}

export function ChainIcon({
  chain,
  size = 22,
  label,
}: {
  chain: string;
  size?: number;
  label?: string;
}) {
  const [ok, setOk] = useState<boolean | null>(null);
  const url = chainIconUrl(chain);

  useEffect(() => {
    setOk(null);
    const img = new window.Image();
    img.decoding = "async";
    img.src = url;
    img.onload = () => setOk(true);
    img.onerror = () => setOk(false);
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [url]);

  const style = { width: size, height: size } as const;
  if (ok === true) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={label ?? chain} className={styles.icon} style={style} />;
  }
  return <span className={styles.skel} style={style} aria-label={label ?? chain} />;
}
