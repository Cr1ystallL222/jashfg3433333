/**
 * Плавные переходы между страницами без библиотек.
 *
 * Как работает: обёртка keyed by `pathname` — при каждой смене роута
 * React монтирует новый div и CSS-анимация `pageIn` проигрывается заново
 * (fade + лёгкий подъём, 280ms). Смена query (`?q=...`) ключ не меняет —
 * фильтр коллекций не мигает при печати.
 *
 * Уважаем `prefers-reduced-motion`: у людей с отключённой анимацией
 * в ОС — никакого движения.
 */
"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import styles from "./PageTransition.module.css";

export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className={styles.enter}>
      {children}
    </div>
  );
}
