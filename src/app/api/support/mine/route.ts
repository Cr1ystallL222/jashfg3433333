/**
 * GET /api/support/mine — обращения текущего юзера (для /support).
 *
 * Только залогиненные. Отдаём свои тикеты новыми сверху, вместе
 * с ответами менеджера (`replies`) и статусами — юзер видит диалог
 * прямо на сайте, без Telegram.
 *
 * УСПЕХ: 200 `{ ok, tickets: SupportRow[] }`.
 */
import "server-only";

import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { supportError, supportOk } from "@/server/http";

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return supportError("UNAUTHORIZED");

  try {
    const all = await db.support.all();
    const mine = all
      .filter((t) => t.accountId === user.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return supportOk({ tickets: mine });
  } catch (e) {
    console.error("[support/mine] failed:", e);
    return supportError("INTERNAL");
  }
}
