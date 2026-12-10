/**
 * GET /api/search/people — живые люди из OpenSea (без ключа).
 * ?query= (обязательно), ?limit= (1–12). Пустой запрос — пусто (моки
 * отдаёт сама модалка). Ошибка живья — ok:false, модалка берёт моки.
 */
import "server-only";

import { NextRequest } from "next/server";
import { searchLivePeople } from "@/server/opensea";
import { checkRateLimit, clientIpFromHeaders } from "@/server/auth/rate-limit";
import { clampLimit, normalizeSearchQuery } from "@/server/guards";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store, must-revalidate" } as const;

export async function GET(req: NextRequest): Promise<Response> {
  try {
    const ip = clientIpFromHeaders(req.headers);
    if (!checkRateLimit(`search:${ip}`, 60, 60_000)) {
      const res = Response.json({ ok: false }, { status: 429 });
      res.headers.set("Retry-After", "60");
      res.headers.set("Cache-Control", "private, no-store, must-revalidate");
      return res;
    }
    const sp = req.nextUrl.searchParams;
    const query = normalizeSearchQuery(sp.get("query"));
    if (!query) return Response.json({ ok: true, people: [] }, { headers: { ...NO_STORE } });
    const limit = clampLimit(sp.get("limit"), 8, 1, 12);
    const people = await searchLivePeople(query, limit);
    // P0-1: поиск по произвольному query — никогда в общий кеш.
    return Response.json(
      { ok: true, people },
      { headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  } catch (e) {
    console.error("[api/search/people] failed:", e);
    return Response.json(
      { ok: false },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
