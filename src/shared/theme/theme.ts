/**
 * Константы темы — ЧИСТЫЙ модуль без "use client".
 *
 * Почему отдельно от провайдера: серверный layout читает THEME_COOKIE
 * до отрисовки (SSR сразу в нужной теме, без вспышки). Значения,
 * импортированные сервером из "use client"-модулей, превращаются
 * в прокси-заглушки — с языком (LANG_COOKIE) уже обжигались,
 * поэтому константы живут здесь.
 */

export const THEME_COOKIE = "opensea-theme";

export type Theme = "dark" | "light";

/** Проверка сырого значения из cookie — мусор отсекаем в dark */
export function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

/**
 * Маркер ручного выбора темы. Есть `=1` — юзер хоть раз переключал тему
 * сам (тумблер/сайдбар), автотема по времени его больше не трогает.
 * Нет — тему ему можно назначать (дефолт админа + авто по часам).
 */
export const THEME_MANUAL_COOKIE = "opensea-theme-manual";

/**
 * Маркер системной темы (`=1` — следовать за ОС через
 * `prefers-color-scheme`, ручной выбор и автотема по часам не трогают).
 * Ставится третьей кнопкой (половинка) в статус-строке.
 */
export const THEME_SYSTEM_COOKIE = "opensea-theme-system";

/**
 * Заводская тема — была зашита в код до админских дефолтов.
 * Нужна для миграции: кука `opensea-theme` без флага и со значением,
 * отличным от заводского, означает ручной выбор, сделанный до переезда
 * на флаги (тогда кука писалась при каждом маунте и ни о чём не говорила).
 */
export const FACTORY_THEME: Theme = "dark";

/**
 * День в авторежиме: [dayStart, dayEnd) — светлая тема, иначе тёмная.
 * Переход через полночь держит (напр. 8 → 2: светлая 8:00–2:00).
 * dayStart === dayEnd запрещён валидацией (см. server/appearance.ts).
 */
export function isLightHour(hour: number, dayStart: number, dayEnd: number): boolean {
  const h = Math.floor(hour);
  if (dayStart < dayEnd) return h >= dayStart && h < dayEnd;
  return h >= dayStart || h < dayEnd;
}
