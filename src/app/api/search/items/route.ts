/**
 * GET /api/search/items — живой NFT-поиск из OpenSea (без ключа на клиенте).
 * ?query= (обязательно), ?limit= (1–20).
 */
import "server-only";

import { NextRequest } from "next/server";
import { searchLiveNfts } from "@/server/opensea";
import { checkRateLimit, clientIpFromHeaders } from "@/server/auth/rate-limit";
import { clampLimit, normalizeSearchQuery } from "@/server/guards";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store, must-revalidate" } as const;

export async function GET(req: NextRequest): Promise<Response> {
  try {
    // P1-4: анонимный поиск — по IP/подсети, до внешнего API. 429 с Retry-After.
    const ip = clientIpFromHeaders(req.headers);
    if (!checkRateLimit(`search:${ip}`, 60, 60_000)) {
      const res = Response.json({ ok: false }, { status: 429 });
      res.headers.set("Retry-After", "60");
      res.headers.set("Cache-Control", "private, no-store, must-revalidate");
      return res;
    }
    const sp = req.nextUrl.searchParams;
    // P1-6: query 2–80, иначе пусто без fan-out наружу.
    const query = normalizeSearchQuery(sp.get("query"));
    if (!query)
      return Response.json({ ok: true, items: [] }, { headers: { ...NO_STORE } });
    const limit = clampLimit(sp.get("limit"), 8, 1, 20);
    const items = await searchLiveNfts(query, limit);
    return Response.json(
      { ok: true, items },
      { headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  } catch (e) {
    console.error("[api/search/items] failed:", e);
    return Response.json(
      { ok: false },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
