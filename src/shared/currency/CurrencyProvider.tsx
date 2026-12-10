/**
 * Провайдер валюты цен + хук `useCurrency()`.
 *
 * ```tsx
 * const { currency, setCurrency, fmtUsd, fmtUsdCents, fmtMcap } = useCurrency();
 * fmtUsd(218.26); // "$218.26" | "19 644,34 ₽" | ...
 * ```
 *
 * КАК УСТРОЕНО (как язык/тема):
 * - Источник правды — cookie `opensea-currency`. Сервер (layout) читает её
 *   ДО отрисовки и отдаёт `initialCurrency` — первый рендер уже правильный.
 * - `setCurrency` пишет ту же cookie (год) — переживает перезагрузки.
 * - Курсы — CoinGecko (`tether` ко всем фиатам, один запрос на загрузку,
 *   модуль-кеш): USD→цель. Нет курса — показываем USD как раньше.
 * - Конвертируем ТОЛЬКО долларовые суммы (балансы, mcap, флоры живья).
 *   Рублёвые моки (formatPrice) не трогаем — у них другая база.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  CURRENCIES,
  CURRENCY_COOKIE,
  CURRENCY_SYMBOLS,
  isCurrency,
  type Currency,
} from "@/shared/config/currencies";
import { formatMoney as baseMoney } from "@/shared/lib/format";

type Rates = Partial<Record<Currency, number>>;

/** Один запрос на загрузку для всех (модуль-кеш переживает ремаунты) */
let ratesPromise: Promise<Rates> | null = null;

function loadRates(): Promise<Rates> {
  if (!ratesPromise) {
    ratesPromise = (async () => {
      // Основной источник — currency-api (поддерживает KZT и все наши фиаты)
      try {
        const res = await fetch(
          "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
          { signal: AbortSignal.timeout(8000) },
        );
        if (res.ok) {
          const data = (await res.json()) as { usd?: Record<string, unknown> };
          const out: Rates = { USD: 1 };
          for (const c of CURRENCIES) {
            const v = data.usd?.[c.toLowerCase()];
            if (typeof v === "number" && Number.isFinite(v) && v > 0) out[c] = v;
          }
          // KZT точно есть, но если вдруг нет — фолбэк на CoinGecko ниже
          if (out.KZT) return out;
        }
      } catch {
        /* пробуем CoinGecko как фолбэк */
      }
      try {
        const vs = ["usd", "rub", "eur", "uah", "kzt", "gbp", "try", "aed", "cny"].join(",");
        const res = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=${vs}`,
          { signal: AbortSignal.timeout(8000) },
        );
        if (!res.ok) return {};
        const data = (await res.json()) as { tether?: Record<string, unknown> };
        const out: Rates = { USD: 1 };
        for (const c of CURRENCIES) {
          const v = data.tether?.[c.toLowerCase()];
          if (typeof v === "number" && Number.isFinite(v) && v > 0) out[c] = v;
        }
        return out;
      } catch {
        ratesPromise = null; // следующий вызов попробует снова
        return {};
      }
    })();
  }
  return ratesPromise;
}

const en2 = (v: number) =>
  Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ru2 = (v: number) =>
  Math.abs(v).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Знак минуса — обычный дефис (как в formatUsd), без типографики */
const signOf = (v: number) => (v < 0 ? "-" : "");

interface CurrencyState {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  /** USD-сумма → строка в выбранной валюте */
  fmtUsd: (usd: number) => string;
  /** Центы USD (балансы/операции) → строка */
  fmtUsdCents: (cents: number) => string;
  /** Капитализация USD → "$75.2M"/эквивалент */
  fmtMcap: (usd: number) => string;
  /**
   * Деньги коллекции: символ USD — конверт, иначе старый формат
   * (RUB-моки и родные единицы без курса). Замена formatMoney 1-в-1.
   */
  fmtMoney: (value: number, symbol?: string) => string;
  /** Курсы подтянулись (до этого — USD как раньше) */
  ready: boolean;
}

const Ctx = createContext<CurrencyState | null>(null);

export function CurrencyProvider({
  children,
  initialCurrency,
}: {
  children: ReactNode;
  /** Валюта из cookie, прочитанная сервером. Без неё — USD. */
  initialCurrency?: Currency;
}) {
  const [currency, setCurrencyState] = useState<Currency>(
    initialCurrency && isCurrency(initialCurrency) ? initialCurrency : "USD",
  );
  const [rates, setRates] = useState<Rates>({ USD: 1 });

  // №12: на USD курсы не качаем вообще (конвертить нечего) — ноль запросов
  // в обменник. Подтянутся лениво при первом выборе другой валюты.
  useEffect(() => {
    if (currency === "USD") return;
    let alive = true;
    void loadRates().then((r) => alive && setRates((prev) => ({ ...prev, ...r })));
    return () => {
      alive = false;
    };
  }, [currency]);

  const setCurrency = useCallback((next: Currency) => {
    if (!isCurrency(next)) return;
    setCurrencyState(next);
    try {
      document.cookie = `${CURRENCY_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      /* cookie недоступны — выбор не сохранится */
    }
  }, []);

  const convert = useCallback(
    (usd: number): { value: number; symbol: string } => {
      if (currency === "USD") return { value: usd, symbol: "$" };
      const rate = rates[currency];
      if (typeof rate !== "number") return { value: usd, symbol: "$" };
      return { value: usd * rate, symbol: CURRENCY_SYMBOLS[currency] };
    },
    [currency, rates],
  );

  const fmtUsd = useCallback(
    (usd: number) => {
      const { value, symbol } = convert(usd);
      if (symbol === "$") return `${signOf(usd)}$${en2(value)}`;
      return `${signOf(usd)}${ru2(value)} ${symbol}`;
    },
    [convert],
  );

  const fmtUsdCents = useCallback((cents: number) => fmtUsd(cents / 100), [fmtUsd]);

  const fmtMcap = useCallback(
    (usd: number) => {
      const { value, symbol } = convert(usd);
      const trim = (n: number) => String(parseFloat(n.toFixed(1)));
      const prefix = symbol === "$" ? "$" : "";
      const suffix = symbol === "$" ? "" : ` ${symbol}`;
      if (value >= 1_000_000_000) return `${prefix}${trim(value / 1_000_000_000)}B${suffix}`;
      if (value >= 1_000_000) return `${prefix}${trim(value / 1_000_000)}M${suffix}`;
      if (value >= 1_000) return `${prefix}${trim(value / 1_000)}K${suffix}`;
      return `${prefix}${trim(value)}${suffix}`;
    },
    [convert],
  );

  const value = useMemo<CurrencyState>(
    () => ({
      currency,
      setCurrency,
      fmtUsd,
      fmtUsdCents,
      fmtMcap,
      fmtMoney: (v: number, symbol?: string) => (symbol === "USD" ? fmtUsd(v) : baseMoney(v, symbol)),
      ready: Object.keys(rates).length > 1,
    }),
    [currency, setCurrency, fmtUsd, fmtUsdCents, fmtMcap, rates],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurrency(): CurrencyState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCurrency must be used inside <CurrencyProvider>");
  return ctx;
}
