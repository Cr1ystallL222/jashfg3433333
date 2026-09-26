/**
 * PATCH /api/profile — редактирование профиля (Settings → Profile).
 *
 * ТЕЛО (все поля опциональны, присылайте только изменённое):
 * `{ login?, bio?, url? }` — пробелы режем, bio ≤160, url ≤120.
 * - `login` — маска LOGIN_RE (3–30, латиница/цифры/._-), уникален
 *   case-insensitive (свой текущий — можно, чужие — LOGIN_TAKEN).
 * - `url` — пусто или `http(s)://...`, иначе INVALID_URL.
 * - email НЕ меняется (показывается замаскированным, как в оригинале).
 *
 * УСПЕХ: 200 `{ ok, user: PublicUser }` — фронт обновляет сессию.
 * Лимит: 20 правок/минуту с IP (анти-спам сменами логина).
 */
import "server-only";

import { NextRequest } from "next/server";
import { db, toPublicUser } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { profileError, profileOk } from "@/server/http";
import { LOGIN_RE } from "@/shared/lib/validators";

const MAX_BIO = 160;
const MAX_URL = 120;
const URL_RE = /^https?:\/\/\S+$/i;

export async function PATCH(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(`profile:${clientIp(req.headers.get("x-forwarded-for"))}`, 20, 60_000)) {
    return profileError("TOO_MANY_REQUESTS");
  }

  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");

  let login: unknown;
  let bio: unknown;
  let url: unknown;
  try {
    const body = (await req.json()) as { login?: unknown; bio?: unknown; url?: unknown };
    login = body.login;
    bio = body.bio;
    url = body.url;
  } catch {
    return profileError("INTERNAL");
  }

  const patch: { login?: string; loginLower?: string; bio?: string; url?: string } = {};

  if (login !== undefined) {
    if (typeof login !== "string" || !LOGIN_RE.test(login.trim())) {
      return profileError("INVALID_LOGIN", "login");
    }
    const clean = login.trim();
    // Свой текущий логин — ок, чужой занятый — LOGIN_TAKEN
    const taken = await db.accounts.find(
      (a) => a.loginLower === clean.toLowerCase() && a.id !== user.id,
    );
    if (taken) return profileError("LOGIN_TAKEN", "login");
    patch.login = clean;
    patch.loginLower = clean.toLowerCase();
  }

  if (bio !== undefined) {
    patch.bio = typeof bio === "string" ? bio.trim().slice(0, MAX_BIO) : "";
  }

  if (url !== undefined) {
    const clean = typeof url === "string" ? url.trim().slice(0, MAX_URL) : "";
    if (clean !== "" && !URL_RE.test(clean)) return profileError("INVALID_URL", "url");
    patch.url = clean;
  }

  try {
    const updated = await db.accounts.update(user.id, patch);
    if (!updated) return profileError("UNAUTHORIZED");
    return profileOk({ user: toPublicUser(updated) });
  } catch (e) {
    console.error("[profile/PATCH] failed:", e);
    return profileError("INTERNAL");
  }
}
