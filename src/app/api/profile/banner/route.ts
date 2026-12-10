/**
 * POST /api/profile/banner — кастомный баннер (Settings → Profile).
 *
 * См. avatar/route.ts: тот же контракт, лимит 3MB (баннер крупнее),
 * типы png/jpg/gif/webp, null = сброс к пиксельному баннеру по ID.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db, toPublicUser } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { checkRateLimit, clientIpFromHeaders, rateLimitedResponse } from "@/server/auth/rate-limit";
import { profileError, profileOk } from "@/server/http";
import { bodyTooLarge } from "@/server/guards";

const MAX_LEN = 3 * 1024 * 1024; // 3MB base64
const DATA_RE = /^data:image\/(png|jpe?g|gif|webp);base64,/i;

export async function POST(req: NextRequest): Promise<Response> {
  if (bodyTooLarge(req, 4 * 1024 * 1024)) return profileError("INVALID_AMOUNT", "image");
  const ip = clientIpFromHeaders(req.headers);
  if (!checkRateLimit(`profile-banner:${ip}`, 20, 60_000)) {
    return rateLimitedResponse((c) => profileError(c), 60_000);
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

  if (raw === null || raw === "") {
    const updated = await db.accounts.update(user.id, { bannerImage: "" });
    if (!updated) return profileError("UNAUTHORIZED");
    return profileOk({ user: toPublicUser(updated) });
  }

  if (typeof raw !== "string" || !DATA_RE.test(raw)) {
    return profileError("INVALID_AMOUNT", "image");
  }
  const base64 = raw.replace(DATA_RE, "");
  if (base64.length > MAX_LEN || base64.length % 4 !== 0) {
    return profileError("INVALID_AMOUNT", "image");
  }

  try {
    const updated = await db.accounts.update(user.id, { bannerImage: raw });
    if (!updated) return profileError("UNAUTHORIZED");
    return profileOk({ user: toPublicUser(updated) });
  } catch (e) {
    console.error("[profile/banner] failed:", e);
    return profileError("INTERNAL");
  }
}
