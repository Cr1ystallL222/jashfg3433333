/**
 * Репозиторий коллекций.
 *
 * Живые данные OpenSea — через НАШ прокси `/api/collections[*]`
 * (ключ `OPENSEA_API_KEY` светить в браузер нельзя, см. src/server/opensea.ts).
 * Поэтому здесь только fetch — работает и в клиенте, и где угодно.
 * Нет сети/свежих данных — прокси сам отдаст моки, фронт разницы не видит.
 *
 * Серверные страницы (/app/page.tsx) импортируют `@/server/opensea`
 * напрямую (без HTTP-хопа в себя) — контракт тот же.
 */
import type { Collection, Timeframe } from "@/entities/collection/types";

export interface ListParams {
  query?: string;
  category?: Collection["category"] | "all";
  limit?: number;
  /** Пока не влияет на цифры (мок), но уже в контракте для API */
  timeframe?: Timeframe;
}

/**
 * Клиентский кеш прокси (3 мин): возврат на /collections не дёргает
 * сеть заново. Ключ — параметры целиком, мутировать выдачу запрещено
 * (копия при чтении).
 */
const proxyCache = new Map<string, { at: number; items: Collection[] }>();
const PROXY_TTL_MS = 3 * 60 * 1000;

export async function listCollections(params: ListParams = {}): Promise<Collection[]> {
  const { query = "", category = "all", limit = 50 } = params;
  const key = JSON.stringify({ query, category, limit });
  const now = Date.now();
  const hit = proxyCache.get(key);
  if (hit && now - hit.at < PROXY_TTL_MS) return [...hit.items];
  const qs = new URLSearchParams({ query, category, limit: String(limit) });
  const res = await fetch(`/api/collections?${qs.toString()}`, { cache: "no-store" });
  const data = (await res.json()) as { ok: boolean; collections?: Collection[] };
  const items = data.ok && Array.isArray(data.collections) ? data.collections : [];
  if (proxyCache.size > 100) proxyCache.clear();
  proxyCache.set(key, { at: now, items });
  return [...items];
}

export async function getCollection(slug: string): Promise<Collection | undefined> {
  const res = await fetch(`/api/collections/${encodeURIComponent(slug)}`, { cache: "no-store" });
  if (!res.ok) return undefined;
  const data = (await res.json()) as { ok: boolean; collection?: Collection };
  return data.ok ? data.collection : undefined;
}
