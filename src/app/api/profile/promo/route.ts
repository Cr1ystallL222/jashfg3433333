/**
 * POST /api/profile/promo — применить промокод.
 *
 * ТЕЛО: `{ code }` (регистр не важен, пробелы режем).
 * УСПЕХ: 200 `{ ok, balanceCents, amountCents, code }` — фронт обновляет
 * баланс и ленту без перезагрузки.
 * ОШИБКИ: 401 / 404 PROMO_INVALID / 409 PROMO_USED / 429.
 */
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { applyPromoCode } from "@/server/profile";
import { checkRateLimit, clientIpFromHeaders, rateLimitedResponse } from "@/server/auth/rate-limit";
import { profileError, profileOk } from "@/server/http";
import { idemHit, idemKey, idemStore } from "@/server/idempotency";
import { bodyTooLarge } from "@/server/guards";

export async function POST(req: NextRequest): Promise<Response> {
  if (bodyTooLarge(req, 4 * 1024)) return profileError("PROMO_INVALID", "code");
  const ip = clientIpFromHeaders(req.headers);
  if (!checkRateLimit(`promo:${ip}`, 30, 60_000)) {
    return rateLimitedResponse((c) => profileError(c), 60_000);
  }

  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");

  let code = "";
  let bodyKey: string | null = null;
  try {
    const body = (await req.json()) as { code?: unknown; idempotencyKey?: unknown };
    if (typeof body.code === "string") code = body.code;
    if (typeof body.idempotencyKey === "string") bodyKey = body.idempotencyKey;
  } catch {
    return profileError("PROMO_INVALID", "code");
  }
  if (code.trim() === "") return profileError("PROMO_INVALID", "code");
  // P0-3: повторный POST с тем же ЯВНЫМ ключом — вернуть первый результат.
  // Без ключа — обычная защита от дубля через сериализацию в applyPromoCode.
  const key = idemKey(user.id, req.headers.get("idempotency-key") ?? bodyKey);
  if (key) {
    const hit = idemHit(key);
    if (hit) return NextResponse.json(hit.body, { status: hit.status });
  }

  try {
    const result = await applyPromoCode(user.id, code);
    if (!result.ok) {
      return profileError(result.error, "code");
    }
    if (key) {
      idemStore(key, 200, {
        ok: true,
        balanceCents: result.balanceCents,
        amountCents: result.amountCents,
        code: result.code,
      });
    }
    return profileOk({
      balanceCents: result.balanceCents,
      amountCents: result.amountCents,
      code: result.code,
    });
  } catch (e) {
    console.error("[profile/promo] failed:", e);
    return profileError("INTERNAL");
  }
}
