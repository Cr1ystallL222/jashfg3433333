/**
 * Живые трендовые токены (api.opensea.io/v2/tokens) — ТОЛЬКО СЕРВЕР.
 *
 * Тот же контракт, что у коллекций: ключ не светим (клиент ходит через
 * прокси `/api/tokens`), кеш в памяти, любая ошибка — моки у вызывающего.
 * Спарклайны — настоящие (OHLCV за сутки, часовые свечи).
 */
import "server-only";

import { cdnWidth, osFetch, mapLimit } from "./opensea";
import { swr } from "./cache";
import type { Chain, Token } from "@/entities/token/types";
import { mockTokens } from "@/entities/token/mocks";

const TOKENS_TTL_MS = 60 * 60 * 1000;
const OHLCV_TTL_MS = 30 * 60 * 1000;
const OHLCV_CONCURRENCY = 8;

interface OsToken {
  address?: string;
  chain?: string;
  name?: string;
  symbol?: string;
  image_url?: string | null;
  is_verified?: boolean;
  market_cap_usd?: number;
  price_change_24h?: number;
  usd_price?: string | number;
  volume_24h?: number;
}

interface OsCandle {
  /** Цена закрытия в USD — едет строкой, приводим через Number() */
  close?: number | string;
}

/** Наши 8 сетей, остальное — в ethereum (комментарий вместо потери токена) */
function mapChain(chain: string | undefined): Chain {
  switch ((chain ?? "").toLowerCase()) {
    case "ethereum":
    case "solana":
    case "base":
    case "polygon":
    case "arbitrum":
    case "optimism":
    case "avalanche":
    case "bnb":
      return chain as Chain;
    default:
      return "ethereum";
  }
}

let trendingCache: { at: number; items: OsToken[] } | null = null;
/**
 * №1: один OHLCV-запрос на токен вместо трёх.
 * Суточные часовые свечи дают и спарклайн, и точное изменение за 1ч
 * (два последних закрытия). Изменение за 30д отдельным запросом больше
 * не тянем — оценка от 24ч (как раньше было при отсутствии данных).
 */
const ohlcvCache = new Map<string, { at: number; spark: number[]; c1h: number }>();
/** №8: ободок на ведёрко — больше 1000 токенов не держим, старые выкидываем (подтянутся заново). */
const OHLCV_CAP = 1000;

async function fetchTrendingTokens(limit: number): Promise<OsToken[]> {
  const now = Date.now();
  if (trendingCache && now - trendingCache.at < TOKENS_TTL_MS && trendingCache.items.length >= limit)
    return trendingCache.items;
  const data = (await osFetch(`/tokens/trending?limit=${Math.min(Math.max(limit, 1), 100)}`)) as {
    tokens?: OsToken[];
  };
  const items = Array.isArray(data.tokens) ? data.tokens.filter((t) => t && t.address) : [];
  if (items.length === 0) throw new Error("opensea: empty tokens");
  trendingCache = { at: now, items };
  return items;
}

/**
 * №1: один запрос свечей за сутки → спарклайн + точное изменение за 1ч.
 * Пусто/ошибка — ровная линия цены и оценка 1ч от 24ч (как раньше).
 */
async function fetchTokenCandles(
  chain: string,
  address: string,
  fallbackPrice: number,
  fallback24h: number,
): Promise<{ spark: number[]; c1h: number }> {
  const key = `candles:${chain}:${address}`;
  const now = Date.now();
  const hit = ohlcvCache.get(key);
  if (hit && now - hit.at < OHLCV_TTL_MS) return { spark: hit.spark, c1h: hit.c1h };
  try {
    const start = new Date(now - 24 * 3600 * 1000).toISOString();
    const data = (await osFetch(
      `/chain/${encodeURIComponent(chain)}/token/${encodeURIComponent(address)}/ohlcv?start_time=${encodeURIComponent(start)}&bucket_size=1h`,
    )) as { candles?: OsCandle[] };
    // Цены едут СТРОКАМИ ("0.0000026"), а не числами — приводим сами
    const closes = (Array.isArray(data.candles) ? data.candles : [])
      .map((c) => Number(c.close))
      .filter((v) => Number.isFinite(v) && v > 0);
    const spark = closes.length >= 2 ? closes : [fallbackPrice, fallbackPrice];
    // Изменение за 1ч — два последних часовых закрытия из тех же свечей
    const c1h =
      closes.length >= 2
        ? ((closes[closes.length - 1]! - closes[closes.length - 2]!) / closes[closes.length - 2]!) * 100
        : fallback24h * 0.15;
    const out = { spark, c1h: clamp(c1h) };
    if (ohlcvCache.size >= OHLCV_CAP && !ohlcvCache.has(key)) {
      const oldest = ohlcvCache.keys().next().value;
      if (oldest !== undefined) ohlcvCache.delete(oldest);
    }
    ohlcvCache.set(key, { at: now, ...out });
    return out;
  } catch {
    return { spark: [fallbackPrice, fallbackPrice], c1h: clamp(fallback24h * 0.15) };
  }
}

function clamp(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-9999, Math.min(9999, Math.round(v * 10) / 10));
}

const num = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

let lastTokensLiveAt = 0;
/**
 * Дыра частичного провала: тренд ок, а свечи отвалились (429) — токены
 * с плоскими заглушками кешировались как успех на 30 мин. Теперь такое
 * живёт 2 минуты и быстро заживает.
 */
let lastTokensFullAt = 0;

export async function listTokensServer(limit = 8): Promise<Token[]> {
  const now = Date.now();
  const live = now - lastTokensLiveAt < 30 * 60 * 1000;
  const full = now - lastTokensFullAt < 30 * 60 * 1000;
  // Моки после провала живья — всего на минуту, дальше повторная попытка.
  // v3 + метка mocks: провал НЕ пишется на диск (см. коллекции выше).
  const ttl = !live ? 60 * 1000 : full ? 30 * 60 * 1000 : 2 * 60 * 1000;
  try {
    return await swr(`tokens:${limit}:v3`, ttl, () => fetchTokensUncached(limit), {
      staleForever: true,
    });
  } catch (e) {
    const mocks = (e as { mocks?: Token[] })?.mocks;
    if (Array.isArray(mocks)) return mocks;
    throw e;
  }
}

async function fetchTokensUncached(limit: number): Promise<Token[]> {
  try {
    const raw = await fetchTrendingTokens(limit);
    lastTokensLiveAt = Date.now();
    const items = raw.slice(0, limit);
    // №1: один проход — по одному OHLCV-запросу на токен (было два прохода по 1+2).
    const candles = await mapLimit(items, OHLCV_CONCURRENCY, (t) =>
      fetchTokenCandles(
        typeof t.chain === "string" ? t.chain : "ethereum",
        typeof t.address === "string" ? t.address : "",
        Number(t.usd_price) || 0,
        num(t.price_change_24h),
      ),
    );
    // Полный комплект — настоящие свечи у большинства: иначе пометка
    // «неполно» и короткий TTL (2 мин), чтобы плоские линии зажили быстро.
    if (candles.filter((c) => c.spark.length > 2).length * 2 >= items.length) {
      lastTokensFullAt = Date.now();
    }
    const seen = new Set<string>();
    return items.map((t, i) => {
      const address = typeof t.address === "string" ? t.address : "";
      const chain = mapChain(typeof t.chain === "string" ? t.chain : undefined);
      const price = Number(t.usd_price);
      const cd = candles[i] ?? { spark: [0, 0], c1h: 0 };
      const chg24 = num(t.price_change_24h);
      const baseSlug = `${chain}-${address.slice(2, 10).toLowerCase() || i}`;
      let slug = baseSlug;
      let n = 1;
      while (seen.has(slug)) slug = `${baseSlug}-${n++}`;
      seen.add(slug);
      return {
        slug,
        name: typeof t.name === "string" && t.name !== "" ? t.name : "Unknown",
        symbol: typeof t.symbol === "string" && t.symbol !== "" ? t.symbol : "???",
        mcapUsd: num(t.market_cap_usd, num(t.volume_24h)),
        change: chg24,
        spark: cd.spark,
        chain,
        verified: t.is_verified === true,
        // Аватар токена ужатый (полный вес в списке из 12 ни к чему).
        imageUrl: cdnWidth(t.image_url, 128),
        priceUsd: Number.isFinite(price) ? price : 0,
        change1h: cd.c1h,
        change1d: chg24,
        // №1: 30д отдельным запросом больше не тянем — оценка от 24ч
        change30d: clamp(chg24 * 2.2),
        vol1d: num(t.volume_24h),
        fdvUsd: num(t.market_cap_usd, num(t.volume_24h)),
      };
    });
  } catch {
    // Моки с меткой — отдаются без кеширования (иначе отравляют диск).
    const err = new Error("opensea: fallback token mocks") as Error & { mocks: Token[] };
    err.mocks = mockTokens.slice(0, limit).map((tk) => ({
      ...tk,
      priceUsd: tk.mcapUsd / 1_000_000 || 0,
      change1h: tk.change * 0.15,
      change1d: tk.change,
      change30d: clamp(tk.change * 2.2),
      vol1d: tk.mcapUsd * 0.1,
      fdvUsd: tk.mcapUsd,
    }));
    throw err;
  }
}
