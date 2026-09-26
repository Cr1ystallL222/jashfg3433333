/**
 * POST /api/auth/logout-all — разлогин на всех устройствах.
 *
 * Сносит ВСЕ сессии аккаунта из sessions.json и чистит cookie.
 * Кейс — «Log out of all devices» в настройках (Security).
 * Идемпотентен: без сессии тоже отвечает ok (как обычный logout).
 */
import "server-only";

import { clearSessionCookie, destroyAllSessions, getSessionUser } from "@/server/auth/session";
import { authOk } from "@/server/http";

export async function POST(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) {
    // Сессии уже нет (или протухла) — чистим cookie, идемпотентно как logout
    await clearSessionCookie();
    return authOk({ removed: 0 });
  }
  const removed = await destroyAllSessions(user.id);
  return authOk({ removed });
}
