/**
 * POST /api/profile/avatar — кастомный аватар (Settings → Profile).
 *
 * ТЕЛО: `{ image: "data:image/png;base64,..." | null }` (null = сбросить
 * к пиксельному identicon по ID аккаунта). Картинка уже data:URL из
 * FileReader (клиент), сервер лишь валидирует префикс и размер.
 *
 * Лимит: 2MB base64 (после префикса), типы: png/jpg/jpeg/gif/webp.
 * + лимит частоты 20/мин с IP. УСПЕХ: 200 `{ ok, user: PublicUser }`.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db, toPublicUser } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { profileError, profileOk } from "@/server/http";

const MAX_LEN = 2 * 1024 * 1024; // 2MB base64 без префикса
const DATA_RE = /^data:image\/(png|jpe?g|gif|webp);base64,/i;

export async function POST(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(`profile-avatar:${clientIp(req.headers.get("x-forwarded-for"))}`, 20, 60_000)) {
    return profileError("TOO_MANY_REQUESTS");
  }
  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");

  let raw: unknown;
  try {
    const body = (await req.json()) as { image?: unknown };
    raw = body.image;
  } catch {
    return profileError("INVALID_AMOUNT");
  }

  // null/"" = сброс
  if (raw === null || raw === "") {
    const updated = await db.accounts.update(user.id, { avatarImage: "" });
    if (!updated) return profileError("UNAUTHORIZED");
    return profileOk({ user: toPublicUser(updated) });
  }

  if (typeof raw !== "string" || !DATA_RE.test(raw)) {
    return profileError("INVALID_AMOUNT", "image");
  }
  // Длина без data:-префикса (чистый base64)
  const base64 = raw.replace(DATA_RE, "");
  if (base64.length > MAX_LEN || base64.length % 4 !== 0) {
    return profileError("INVALID_AMOUNT", "image");
  }

  try {
    const updated = await db.accounts.update(user.id, { avatarImage: raw });
    if (!updated) return profileError("UNAUTHORIZED");
    return profileOk({ user: toPublicUser(updated) });
  } catch (e) {
    console.error("[profile/avatar] failed:", e);
    return profileError("INTERNAL");
  }
}
