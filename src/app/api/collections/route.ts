/**
 * GET /api/collections — публичный прокси витрины (ключа тут нет и не будет).
 *
 * Клиентские виджеты (CollectionsExplorer) ходят СЮДА, а не в OpenSea
 * напрямую: ключ `OPENSEA_API_KEY` живёт только на сервере
 * (src/server/opensea.ts). Параметры: ?query=&category=&limit=.
 * Живьё недоступно — отдаём моки (фронт разницы не видит).
 */
import "server-only";

import { NextRequest } from "next/server";
import { listCollectionsServer } from "@/server/opensea";
import type { Collection } from "@/entities/collection/types";

export const dynamic = "force-dynamic";

const CATS: Array<Collection["category"] | "all"> = [
  "all",
  "trending",
  "notable",
  "top",
  "gaming",
  "pfp",
  "art",
  "cards",
];

export async function GET(req: NextRequest): Promise<Response> {
  try {
    const sp = req.nextUrl.searchParams;
    // P1-6: query режем до 80 до обогащения (пустой — витрина, короткий — локальный фильтр).
    const rawQuery = (sp.get("query") ?? "").trim().replace(/\s+/g, " ");
    const query = rawQuery.length > 80 ? rawQuery.slice(0, 80) : rawQuery;
    const rawCat = sp.get("category") ?? "all";
    const category = (CATS as string[]).includes(rawCat) ? (rawCat as Collection["category"] | "all") : "all";
    const limitRaw = Number(sp.get("limit") ?? "50");
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 1), 100) : 50;
    const collections = await listCollectionsServer({ query, category, limit });
    // P0-1 + P1-6: публичный CDN-кеш только для фиксированных витрин
    // (query пустой, limit из набора). Произвольный query юзера —
    // unbounded варианты ключа, кешируем как приватный no-store.
    const isFixedShowcase = query.trim() === "" && [30, 40, 50].includes(limit);
    const headers = isFixedShowcase
      ? { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" }
      : { "Cache-Control": "private, no-store, must-revalidate" };
    return Response.json({ ok: true, collections }, { headers });
  } catch (e) {
    console.error("[api/collections] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
