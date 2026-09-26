/**
 * Крошечные хелперы для cookie на клиенте (провайдеры темы/акцента, автотема).
 *
 * Сервер читает cookie через `next/headers`, а в `"use client"` его нет —
 * поэтому здесь прямой `document.cookie`. Все функции молча терпят
 * отсутствие DOM (SSR-пререндер) — возвращают undefined / ничего не пишут.
 */
"use client";

/** Прочитать куку по имени. Нет такой — undefined. */
export function readCookie(name: string): string | undefined {
  try {
    if (typeof document === "undefined") return undefined;
    const found = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${name}=`));
    return found ? decodeURIComponent(found.slice(name.length + 1)) : undefined;
  } catch {
    return undefined;
  }
}

/** Записать куку на год, видна всему сайту (path=/, SameSite=Lax). */
export function writeCookie(name: string, value: string): void {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* cookie недоступны — выбор просто не сохранится */
  }
}

/** Удалить куку (чистка легаси-значений без manual-флага). */
export function deleteCookie(name: string): void {
  try {
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  } catch {
    /* нечего чистить */
  }
}
