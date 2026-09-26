/**
 * GET /api/auth/me — кто сейчас залогинен.
 *
 * Всегда 200: `{ ok: true, user }`, где user — null для гостя.
 * Именно null (а не 401) — чтобы клиентский `useSession()` не ловил
 * "ошибку" на каждой первой загрузке у незалогиненных.
 */
import "server-only";

import { getSessionUser } from "@/server/auth/session";
import { authOk } from "@/server/http";

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  return authOk({ user });
}
