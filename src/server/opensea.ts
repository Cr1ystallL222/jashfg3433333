/**
 * Живые данные OpenSea (api.opensea.io/v2) — ТОЛЬКО СЕРВЕР.
 *
 * ПОЧЕМУ ОТДЕЛЬНЫЙ МОДУЛЬ, А НЕ В entities:
 * - Ключ `OPENSEA_API_KEY` нельзя светить в браузере, а entities/collection/api
 *   импортится клиентскими виджетами (CollectionsExplorer). Поэтому живьё —
 *   здесь (server-only), наружу — через прокси-роуты /api/collections[*].
 * - Серверные страницы (/app/page.tsx) импортируют ЭТОТ модуль напрямую
 *   (без HTTP-хопа в себя).
 *
 * ЭКОНОМИЯ ЛИМИТОВ (free-tier строгий):
 * - Тренд — кеш 10 мин, статистика — 15 мин (Map в памяти,
 *   однопроцессный движок как и файловая БД — см. engine.ts).
 * - Статистика тянется параллельно пачками по 5.
 * - Любая ошибка (нет ключа, сеть, 429, битый ответ) — исключение наверх,
 *   вызывающий молча падает на моки. Сайт без картинок не остаётся никогда.
 *
 * ДЕНЬГИ — В ДОЛЛАРАХ (как в оригинале): флор/объём конвертим курсом
 * CoinGecko (server/rates.ts), символы ставим "USD". Нет курса —
 * оставляем родные единицы с символом сети.
 * ПРОЦЕНТ — точное изменение флора за 7 дней в USD (история флоров,
 * +1 запрос, кеш). Нет истории — импульс объёма, нет и его — 0.
 */
import "server-only";

import type { Collection } from "@/entities/collection/types";
import { mockCollections } from "@/entities/collection/mocks";
import { getUsdRate } from "./rates";
import { swr } from "./cache";

/** Свежесть витрины: протухшее отдаём сразу, новое тянем в фоне (см. cache.ts) — Петя прогрел, Вася мгновенно */
const SHOWCASE_TTL_MS = 30 * 60 * 1000;

const BASE = "https://api.opensea.io/api/v2";
const LIST_TTL_MS = 60 * 60 * 1000;
const STATS_TTL_MS = 60 * 60 * 1000;
/** Сколько коллекций максимум обогащаем статистикой (защита лимитов) */
const STATS_CAP = 100;
/** Параллельных запросов статистики */
const STATS_CONCURRENCY = 5;

function apiKey(): string {
  return (process.env.OPENSEA_API_KEY ?? "").trim();
}

/** Живём ли: без ключа даже не стучимся (сразу моки у вызывающего) */
export function isLiveEnabled(): boolean {
  return apiKey() !== "";
}

/** Общий GET с ключом (экспортируем для tokens.ts — тот же хост/ключи/лимиты) */
export async function osFetch(path: string): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("opensea: no API key");
  const res = await fetch(`${BASE}${path}`, {
    headers: { "x-api-key": key, accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`opensea: ${res.status} ${path}`);
  return (await res.json()) as unknown;
}

/* ---------- Типы ответов OpenSea (только нужные поля) ---------- */

interface OsCollection {
  collection?: string;
  name?: string;
  description?: string | null;
  image_url?: string | null;
  banner_image_url?: string | null;
  category?: string | null;
  safelist_status?: string | null;
  is_disabled?: boolean;
  is_nsfw?: boolean;
  contracts?: Array<{ address?: string; chain?: string }>;
}

interface OsStats {
  total?: {
    volume?: number;
    volume_symbol?: string;
    floor_price?: number;
    floor_price_symbol?: string;
    sales?: number;
    num_owners?: number;
  };
  intervals?: Array<{ interval?: string; volume?: number; sales?: number }>;
}

/* ---------- Кеш в памяти ---------- */

let listCache: { at: number; items: OsCollection[] } | null = null;
const statsCache = new Map<string, { at: number; stats: OsStats }>();
const floorCache = new Map<string, { at: number; change: number }>();
const FLOOR_TTL_MS = 60 * 60 * 1000;

/**
 * Точное изменение флора за 7 дней в USD (как в оригинале).
 * +1 запрос на коллекцию, кеш 15 мин. Нет данных — null (фолбэк ниже).
 */
async function fetchFloorChange(slug: string): Promise<number | null> {
  const now = Date.now();
  const hit = floorCache.get(slug);
  if (hit && now - hit.at < FLOOR_TTL_MS) return hit.change;
  const data = (await osFetch(
    `/collections/${encodeURIComponent(slug)}/floor_prices?timeframe=seven_days&resolution=25`,
  )) as { floor_prices?: Array<{ time?: number; usd_price?: string | number }> };
  const pts = (Array.isArray(data.floor_prices) ? data.floor_prices : [])
    .map((p) => ({ t: Number(p.time) || 0, v: Number(p.usd_price) }))
    .filter((p) => Number.isFinite(p.v) && p.v > 0)
    .sort((a, b) => a.t - b.t)
    .map((p) => p.v);
  if (pts.length < 2 || pts[0] === 0) return null;
  const first = pts[0] as number;
  const last = pts[pts.length - 1] as number;
  const change = ((last - first) / first) * 100;
  if (!Number.isFinite(change)) return null;
  const clamped = Math.max(-999, Math.min(999, Math.round(change * 100) / 100));
  floorCache.set(slug, { at: now, change: clamped });
  return clamped;
}

/**
 * Настоящий тренд OpenSea: верифицированные коллекции с композитным скором
 * (без фильтра chain), отсортированные самой биржей. Кеш 10 мин.
 */
async function fetchTrending(limit: number): Promise<OsCollection[]> {
  const now = Date.now();
  if (listCache && now - listCache.at < LIST_TTL_MS && listCache.items.length >= limit)
    return listCache.items;
  const data = (await osFetch(
    `/collections/trending?timeframe=one_day&limit=${Math.min(Math.max(limit, 1), 100)}`,
  )) as { collections?: OsCollection[] };
  const items = Array.isArray(data.collections)
    ? data.collections.filter((c) => c && !c.is_disabled && !c.is_nsfw)
    : [];
  if (items.length === 0) throw new Error("opensea: empty trending");
  listCache = { at: now, items };
  return items;
}

async function fetchStats(slug: string): Promise<OsStats> {
  const now = Date.now();
  const hit = statsCache.get(slug);
  if (hit && now - hit.at < STATS_TTL_MS) return hit.stats;
  const stats = (await osFetch(`/collections/${encodeURIComponent(slug)}/stats`)) as OsStats;
  // Пустышку (429/без листингов) не кешируем — доберём следующим заходом
  if (stats && typeof stats === "object" && stats.total) {
    statsCache.set(slug, { at: now, stats });
  }
  return stats;
}

/** Параллельный map с лимитом конкурентности (уважаем rate-limit) */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      out[idx] = await fn(items[idx] as T);
    }
  });
  await Promise.all(workers);
  return out;
}

function dayVolume(stats: OsStats): number {
  const day = stats.intervals?.find((i) => i.interval === "one_day");
  const v = day?.volume ?? stats.total?.volume ?? 0;
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function mapCategory(osCategory: string | null | undefined): Collection["category"] {
  const c = (osCategory ?? "").toLowerCase();
  if (c.includes("pfp")) return "pfp";
  if (c.includes("art")) return "art";
  if (c.includes("gaming")) return "gaming";
  if (c.includes("card")) return "cards";
  return "top";
}

interface Enriched {
  raw: OsCollection;
  slug: string;
  name: string;
  imageUrl?: string;
  bannerUrl?: string;
  verified: boolean;
  category: Collection["category"];
  floor: number;
  volume: number;
  floorSymbol?: string;
  volumeSymbol?: string;
  /** Сеть первого контракта (сырой слаг, в поиске маппим на наши 8) */
  chain?: string;
  /** Изменение флора за 7 дней, % */
  change: number;
  /** Всего продаж (для 4-й ячейки героя) */
  sales: number;
  dayVolume: number;
  supply: number;
}

async function enrich(raw: OsCollection): Promise<Enriched | null> {
  const slug = typeof raw.collection === "string" ? raw.collection : "";
  const name = typeof raw.name === "string" && raw.name.trim() !== "" ? raw.name : slug;
  if (!slug) return null;
  const stats = await fetchStats(slug).catch(() => null);
  const total = stats?.total ?? {};
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  const img = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);
  // Сеть первого контракта — для бейджа в поиске (ниже маппим на наши 8)
  const contracts = Array.isArray(raw.contracts) ? raw.contracts : [];
  const firstChain = contracts.length > 0 && typeof contracts[0]?.chain === "string" ? contracts[0]?.chain : undefined;
  // Баннер в высоком качестве: SeaDN-CDN отдаёт ширину по ?w= (106КБ → ~2МБ),
  // без этого растянутый cover мылит как на скрине. Только seadn-хосты.
  const hqBanner = (v: unknown): string | undefined => {
    if (typeof v !== "string" || v === "") return undefined;
    try {
      const u = new URL(v);
      if (!u.hostname.endsWith("seadn.io")) return v;
      u.search = "?w=1600";
      return u.toString();
    } catch {
      return v;
    }
  };
  // Символы единиц — только непустые строки из API (пусто = моки в RUB).
  // Долларовые стейблы (USD, USDC, USDT, USDG...) показываем как $ (1:1).
  const sym = (v: unknown) => {
    if (typeof v !== "string" || v.trim() === "") return undefined;
    const s = v.trim().toUpperCase();
    return /^USD[A-Z]*$/.test(s) ? "USD" : s;
  };
  // Изменение флора за 7 дней — точное, как в оригинале.
  // Нет истории — импульс объёма (день против недели), нет и его — 0.
  // Шум тонких коллекций глушим: меньше 2 продаж за неделю — 0.
  const dayNative = stats ? dayVolume(stats) : 0;
  const week = stats?.intervals?.find((i) => i?.interval === "seven_day");
  const weekNative = typeof week?.volume === "number" ? week.volume : 0;
  const weekSales = typeof week?.sales === "number" ? week.sales : 0;
  let change = 0;
  const floorHist = await fetchFloorChange(slug).catch(() => null);
  if (floorHist !== null) {
    change = floorHist;
  } else if (weekNative > 0 && weekSales >= 2) {
    const avg = weekNative / 7;
    const momentum = ((dayNative - avg) / avg) * 100;
    change = Number.isFinite(momentum)
      ? Math.max(-999, Math.min(999, Math.round(momentum * 100) / 100))
      : 0;
  }
  // В доллары по курсу (нет курса — родные единицы, сортировка тогда приблизительная)
  const floorSym = sym(total.floor_price_symbol);
  const volSym = sym(total.volume_symbol);
  const [floorRate, volRate] = await Promise.all([getUsdRate(floorSym), getUsdRate(volSym)]);
  const floor = floorRate ? num(total.floor_price) * floorRate : num(total.floor_price);
  const volume = volRate ? num(total.volume) * volRate : num(total.volume);
  const dayUsd = (volRate ?? 1) * dayNative;
  return {
    raw,
    slug,
    name,
    imageUrl: img(raw.image_url),
    bannerUrl: hqBanner(raw.banner_image_url),
    chain: firstChain?.toLowerCase(),
    verified: raw.safelist_status === "verified",
    category: mapCategory(raw.category),
    floor,
    volume,
    floorSymbol: floorRate ? "USD" : floorSym,
    volumeSymbol: volRate ? "USD" : volSym,
    change,
    dayVolume: dayUsd,
    supply: Math.floor(num(total.num_owners)),
    sales: Math.floor(num(total.sales)),
  };
}

function toCollection(e: Enriched, rank: number): Collection {
  // Топ-6 по дневному объёму — trending, следующие 6 — notable (табы витрины)
  const category = rank < 6 ? "trending" : rank < 12 ? "notable" : e.category;
  return {
    slug: e.slug,
    name: e.name,
    floor: e.floor,
    volume: e.volume,
    change: e.change,
    supply: e.supply,
    sales: e.sales,
    category,
    verified: e.verified || undefined,
    imageUrl: e.imageUrl,
    bannerUrl: e.bannerUrl,
    chain: e.chain,
    floorSymbol: e.floorSymbol,
    volumeSymbol: e.volumeSymbol,
  };
}

/**
 * Живой список для витрины (бросает — вызывающий берёт моки).
 * Открытие — настоящий тренд биржи, обогащение — статистикой,
 * сортировка — по дневному объёму.
 */
export async function listLiveCollections(limit: number): Promise<Collection[]> {
  const want = Math.min(Math.max(limit, 1), STATS_CAP);
  const raw = await fetchTrending(want);
  const enriched = (await mapLimit(raw, STATS_CONCURRENCY, enrich)).filter(
    (e): e is Enriched => e !== null,
  );
  if (enriched.length === 0) throw new Error("opensea: nothing enriched");
  enriched.sort((a, b) => b.dayVolume - a.dayVolume);
  // Тренд-выдача часто без banner_image_url (null), а деталь коллекции его
  // имеет. Добиваем ВСЕ безбаннерные (не только топ-12 — featured берёт
  // notable + top с любых рангов), иначе карточки с самопальным градиентом.
  // Статистика/флоры уже в кеше — идёт только 1 дешёвый запрос детали.
  const needy = enriched.filter((e) => !e.bannerUrl);
  if (needy.length > 0) {
    await mapLimit(needy, 3, async (e) => {
      const full = await enrichSlug(e.slug).catch(() => null);
      if (full?.bannerUrl) e.bannerUrl = full.bannerUrl;
      if (full?.imageUrl && !e.imageUrl) e.imageUrl = full.imageUrl;
    });
  }
  return enriched.slice(0, limit).map(toCollection);
}

/** Деталь + статистика одного слага (null — нет такой/ошибка) */
async function enrichSlug(slug: string): Promise<Enriched | null> {
  try {
    const data = (await osFetch(`/collections/${encodeURIComponent(slug)}`)) as OsCollection | null;
    if (!data || typeof data !== "object") return null;
    return await enrich({ ...data, collection: slug });
  } catch {
    return null;
  }
}

/* ---------- Живой поиск людей (аккаунты OpenSea) ---------- */

interface OsAccount {
  address?: string;
  username?: string | null;
  profile_image_url?: string | null;
  opensea_url?: string;
}

export interface LivePerson {
  id: string;
  name: string;
  handle: string;
  sub: string;
  imageUrl?: string;
  openseaUrl: string;
}

const peopleCache = new Map<string, { at: number; items: LivePerson[] }>();
const PEOPLE_TTL_MS = 30 * 60 * 1000;

/** Короткий адрес для подписи (0x1234…abcd) */
function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

/**
 * Люди по запросу (бросает — вызывающий берёт моки).
 * Кеш по запросу 5 мин (запросы разные — общий кеш бы врал).
 */
export async function searchLivePeople(query: string, limit = 8): Promise<LivePerson[]> {
  const q = query.trim();
  if (q === "") return [];
  const key = q.toLowerCase();
  const now = Date.now();
  const hit = peopleCache.get(key);
  if (hit && now - hit.at < PEOPLE_TTL_MS) return hit.items.slice(0, limit);
  // Чистим старые ключи, чтобы Map не росла бесконечно
  if (peopleCache.size > 50) peopleCache.clear();
  const data = (await osFetch(
    `/search?query=${encodeURIComponent(q)}&asset_types=account&limit=${Math.min(Math.max(limit, 1), 20)}`,
  )) as { results?: Array<{ type?: string; account?: OsAccount }> };
  const items: LivePerson[] = [];
  for (const r of Array.isArray(data.results) ? data.results : []) {
    if (!r || r.type !== "account") continue;
    const address = typeof r.account?.address === "string" ? r.account.address : "";
    if (address === "") continue;
    const username =
      typeof r.account?.username === "string" && r.account.username.trim() !== ""
        ? r.account.username
        : null;
    const avatar =
      typeof r.account?.profile_image_url === "string" && r.account.profile_image_url !== ""
        ? r.account.profile_image_url
        : undefined;
    const url = typeof r.account?.opensea_url === "string" ? r.account.opensea_url : "https://opensea.io";
    items.push({
      id: address,
      name: username ?? shortAddress(address),
      handle: username ? `@${username}` : shortAddress(address),
      sub: shortAddress(address),
      imageUrl: avatar,
      openseaUrl: url,
    });
    if (items.length >= limit) break;
  }
  peopleCache.set(key, { at: now, items });
  return items;
}

/** Живой предмет (NFT) из поиска OpenSea */
export interface LiveSearchItem {
  id: string;
  name: string;
  collectionName: string;
  collectionSlug: string;
  href: string;
  imageUrl?: string;
  priceUsd?: number;
}

const nftSearchCache = new Map<string, { at: number; items: LiveSearchItem[] }>();
const NFT_SEARCH_TTL_MS = 5 * 60 * 1000;

/**
 * NFT-поиск по запросу (asset_types=nft).
 * Бросает — вызывающий остаётся на статических моках.
 */
export async function searchLiveNfts(query: string, limit = 8): Promise<LiveSearchItem[]> {
  const q = query.trim();
  if (q === "") return [];
  const key = q.toLowerCase();
  const now = Date.now();
  const hit = nftSearchCache.get(key);
  if (hit && now - hit.at < NFT_SEARCH_TTL_MS) return hit.items.slice(0, limit);
  if (nftSearchCache.size > 50) nftSearchCache.clear();
  const data = (await osFetch(
    `/search?query=${encodeURIComponent(q)}&asset_types=nft&limit=${Math.min(Math.max(limit, 1), 20)}`,
  )) as {
    results?: Array<{
      type?: string;
      nft?: {
        identifier?: string;
        collection?: string;
        name?: string | null;
        image_url?: string | null;
        opensea_url?: string | null;
        best_listing?: { current_price?: string | null; payment_token?: { decimals?: number } | null } | null;
      };
    }>;
  };
  const items: LiveSearchItem[] = [];
  for (const r of Array.isArray(data.results) ? data.results : []) {
    if (!r || r.type !== "nft" || !r.nft) continue;
    const n = r.nft;
    const id = typeof n.identifier === "string" && n.identifier !== "" ? n.identifier : "";
    const slug = typeof n.collection === "string" ? n.collection : "";
    if (!id || !slug) continue;
    const decimals = typeof n.best_listing?.payment_token?.decimals === "number" ? n.best_listing.payment_token.decimals : 18;
    const rawPrice = typeof n.best_listing?.current_price === "string" ? n.best_listing.current_price : null;
    const priceUsd =
      rawPrice && /^\d+$/.test(rawPrice) && decimals >= 0
        ? Number(rawPrice) / 10 ** decimals
        : undefined;
    items.push({
      id: `${slug}-${id}`,
      name: typeof n.name === "string" && n.name !== "" ? n.name : `#${id}`,
      collectionName: slug,
      collectionSlug: slug,
      href: typeof n.opensea_url === "string" && n.opensea_url !== "" ? n.opensea_url : `/collection/${slug}`,
      imageUrl: typeof n.image_url === "string" && n.image_url !== "" && !/\.(mp4|webm|mov)(\?|#|$)/i.test(n.image_url) ? n.image_url : undefined,
      priceUsd: priceUsd !== undefined && Number.isFinite(priceUsd) ? Math.round(priceUsd * 100) / 100 : undefined,
    });
    if (items.length >= limit) break;
  }
  nftSearchCache.set(key, { at: now, items });
  return items;
}

/** Живая карточка для /collection/[slug] (null — нет такой, вызывающий решает) */
export async function getLiveCollection(slug: string): Promise<Collection | null> {
  const e = await enrichSlug(slug);
  return e ? toCollection(e, 99) : null;
}

/** Закреплённые слайды героя главной (задаёт владелец, а не объём) */
const HERO_SLUGS = [
  "the-arc-begins",
  "rare-friends-genesis",
  "quotrons404",
  "cyberbrokers",
  "good-vibes-club",
  "moonbirds",
];

export async function getHeroCollections(): Promise<Collection[]> {
  return swr("hero", SHOWCASE_TTL_MS, fetchHeroUncached);
}

async function fetchHeroUncached(): Promise<Collection[]> {
  try {
    const items = await mapLimit(HERO_SLUGS, STATS_CONCURRENCY, (s) =>
      getLiveCollection(s).catch(() => null),
    );
    const live = items.filter((c): c is Collection => c !== null);
    if (live.length === 0) return [];
    // По 3 живых NFT на слайд для плашек (кеш, молча мимо при ошибке)
    await mapLimit(live, STATS_CONCURRENCY, async (c) => {
      c.thumbs = await fetchCollectionThumbs(c.slug).catch(() => undefined);
    });
    return live;
  } catch {
    return [];
  }
}

/** 3 превью NFT коллекции (кеш 15 мин, пусто — плашки с логотипом) */
const thumbsCache = new Map<string, { at: number; thumbs: string[] }>();

/**
 * Иногда слаг витрины ≠ слаг в /collection/{slug}/nfts
 * (pudgy-penguins отдаёт ERC1155 без картинок, pudgypenguins — живые NFT).
 * Кандидаты: как есть → без дефисов → известные алиасы.
 */
const THUMB_SLUG_ALIASES: Record<string, string> = {
  "pudgy-penguins": "pudgypenguins",
  "bored-ape-yacht-club": "boredapeyachtclub",
};

function thumbSlugCandidates(slug: string): string[] {
  const out = [slug];
  const stripped = slug.replace(/-/g, "");
  if (stripped && stripped !== slug) out.push(stripped);
  const alias = THUMB_SLUG_ALIASES[slug];
  if (alias) out.push(alias);
  return out;
}

function pickThumbUrls(nfts: unknown, limit: number): string[] {
  const list = Array.isArray(nfts) ? nfts : [];
  return list
    .map((n) => {
      const item = n as { image_url?: unknown; display_image_url?: unknown };
      const raw = typeof item?.image_url === "string" && item.image_url !== "" ? item.image_url : null;
      const still =
        typeof item?.display_image_url === "string" && item.display_image_url !== ""
          ? item.display_image_url
          : null;
      const u = raw && !/\.(mp4|webm|mov)(\?|#|$)/i.test(raw) ? raw : still ?? raw;
      return typeof u === "string" && u !== "" ? u : null;
    })
    .filter((u): u is string => u !== null)
    .slice(0, limit);
}

async function fetchCollectionThumbs(slug: string, limit = 3): Promise<string[] | undefined> {
  const cacheKey = `${slug}:${limit}`;
  const now = Date.now();
  const hit = thumbsCache.get(cacheKey);
  if (hit && now - hit.at < STATS_TTL_MS) return hit.thumbs;

  let thumbs: string[] = [];
  for (const candidate of thumbSlugCandidates(slug)) {
    try {
      const data = (await osFetch(
        `/collection/${encodeURIComponent(candidate)}/nfts?limit=${limit}`,
      )) as { nfts?: unknown };
      thumbs = pickThumbUrls(data?.nfts, limit);
      if (thumbs.length > 0) break;
    } catch {
      /* пробуем следующий кандидат */
    }
  }
  if (thumbs.length === 0) return undefined;
  thumbsCache.set(cacheKey, { at: now, thumbs });
  return thumbs;
}

/** Превью NFT для предметов поиска (лимит 8, кеш как у thumbs) */
export async function getCollectionThumbs(slug: string, limit = 8): Promise<string[]> {
  return (await fetchCollectionThumbs(slug, limit).catch(() => undefined)) ?? [];
}

/* ---------- Обёртки «живьё-или-моки» для серверных страниц ---------- */

export async function listCollectionsServer(params: {
  query?: string;
  category?: Collection["category"] | "all";
  limit?: number;
} = {}): Promise<Collection[]> {
  const { query = "", category = "all", limit = 50 } = params;
  // Кешируем только фиксированные витрины (query юзера unbounded — мимо кеша).
  // v2 — инвалидация старых записей без баннеров (добивка деталями).
  if (query.trim() === "") {
    return swr(`collections:${category}:${limit}:v2`, SHOWCASE_TTL_MS, () =>
      fetchCollectionsUncached({ query: "", category, limit }),
    );
  }
  return fetchCollectionsUncached({ query, category, limit });
}

async function fetchCollectionsUncached(params: {
  query?: string;
  category?: Collection["category"] | "all";
  limit?: number;
} = {}): Promise<Collection[]> {
  const { query = "", category = "all", limit = 50 } = params;
  const q = query.trim().toLowerCase();
  const pick = (items: Collection[]) =>
    items
      .filter((c) => (category === "all" ? true : c.category === category))
      .filter((c) => (q ? c.name.toLowerCase().includes(q) : true));
  try {
    const live = await listLiveCollections(limit);
    return pick(live).slice(0, limit);
  } catch {
    // Живьё недоступно (нет ключа/сеть/429) — витрина на моках как раньше
    return pick(mockCollections).slice(0, limit);
  }
}

export async function getCollectionServer(slug: string): Promise<Collection | undefined> {
  try {
    const live = await getLiveCollection(slug);
    if (live) return live;
  } catch {
    /* молча на моки ниже */
  }
  return mockCollections.find((c) => c.slug === slug);
}
