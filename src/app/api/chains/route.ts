import "server-only";

import { listChainsServer } from "@/server/chains";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const chains = await listChainsServer();
    return Response.json(
      { ok: true, chains },
      { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" } },
    );
  } catch (e) {
    console.error("[api/chains] failed:", e);
    return Response.json(
      { ok: false },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
