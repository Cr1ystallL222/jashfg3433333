/**
 * GET /api/collections/[slug] — публичная карточка коллекции (без ключа).
 * Живьё недоступно/нет такой — 404, фронт покажет not-found.
 */
import "server-only";

import { getCollectionServer } from "@/server/opensea";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  try {
    const { slug } = await params;
    const collection = await getCollectionServer(slug);
    if (!collection)
      return Response.json(
        { ok: false },
        { status: 404, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
      );
    return Response.json(
      { ok: true, collection },
      { headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600" } },
    );
  } catch (e) {
    console.error("[api/collections/slug] failed:", e);
    return Response.json(
      { ok: false },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
