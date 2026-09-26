import "server-only";

import { listChainsServer } from "@/server/chains";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const chains = await listChainsServer();
    return Response.json({ ok: true, chains });
  } catch (e) {
    console.error("[api/chains] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
