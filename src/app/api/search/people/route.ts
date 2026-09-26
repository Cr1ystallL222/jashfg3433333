/**
 * GET /api/search/people — живые люди из OpenSea (без ключа).
 * ?query= (обязательно), ?limit= (1–12). Пустой запрос — пусто (моки
 * отдаёт сама модалка). Ошибка живья — ok:false, модалка берёт моки.
 */
import "server-only";

import { NextRequest } from "next/server";
import { searchLivePeople } from "@/server/opensea";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  try {
    const sp = req.nextUrl.searchParams;
    const query = (sp.get("query") ?? "").trim();
    if (query === "") return Response.json({ ok: true, people: [] });
    const raw = Number(sp.get("limit") ?? "8");
    const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 12) : 8;
    const people = await searchLivePeople(query, limit);
    return Response.json({ ok: true, people });
  } catch (e) {
    console.error("[api/search/people] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
