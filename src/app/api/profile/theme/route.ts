/**
 * PUT /api/profile/theme — запомнить последнюю тему юзера (для статистики админки).
 *
 * ТЕЛО: `{ theme: "dark" | "light" }`
 * - Шлёт клиент сам (ThemeReporter) при входе и смене темы, fire-and-forget.
 * - Гость → 401 (гости в статистике тем не участвуют — им некуда писать).
 * - Мусор → 400 INVALID_THEME. Тексты ошибок — на фронте, как везде.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { profileError, profileOk } from "@/server/http";
import { isTheme } from "@/shared/theme/theme";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");
  let body: { theme?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json(
      { ok: false, code: "INVALID_THEME" },
      { status: 400, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
  if (!isTheme(body.theme)) {
    return Response.json(
      { ok: false, code: "INVALID_THEME" },
      { status: 400, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
  try {
    // P2-7: no-op запись не пишем (экономим полную перезапись accounts.json).
    const current = await db.accounts.findById(user.id);
    if (current?.theme !== body.theme) {
      await db.accounts.update(user.id, { theme: body.theme });
    }
    return profileOk({ theme: body.theme });
  } catch (e) {
    console.error("[profile/theme] failed:", e);
    return Response.json(
      { ok: false, code: "INTERNAL" },
      { status: 500, headers: { "Cache-Control": "private, no-store, must-revalidate" } },
    );
  }
}
