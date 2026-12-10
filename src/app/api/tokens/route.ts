/**
 * GET /api/tokens — публичные трендовые токены (без ключа).
 * Живьё недоступно — моки, фронт разницы не видит.
 */
import "server-only";

import { NextRequest } from "next/server";
import { listTokensServer } from "@/server/tokens";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  try {
    // P1-6: унифицируем варианты limit, иначе 100 разных дорогих ключей кеша.
    const raw = Number(req.nextUrl.searchParams.get("limit") ?? "8");
    const asked = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 100) : 8;
    const limit = asked <= 8 ? 8 : asked <= 20 ? 20 : asked <= 50 ? 50 : 100;
    const data = (await listTokensServer(limit)).slice(0, asked);
    return Response.json({ ok: true, tokens: data }, { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" } });
  } catch (e) {
    console.error("[api/tokens] failed:", e);
    return Response.json(
      { ok: false },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
