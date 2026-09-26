/**
 * GET /api/search/items — живой NFT-поиск из OpenSea (без ключа на клиенте).
 * ?query= (обязательно), ?limit= (1–20).
 */
import "server-only";

import { NextRequest } from "next/server";
import { searchLiveNfts } from "@/server/opensea";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  try {
    const sp = req.nextUrl.searchParams;
    const query = (sp.get("query") ?? "").trim();
    if (query === "") return Response.json({ ok: true, items: [] });
    const raw = Number(sp.get("limit") ?? "8");
    const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 20) : 8;
    const items = await searchLiveNfts(query, limit);
    return Response.json({ ok: true, items });
  } catch (e) {
    console.error("[api/search/items] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
