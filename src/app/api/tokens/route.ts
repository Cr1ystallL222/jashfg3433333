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
    const raw = Number(req.nextUrl.searchParams.get("limit") ?? "8");
    const limit = Number.isFinite(raw) ? Math.min(Math.max(Math.floor(raw), 1), 100) : 8;
    const data = await listTokensServer(limit);
    return Response.json({ ok: true, tokens: data }, { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" } });
  } catch (e) {
    console.error("[api/tokens] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
