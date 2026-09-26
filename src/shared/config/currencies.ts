/**
 * Валюты сайта — ЧИСТЫЙ модуль (импортят и сервер, и клиент).
 *
 * `defaultCurrency` выбирает админ в «Кастомизации», хранится в appearance.
 * Сейчас валюта подписывает суммы в админке (лимиты) и превью; полный
 * пересчёт витрины с курсами — отдельная задача (моки цен пока рублёвые).
 */

export const CURRENCIES = ["USD", "EUR", "RUB", "UAH", "KZT", "GBP", "TRY", "AED", "CNY"] as const;

export type Currency = (typeof CURRENCIES)[number];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && (CURRENCIES as readonly string[]).includes(value);
}

/** Знак валюты для кнопок и цен */
export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  USD: "$",
  EUR: "€",
  RUB: "₽",
  UAH: "₴",
  KZT: "₸",
  GBP: "£",
  TRY: "₺",
  AED: "د.إ",
  CNY: "¥",
};

/** Кука личного выбора валюты (как язык/тема: сервер рендерит сразу) */
export const CURRENCY_COOKIE = "opensea-currency";
