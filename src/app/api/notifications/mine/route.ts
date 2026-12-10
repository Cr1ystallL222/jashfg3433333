/**
 * GET /api/notifications/mine — системные уведомления текущего юзера.
 *
 * Только залогиненные. Отдаём свои новыми сверху + флаг звука
 * (`sound`: админский рубильник — тихо всем или дилинькать).
 * Ленивый сид: если у аккаунта ещё нет системных уведомлений —
 * создаём `welcome` (так приветствие получат и старые аккаунты).
 *
 * УСПЕХ: 200 `{ ok, notifications: NotificationRow[], sound: boolean }`.
 */
import "server-only";

import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { getSiteAppearance } from "@/server/appearance";
import { supportError, supportOk } from "@/server/http";

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return supportError("UNAUTHORIZED");

  try {
    // P2-7: отдаём только последние 50 + счётчик (полный скан таблицы
    // остаётся, но ответ лёгкий; индексы — после переезда на Postgres).
    const NOTIF_LIMIT = 50;
    // №5: один скан вместо трёх. Welcome сеется при создании аккаунта,
    // здесь — только fallback для старых (гонка даст максимум второй welcome).
    let mine = (await db.notifications.all()).filter((n) => n.accountId === user.id);
    if (mine.length === 0) {
      await db.notifications.insert({
        accountId: user.id,
        kind: "welcome",
        createdAt: new Date().toISOString(),
      });
      mine = (await db.notifications.all()).filter((n) => n.accountId === user.id);
    }
    mine.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const total = mine.length;
    const slice = mine.slice(0, NOTIF_LIMIT);
    const sound = (await getSiteAppearance()).notifySound;
    return supportOk({ notifications: slice, total, sound });
  } catch (e) {
    console.error("[notifications/mine] failed:", e);
    return supportError("INTERNAL");
  }
}
