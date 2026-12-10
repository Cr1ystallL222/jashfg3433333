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

import type { Collection, NftThumb } from "@/entities/collection/types";
import { mockCollections } from "@/entities/collection/mocks";
import { getUsdRate } from "./rates";
import { swr } from "./cache";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "opensea-data", "cache")
  : path.join(process.cwd(), "data", "cache");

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

/**
 * P1-6: защита исходящих запросов к OpenSea (free-tier строгий).
 *
 * ИСПРАВЛЕНИЕ БАГА: первая версия бросала ошибку при превышении —
 * главная страница (коллекции + герой + токены параллельно) сама себя
 * душила и падала на моки. Теперь превышение НЕ ошибка:
 * - конкурентность — семафор с ожиданием (до 10 одновременно, ждут в
 *   очереди с таймаутом 25с вместо мгновенного провала);
 * - минута — мягкий потолок 300: сверх — короткая пауза и повтор,
 *   а не провал на моки (429 от биржи по-прежнему отдаёт моки как раньше).
 */
const OS_MAX_CONCURRENT = 10;
const OS_MAX_PER_MIN = 300;
const OS_WAIT_TIMEOUT_MS = 25_000;
let osInflight = 0;
const osMinuteHits: number[] = [];
const osWaiters: Array<() => void> = [];

function pruneMinuteHits(now: number): void {
  while (osMinuteHits.length > 0 && now - (osMinuteHits[0] as number) > 60_000) osMinuteHits.shift();
}

function waitForSlot(timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const i = osWaiters.indexOf(wake);
      if (i >= 0) osWaiters.splice(i, 1);
      reject(new Error("opensea: slot wait timeout"));
    }, timeoutMs);
    const wake = () => {
      clearTimeout(timer);
      resolve();
    };
    osWaiters.push(wake);
  });
}

async function osSlot(): Promise<() => void> {
  pruneMinuteHits(Date.now());
  // Мягкий минутный потолок: ждём окно вместо провала (холодная главная
  // делает ~150-200 запросов один раз, дальше всё тёплое из кешей).
  while (osMinuteHits.length >= OS_MAX_PER_MIN) {
    await new Promise((r) => setTimeout(r, 1000));
    pruneMinuteHits(Date.now());
  }
  // Семафор: ждём свободный слот, а не бросаем ошибку своим же запросам.
  while (osInflight >= OS_MAX_CONCURRENT) {
    await waitForSlot(OS_WAIT_TIMEOUT_MS);
  }
  osInflight++;
  osMinuteHits.push(Date.now());
  let released = false;
  return () => {
    if (released) return;
    released = true;
    osInflight--;
    const next = osWaiters.shift();
    if (next) next();
  };
}

/** Общий GET с ключом (экспортируем для tokens.ts — тот же хост/ключи/лимиты) */
export async function osFetch(path: string): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("opensea: no API key");
  const release = await osSlot();
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { "x-api-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`opensea: ${res.status} ${path}`);
    return (await res.json()) as unknown;
  } finally {
    release();
  }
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

/* ---------- Вечный кеш медиа (аватар/баннер) — БЕЗ TTL ---------- *
 *
 * Цены/объёмы протухают за минуты — это правильно. Но ссылки на картинки
 * коллекций почти никогда не меняются: сносить их вместе с цифрами —
 * лишний запрос к OpenSea и лишнее мигание. Поэтому медиа живёт отдельно:
 * - в памяти весь срок жизни процесса, без проверки возраста;
 * - на диске `data/cache/media.json` без срока годности (переживает рестарт);
 * - свежая непустая ссылка перезаписывает старую (коллекция сменила
 *   оформление — подхватим при следующем обновлении цифр);
 * - пустой ответ свежего запроса старую ссылку НЕ затирает.
 * Удаления по таймеру нет вообще — только LRU-кап от раздувания.
 */
interface MediaEntry {
  imageUrl?: string;
  bannerUrl?: string;
}
const mediaCache = new Map<string, MediaEntry>();
const MEDIA_DISK = "media.json";
const MEDIA_CAP = 2000;
let mediaLoaded = false;
let mediaSaveTimer: ReturnType<typeof setTimeout> | null = null;

function mediaFile(): string {
  return path.join(CACHE_DIR, MEDIA_DISK);
}

/** Однократная фоновая подгрузка диска (идемпотентно — повторные вызовы делят один промис). */
let mediaLoadPromise: Promise<void> | null = null;

function loadMediaCache(): void {
  if (mediaLoaded) return;
  mediaLoaded = true;
  void ensureMediaLoaded().catch(() => {});
}

async function ensureMediaLoaded(): Promise<void> {
  if (mediaLoadPromise) return mediaLoadPromise;
  mediaLoadPromise = (async () => {
    try {
      const raw = await fs.readFile(mediaFile(), "utf-8");
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const [slug, v] of Object.entries(parsed as Record<string, MediaEntry>)) {
          if (!slug || !v || typeof v !== "object") continue;
          const entry: MediaEntry = {};
          if (typeof v.imageUrl === "string" && v.imageUrl !== "") entry.imageUrl = v.imageUrl;
          if (typeof v.bannerUrl === "string" && v.bannerUrl !== "") entry.bannerUrl = v.bannerUrl;
          if (entry.imageUrl || entry.bannerUrl) mediaCache.set(slug, entry);
        }
      }
    } catch {
      /* файла нет или битый — стартуем пустыми, не падаем */
    }
  })();
  return mediaLoadPromise;
}
// Подгружаем диск в фоне при старте процесса (однопроцессный модуль).
void ensureMediaLoaded().catch(() => {});

function scheduleMediaSave(): void {
  if (mediaSaveTimer) return;
  mediaSaveTimer = setTimeout(() => {
    mediaSaveTimer = null;
    void (async () => {
      try {
        const obj: Record<string, MediaEntry> = {};
        for (const [k, v] of mediaCache) obj[k] = v;
        await fs.mkdir(path.dirname(mediaFile()), { recursive: true });
        await fs.writeFile(mediaFile(), JSON.stringify(obj), "utf-8");
      } catch {
        /* кеш — не данные, потеря терпима */
      }
    })();
  }, 2000);
}

/** Запомнить свежие непустые ссылки (пустые старую запись не затирают). */
function rememberMedia(slug: string, imageUrl?: string, bannerUrl?: string): void {
  loadMediaCache();
  if (!slug) return;
  const key = slug.toLowerCase();
  const prev = mediaCache.get(key);
  let dirty = false;
  const next: MediaEntry = { ...(prev ?? {}) };
  if (imageUrl && imageUrl !== "" && imageUrl !== prev?.imageUrl) {
    next.imageUrl = imageUrl;
    dirty = true;
  }
  if (bannerUrl && bannerUrl !== "" && bannerUrl !== prev?.bannerUrl) {
    next.bannerUrl = bannerUrl;
    dirty = true;
  }
  if (!prev && (next.imageUrl || next.bannerUrl)) dirty = true;
  if (dirty) {
    if (mediaCache.size >= MEDIA_CAP && !mediaCache.has(key)) {
      const oldest = mediaCache.keys().next().value;
      if (oldest !== undefined) mediaCache.delete(oldest);
    }
    mediaCache.set(key, next);
    scheduleMediaSave();
  }
}

/** Добить запись вечными ссылками, если свежий ответ пришёл без них. */
function applyMediaCache<T extends { slug: string; imageUrl?: string; bannerUrl?: string }>(e: T): T {
  loadMediaCache();
  const hit = mediaCache.get(e.slug.toLowerCase());
  if (hit) {
    if (!e.imageUrl && hit.imageUrl) e.imageUrl = hit.imageUrl;
    if (!e.bannerUrl && hit.bannerUrl) e.bannerUrl = hit.bannerUrl;
  }
  rememberMedia(e.slug, e.imageUrl, e.bannerUrl);
  return e;
}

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

/**
 * ИСПРАВЛЕНИЕ МЕДЛЕННЫХ АВАТАРОК: SeaDN отдаёт исходники (сотни КБ,
 * первый ответ до 11с) — дюжина таких в панели вешает загрузку.
 * Аватар 36px: просим `?w=128` (31КБ/0.8с), превью: `?w=256`.
 * `auto=format` — SeaDN (Imgix) сам отдаёт WebP/AVIF тем браузерам,
 * что их понимают (в DevTools: content-type image/webp). Не-Imgix
 * параметр молча игнорирует — ничего не ломается.
 * Не-seadn ссылки возвращаем как есть. Пустое — undefined.
 */
export function cdnWidth(v: unknown, w: number, allowVideo = false): string | undefined {
  if (typeof v !== "string" || v === "") return undefined;
  // Видео аватаркой быть не может — такие режем сразу (иначе вечный скелетон).
  // Для баннеров видео разрешены (BannerMedia их играет).
  if (!allowVideo && /\.(mp4|webm|mov)(\?|#|$)/i.test(v)) return undefined;
  try {
    const u = new URL(v);
    if (!u.hostname.endsWith("seadn.io")) return v;
    u.search = `?w=${w}&auto=format`;
    return u.toString();
  } catch {
    return v;
  }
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
    return cdnWidth(v, 1600, true);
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
  // №2: у тонкой коллекции (<2 продаж за неделю при живой статистике)
  // точной истории флора всё равно не будет — запрос floor_prices
  // не делаем, сразу идём в фолбэк. Без статистики — пробуем как раньше.
  const thin = stats !== null && weekSales < 2;
  const floorHist = thin ? null : await fetchFloorChange(slug).catch(() => null);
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
  // Вечные медиа: свежий ответ без картинок добиваем из вечного кеша,
  // свежие непустые — запоминаем навсегда (см. шапку mediaCache выше).
  const fresh: Enriched = {
    raw,
    slug,
    name,
    // Аватар сразу ужатый под 36px (полный вес грузить незачем).
    imageUrl: cdnWidth(img(raw.image_url), 128),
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
  return applyMediaCache(fresh);
}

function toCollection(e: Enriched, rank: number): Collection {
  // Топ-6 по дневному объёму — trending, следующие 6 — notable (табы витрины)
  const category = rank < 6 ? "trending" : rank < 12 ? "notable" : e.category;
  // Страховка: если цифры обновились, а медиа потерялось по пути — добить вечным.
  applyMediaCache(e);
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

/**
 * P1-6: деталь коллекции — TTL 15 мин + single-flight (параллельные
 * заходы на один slug делят один запрос, а не плодят fan-out).
 */
const detailCache = new Map<string, { at: number; data: Enriched | null }>();
const detailInflight = new Map<string, Promise<Enriched | null>>();
const DETAIL_TTL_MS = 15 * 60 * 1000;

/** Деталь + статистика одного слага (null — нет такой/ошибка) */
async function enrichSlug(slug: string): Promise<Enriched | null> {
  const key = slug.toLowerCase();
  const now = Date.now();
  const hit = detailCache.get(key);
  if (hit && now - hit.at < DETAIL_TTL_MS) return hit.data;
  const running = detailInflight.get(key);
  if (running) return running;
  const job = (async () => {
    try {
      const data = (await osFetch(`/collections/${encodeURIComponent(slug)}`)) as OsCollection | null;
      if (!data || typeof data !== "object") return null;
      return await enrich({ ...data, collection: slug });
    } catch {
      return null;
    }
  })();
  detailInflight.set(key, job);
  try {
    const data = await job;
    if (detailCache.size > 200) detailCache.clear();
    detailCache.set(key, { at: Date.now(), data });
    return data;
  } finally {
    if (detailInflight.get(key) === job) detailInflight.delete(key);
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
 * Кеш по запросу + single-flight: одновременные одинаковые запросы
 * делят один внешний вызов.
 */
const peopleInflight = new Map<string, Promise<LivePerson[]>>();

export async function searchLivePeople(query: string, limit = 8): Promise<LivePerson[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  const now = Date.now();
  const hit = peopleCache.get(key);
  if (hit && now - hit.at < PEOPLE_TTL_MS) return hit.items.slice(0, limit);
  const running = peopleInflight.get(key);
  if (running) return (await running).slice(0, limit);
  const job = (async (): Promise<LivePerson[]> => {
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
    const avatar = cdnWidth(r.account?.profile_image_url, 128);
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
    peopleCache.set(key, { at: Date.now(), items });
    return items;
  })();
  peopleInflight.set(key, job);
  try {
    return await job;
  } finally {
    if (peopleInflight.get(key) === job) peopleInflight.delete(key);
  }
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
const nftSearchInflight = new Map<string, Promise<LiveSearchItem[]>>();

export async function searchLiveNfts(query: string, limit = 8): Promise<LiveSearchItem[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  const now = Date.now();
  const hit = nftSearchCache.get(key);
  if (hit && now - hit.at < NFT_SEARCH_TTL_MS) return hit.items.slice(0, limit);
  const running = nftSearchInflight.get(key);
  if (running) return (await running).slice(0, limit);
  const job = (async (): Promise<LiveSearchItem[]> => {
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
      imageUrl:
        typeof n.image_url === "string" && n.image_url !== "" && !/\.(mp4|webm|mov)(\?|#|$)/i.test(n.image_url)
          ? (cdnWidth(n.image_url, 256, true) ?? n.image_url)
          : undefined,
        priceUsd: priceUsd !== undefined && Number.isFinite(priceUsd) ? Math.round(priceUsd * 100) / 100 : undefined,
      });
      if (items.length >= limit) break;
    }
    nftSearchCache.set(key, { at: Date.now(), items });
    return items;
  })();
  nftSearchInflight.set(key, job);
  try {
    return await job;
  } finally {
    if (nftSearchInflight.get(key) === job) nftSearchInflight.delete(key);
  }
}

/** Живая карточка для /collection/[slug] (null — нет такой, вызывающий решает) */
export async function getLiveCollection(slug: string): Promise<Collection | null> {
  const e = await enrichSlug(slug);
  return e ? toCollection(e, 99) : null;
}

/** Закреплённые слайды героя главной (задаёт владелец, а не объём) */
const HERO_SLUGS = [
  "finalbosu",
  "originalblokyz",
  "franky-blind-box",
  "traceart",
  "sappy-seals",
  "normies",
];

export async function getHeroCollections(): Promise<Collection[]> {
  // v9: без Moonbirds/Meebits (статичные баннеры), вместо них
  // FinalBosu/OriginalBlokyz/FrankyBlindBox — старые записи мимо.
  return swr("hero:v9", SHOWCASE_TTL_MS, fetchHeroUncached, { staleForever: true });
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

/**
 * Превью NFT коллекции: свежесть — 1 час, но удаление по TTL нет.
 * Протухшее отдаём сразу (stale-forever), свежее дотягиваем в фоне;
 * провал фона старую запись НЕ затирает. Диск `thumbs.json` без срока —
 * переживает рестарт. Ссылки на картинки неизменны, перезапрашивать
 * их каждые 20–30 минут смысла нет.
 */
const thumbsCache = new Map<string, { at: number; thumbs: NftThumb[] }>();
const THUMBS_DISK = "thumbs.json";
const THUMBS_CAP = 1000;
let thumbsLoaded = false;
let thumbsSaveTimer: ReturnType<typeof setTimeout> | null = null;

function thumbsFile(): string {
  return path.join(CACHE_DIR, THUMBS_DISK);
}

async function ensureThumbsLoaded(): Promise<void> {
  if (thumbsLoaded) return;
  thumbsLoaded = true;
  try {
    const raw = await fs.readFile(thumbsFile(), "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed as Record<string, { at: number; thumbs: unknown }>)) {
        const list = Array.isArray(v?.thumbs) ? v.thumbs : [];
        // Миграция со старого формата string[] (только ссылки): имена/трейты
        // доберутся при следующем обновлении, картинки не теряем.
        const thumbs: NftThumb[] = [];
        for (const t of list) {
          if (typeof t === "string" && t !== "") thumbs.push({ url: t, name: "", id: "", traits: [] });
          else if (t && typeof t === "object" && typeof (t as NftThumb).url === "string") {
            const o = t as NftThumb;
            thumbs.push({ url: o.url, name: typeof o.name === "string" ? o.name : "", id: typeof o.id === "string" ? o.id : "", traits: Array.isArray(o.traits) ? o.traits.slice(0, 6) : [] });
          }
          if (thumbs.length >= 24) break;
        }
        if (thumbs.length > 0) thumbsCache.set(k, { at: 0, thumbs });
      }
    }
  } catch {
    /* нет файла — не падаем */
  }
}
void ensureThumbsLoaded();

function scheduleThumbsSave(): void {
  if (thumbsSaveTimer) return;
  thumbsSaveTimer = setTimeout(() => {
    thumbsSaveTimer = null;
    void (async () => {
      try {
        const obj: Record<string, { at: number; thumbs: NftThumb[] }> = {};
        for (const [k, v] of thumbsCache) obj[k] = v;
        await fs.mkdir(path.dirname(thumbsFile()), { recursive: true });
        await fs.writeFile(thumbsFile(), JSON.stringify(obj), "utf-8");
      } catch {
        /* ignore */
      }
    })();
  }, 2000);
}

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
  // Хвост `-<цифры>` — технический суффикс витрины (напр. rh-machines-575117439):
  // превью лежат под коротким слагом rh-machines. Проверено на живом API.
  const short = slug.replace(/-\d+$/, "");
  if (short && short !== slug) out.push(short);
  const stripped = slug.replace(/-/g, "");
  if (stripped && stripped !== slug) out.push(stripped);
  const alias = THUMB_SLUG_ALIASES[slug];
  if (alias) out.push(alias);
  return out;
}

interface OsNftItem {
  identifier?: unknown;
  name?: unknown;
  image_url?: unknown;
  display_image_url?: unknown;
  traits?: unknown;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

/** Превью с именами и трейтами для ховер-карточки (дедуп по ссылке). */
function pickThumbUrls(nfts: unknown, limit: number): NftThumb[] {
  const list = Array.isArray(nfts) ? nfts : [];
  const out: NftThumb[] = [];
  const seen = new Set<string>();
  for (const n of list) {
    if (out.length >= limit) break;
    const item = n as OsNftItem;
    const raw = typeof item?.image_url === "string" && item.image_url !== "" ? item.image_url : null;
    const still =
      typeof item?.display_image_url === "string" && item.display_image_url !== ""
        ? item.display_image_url
        : null;
    const u = raw && !/\.(mp4|webm|mov)(\?|#|$)/i.test(raw) ? raw : still ?? raw;
    if (typeof u !== "string" || u === "") continue;
    // Превью мелкие — ужатый вариант грузится в разы быстрее.
    const small = cdnWidth(u, 256, true) ?? u;
    // Дубли не кладём: иначе в герое три одинаковые плашки.
    if (seen.has(small)) continue;
    seen.add(small);
    const traits: NftThumb["traits"] = [];
    if (Array.isArray(item?.traits)) {
      for (const tr of item.traits) {
        const tt = tr as { trait_type?: unknown; value?: unknown };
        const type = str(tt?.trait_type).trim();
        const value = str(tt?.value).trim();
        if (type !== "" && value !== "") traits.push({ type, value });
        if (traits.length >= 6) break;
      }
    }
    out.push({ url: small, name: str(item?.name).trim(), id: str(item?.identifier).trim(), traits });
  }
  return out;
}

async function fetchCollectionThumbs(slug: string, limit = 3): Promise<NftThumb[] | undefined> {
  const cacheKey = `${slug}:${limit}`;
  const now = Date.now();
  const hit = thumbsCache.get(cacheKey);
  // Свежее — сразу. Протухшее — тоже сразу, а обновим в фоне (stale-forever).
  if (hit && now - hit.at < STATS_TTL_MS) return hit.thumbs;
  const stale = hit?.thumbs;
  try {
    let thumbs: NftThumb[] = [];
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
    if (thumbs.length === 0) return stale ?? undefined;
    if (thumbsCache.size >= THUMBS_CAP && !thumbsCache.has(cacheKey)) {
      const oldest = thumbsCache.keys().next().value;
      if (oldest !== undefined) thumbsCache.delete(oldest);
    }
    thumbsCache.set(cacheKey, { at: now, thumbs });
    scheduleThumbsSave();
    return thumbs;
  } catch {
    // Любой сбой фона — отдаём старое, а не пустоту.
    return stale ?? undefined;
  }
}

/** Превью NFT для предметов поиска (лимит 8, кеш как у thumbs) */
export async function getCollectionThumbs(slug: string, limit = 8): Promise<NftThumb[]> {
  return (await fetchCollectionThumbs(slug, limit).catch(() => undefined)) ?? [];
}

/* ---------- Обёртки «живьё-или-моки» для серверных страниц ---------- */

/**
 * ИСПРАВЛЕНИЕ ЗАЛИПАНИЯ МОКОВ: если живьё упало и отдали моки — кешируем
 * их всего на минуту (а не 30), чтобы витрина сама ожила при следующем
 * заходе, а не висела на заглушках полчаса.
 */
let lastCollectionsLiveAt = 0;
const MOCK_RETRY_MS = 60 * 1000;

export async function listCollectionsServer(params: {
  query?: string;
  category?: Collection["category"] | "all";
  limit?: number;
} = {}): Promise<Collection[]> {
  const { query = "", category = "all", limit = 50 } = params;
  // Кешируем только фиксированные витрины (query юзера unbounded — мимо кеша).
  // v2 — инвалидация старых записей без баннеров (добивка деталями).
  if (query.trim() === "") {
    const ttl =
      Date.now() - lastCollectionsLiveAt < SHOWCASE_TTL_MS ? SHOWCASE_TTL_MS : MOCK_RETRY_MS;
    // v3: старые дисковые записи с моками (эпоха квоты-бага) игнорируем раз
    // и навсегда; плюс провал живья больше НЕ кешируется (см. метку mocks ниже).
    // staleForever: перезагрузка в 429 покажет последнее живьё с картинками.
    try {
      return await swr(
        `collections:${category}:${limit}:v3`,
        ttl,
        () => fetchCollectionsUncached({ query: "", category, limit }),
        { staleForever: true },
      );
    } catch (e) {
      const mocks = (e as { mocks?: Collection[] })?.mocks;
      if (Array.isArray(mocks)) return mocks;
      throw e;
    }
  }
  try {
    return await fetchCollectionsUncached({ query, category, limit });
  } catch (e) {
    const mocks = (e as { mocks?: Collection[] })?.mocks;
    if (Array.isArray(mocks)) return mocks;
    throw e;
  }
}

async function fetchCollectionsUncached(params: {
  query?: string;
  category?: Collection["category"] | "all";
  limit?: number;
} = {}): Promise<Collection[]> {
  const { query = "", category = "all", limit = 50 } = params;
  const q = query.trim().toLowerCase().slice(0, 80);
  const pick = (items: Collection[]) =>
    items
      .filter((c) => (category === "all" ? true : c.category === category))
      .filter((c) => (q ? c.name.toLowerCase().includes(q) : true));
  // P1-6: query юзера — локальный фильтр по прогретому каталогу (50),
  // а не новый fan-out до 100 коллекций на каждый префикс.
  if (q) {
    try {
      const warm = await listCollectionsServer({ query: "", category: "all", limit: 50 });
      const hit = pick(warm).slice(0, Math.min(limit, 50));
      if (hit.length > 0) return hit;
    } catch {
      /* ниже — моки с меткой */
    }
    const err = new Error("opensea: fallback mocks") as Error & { mocks: Collection[] };
    err.mocks = pick(mockCollections).slice(0, limit);
    throw err;
  }
  try {
    const live = await listLiveCollections(limit);
    lastCollectionsLiveAt = Date.now();
    return pick(live).slice(0, limit);
  } catch {
    // Живьё недоступно — моки с меткой: вызывающий отдаст их БЕЗ кеширования
    // (раньше моки писались на диск и отдавались часами — корень всех бед).
    const err = new Error("opensea: fallback mocks") as Error & { mocks: Collection[] };
    err.mocks = pick(mockCollections).slice(0, limit);
    throw err;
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
