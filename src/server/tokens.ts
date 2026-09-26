/**
 * Живые трендовые токены (api.opensea.io/v2/tokens) — ТОЛЬКО СЕРВЕР.
 *
 * Тот же контракт, что у коллекций: ключ не светим (клиент ходит через
 * прокси `/api/tokens`), кеш в памяти, любая ошибка — моки у вызывающего.
 * Спарклайны — настоящие (OHLCV за сутки, часовые свечи).
 */
import "server-only";

import { osFetch, mapLimit } from "./opensea";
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
const ohlcvCache = new Map<string, { at: number; spark: number[] }>();
const changesCache = new Map<string, { at: number; c1h: number; c30d: number }>();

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

/** Свечи за сутки → массив закрытий для спарклайна (пусто — ровная линия цены) */
async function fetchSpark(chain: string, address: string, fallbackPrice: number): Promise<number[]> {
  const key = `spark:${chain}:${address}`;
  const now = Date.now();
  const hit = ohlcvCache.get(key);
  if (hit && now - hit.at < OHLCV_TTL_MS) return hit.spark;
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
    ohlcvCache.set(key, { at: now, spark });
    return spark;
  } catch {
    return [fallbackPrice, fallbackPrice];
  }
}

/** Изменение за 1H и 30D из OHLCV (best-effort, кэшируется) */
async function fetchChanges(
  chain: string,
  address: string,
  fallback24h: number,
): Promise<{ c1h: number; c30d: number }> {
  const key = `${chain}:${address}`;
  const now = Date.now();
  const hit = changesCache.get(key);
  if (hit && now - hit.at < OHLCV_TTL_MS) return { c1h: hit.c1h, c30d: hit.c30d };
  try {
    const p1h = osFetch(
      `/chain/${encodeURIComponent(chain)}/token/${encodeURIComponent(address)}/ohlcv?start_time=${encodeURIComponent(new Date(now - 2 * 3600 * 1000).toISOString())}&bucket_size=1h`,
    ) as Promise<{ candles?: OsCandle[] }>;
    const p30d = osFetch(
      `/chain/${encodeURIComponent(chain)}/token/${encodeURIComponent(address)}/ohlcv?start_time=${encodeURIComponent(new Date(now - 30 * 24 * 3600 * 1000).toISOString())}&bucket_size=1d`,
    ) as Promise<{ candles?: OsCandle[] }>;
    const [d1h, d30d] = await Promise.all([p1h.catch(() => ({ candles: [] })), p30d.catch(() => ({ candles: [] }))]);
    const closes1h = (Array.isArray(d1h.candles) ? d1h.candles : [])
      .map((c) => Number(c.close))
      .filter((v) => Number.isFinite(v) && v > 0);
    const closes30d = (Array.isArray(d30d.candles) ? d30d.candles : [])
      .map((c) => Number(c.close))
      .filter((v) => Number.isFinite(v) && v > 0);
    const c1h =
      closes1h.length >= 2
        ? ((closes1h[closes1h.length - 1]! - closes1h[0]!) / closes1h[0]!) * 100
        : fallback24h * 0.15;
    const c30d =
      closes30d.length >= 2
        ? ((closes30d[closes30d.length - 1]! - closes30d[0]!) / closes30d[0]!) * 100
        : fallback24h * 2.2;
    const out = { c1h: clamp(c1h), c30d: clamp(c30d) };
    changesCache.set(key, { at: now, ...out });
    return out;
  } catch {
    return { c1h: clamp(fallback24h * 0.15), c30d: clamp(fallback24h * 2.2) };
  }
}

function clamp(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-9999, Math.min(9999, Math.round(v * 10) / 10));
}

const num = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

export async function listTokensServer(limit = 8): Promise<Token[]> {
  return swr(`tokens:${limit}`, 30 * 60 * 1000, () => fetchTokensUncached(limit));
}

async function fetchTokensUncached(limit: number): Promise<Token[]> {
  try {
    const raw = await fetchTrendingTokens(limit);
    const items = raw.slice(0, limit);
    const sparks = await mapLimit(items, OHLCV_CONCURRENCY, (t) =>
      fetchSpark(
        typeof t.chain === "string" ? t.chain : "ethereum",
        typeof t.address === "string" ? t.address : "",
        Number(t.usd_price) || 0,
      ),
    );
    const changes = await mapLimit(items, OHLCV_CONCURRENCY, (t) =>
      fetchChanges(
        typeof t.chain === "string" ? t.chain : "ethereum",
        typeof t.address === "string" ? t.address : "",
        num(t.price_change_24h),
      ),
    );
    const seen = new Set<string>();
    return items.map((t, i) => {
      const address = typeof t.address === "string" ? t.address : "";
      const chain = mapChain(typeof t.chain === "string" ? t.chain : undefined);
      const price = Number(t.usd_price);
      const ch = changes[i] ?? { c1h: 0, c30d: 0 };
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
        change: num(t.price_change_24h),
        spark: sparks[i] ?? [0, 0],
        chain,
        verified: t.is_verified === true,
        imageUrl:
          typeof t.image_url === "string" && t.image_url !== "" ? t.image_url : undefined,
        priceUsd: Number.isFinite(price) ? price : 0,
        change1h: ch.c1h,
        change1d: num(t.price_change_24h),
        change30d: ch.c30d,
        vol1d: num(t.volume_24h),
        fdvUsd: num(t.market_cap_usd, num(t.volume_24h)),
      };
    });
  } catch {
    return mockTokens.slice(0, limit).map((tk) => ({
      ...tk,
      priceUsd: tk.mcapUsd / 1_000_000 || 0,
      change1h: tk.change * 0.15,
      change1d: tk.change,
      change30d: tk.change * 2.2,
      vol1d: tk.mcapUsd * 0.1,
      fdvUsd: tk.mcapUsd,
    }));
  }
}
