/**
 * POST /api/auth/logout — разлогин.
 *
 * Удаляет строку сессии из sessions.json и чистит cookie.
 * Идемпотентен: без сессии тоже отвечает ok (клиент просто чистит стейт).
 */
import "server-only";

import { destroySession } from "@/server/auth/session";
import { authOk } from "@/server/http";

export async function POST(): Promise<Response> {
  await destroySession();
  return authOk({});
}
