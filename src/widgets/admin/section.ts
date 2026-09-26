/**
 * Разделы админки — ОБЩИЙ чистый модуль (без "use client").
 *
 * Почему отдельно от AdminScreen: начальный раздел вычисляет СЕРВЕР
 * (page.tsx читает ?section= до отрисовки и отдаёт в AdminScreen пропсом) —
 * так после перезагрузки первый же кадр рисует нужный раздел, а не
 * дефолтную статистику с последующим миганием. Сервер не может
 * импортировать хелперы из "use client"-модуля, поэтому истина живёт здесь.
 */

export type AdminSection = "stats" | "clients" | "bulk" | "promo" | "settings" | "customize";

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  "stats",
  "clients",
  "bulk",
  "promo",
  "settings",
  "customize",
];

const SECTION_SET = new Set<string>(ADMIN_SECTIONS);

/** Строгая проверка сырого значения (query/localStorage) — мусор даёт null */
export function parseAdminSection(value: unknown): AdminSection | null {
  return typeof value === "string" && SECTION_SET.has(value) ? (value as AdminSection) : null;
}

/** Последний открытый раздел (перезагрузка и повторный вход без query) */
export const ADMIN_SECTION_STORAGE_KEY = "opensea-admin-section";

export function readStoredAdminSection(): AdminSection | null {
  try {
    if (typeof window === "undefined") return null;
    return parseAdminSection(window.localStorage.getItem(ADMIN_SECTION_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function storeAdminSection(id: AdminSection): void {
  try {
    window.localStorage.setItem(ADMIN_SECTION_STORAGE_KEY, id);
  } catch {
    /* приватный режим — переживём без запоминания */
  }
}
