/**
 * GET /api/profile/me — весь профиль одним запросом.
 *
 * Без сессии → 401 UNAUTHORIZED (профиль — приватная зона, в отличие
 * от мягкого /api/auth/me, который отдаёт null гостям).
 *
 * Ответ: `{ ok: true, profile: ProfileView }` (баланс, код клиента,
 * статы, последние операции и транзакции — см. server/profile.ts).
 */
import "server-only";

import { getSessionUser } from "@/server/auth/session";
import { getProfileView } from "@/server/profile";
import { profileError, profileOk } from "@/server/http";

export async function GET(): Promise<Response> {
  try {
    const user = await getSessionUser();
    if (!user) return profileError("UNAUTHORIZED");

    const profile = await getProfileView(user.id);
    if (!profile) return profileError("UNAUTHORIZED");

    return profileOk({ profile });
  } catch (e) {
    console.error("[profile/me] failed:", e);
    return profileError("INTERNAL");
  }
}
