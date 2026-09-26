/**
 * Курсы нативных монет → USD (CoinGecko, бесплатно и без ключа).
 *
 * ЗАЧЕМ: OpenSea отдаёт флор/объёмы в родных единицах (ETH, SOL...),
 * а витрина показывает доллары как в оригинале. Один батч-запрос на все
 * монеты раз в 10 мин (кеш в памяти) — лимитов бесплатного тарифа хватает.
 * Стейблы (USDC/USDT) = 1 без запроса. Нет курса — вызывающий оставляет
 * родные единицы с символом (см. server/opensea.ts).
 *
 * + утилита прямого курса: target/USD из того же источника (для
 * личного выбора валюты — инверсия USD/target).
 */
import "server-only";

const GECKO_TTL_MS = 10 * 60 * 1000;

/** Символ сети → id в CoinGecko */
const COIN_IDS: Record<string, string> = {
  ETH: "ethereum",
  WETH: "ethereum",
  SOL: "solana",
  WSOL: "solana",
  MATIC: "matic-network",
  AVAX: "avalanche-2",
  ARB: "arbitrum",
  OP: "optimism",
  BNB: "binancecoin",
  BASE: "ethereum", // Base gas — тот же ETH
};

let cache: { at: number; rates: Record<string, number> } | null = null;
/** Один полёт на всех: без этого 30 параллельных enrich устраивают 30 запросов и ловят 429 */
let inflight: Promise<Record<string, number>> | null = null;

async function fetchRates(): Promise<Record<string, number>> {
  const now = Date.now();
  if (cache && now - cache.at < GECKO_TTL_MS) return cache.rates;
  inflight ??= (async () => {
    const ids = [...new Set(Object.values(COIN_IDS))].join(",");
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`,
      { signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) throw new Error(`gecko: ${res.status}`);
    const data = (await res.json()) as Record<string, { usd?: unknown }>;
    const rates: Record<string, number> = {};
    for (const [symbol, id] of Object.entries(COIN_IDS)) {
      const v = data[id]?.usd;
      if (typeof v === "number" && Number.isFinite(v) && v > 0) rates[symbol] = v;
    }
    // Стейблы всегда 1:0 с долларом
    rates.USDC = 1;
    rates.USDT = 1;
    cache = { at: Date.now(), rates };
    return rates;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Курс символа к USD. null — нет курса (показывать родные единицы). */
export async function getUsdRate(symbol: string | undefined): Promise<number | null> {
  if (!symbol) return null;
  if (/^USD[A-Z]*$/.test(symbol.toUpperCase())) return 1;
  try {
    const rates = await fetchRates();
    return rates[normalize(symbol)] ?? null;
  } catch {
    return null;
  }
}

/** Курс выбранной валюты к USD (в USD за 1 единицу). null — нет курса. */
export async function getCurrencyRateToUsd(currency: string | undefined): Promise<number | null> {
  if (!currency) return null;
  return getUsdRate(currency);
}

function normalize(symbol: string): string {
  return symbol.toUpperCase();
}
