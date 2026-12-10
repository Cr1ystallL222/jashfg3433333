/**
 * GET /api/collections/[slug]/thumbs — превью NFT коллекции (без ключа на клиенте).
 * ?limit=8 — сколько картинок (по умолчанию 8).
 */
import "server-only";

import { getCollectionThumbs } from "@/server/opensea";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  try {
    const { slug } = await params;
    const limitRaw = Number(new URL(req.url).searchParams.get("limit"));
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 24) : 8;
    const thumbs = await getCollectionThumbs(slug, limit);
    return Response.json(
      { ok: true, thumbs },
      { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" } },
    );
  } catch (e) {
    console.error("[api/collections/slug/thumbs] failed:", e);
    return Response.json(
      { ok: false, thumbs: [] },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
