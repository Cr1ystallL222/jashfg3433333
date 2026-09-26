/**
 * POST /api/profile/promo — применить промокод.
 *
 * ТЕЛО: `{ code }` (регистр не важен, пробелы режем).
 * УСПЕХ: 200 `{ ok, balanceCents, amountCents, code }` — фронт обновляет
 * баланс и ленту без перезагрузки.
 * ОШИБКИ: 401 / 404 PROMO_INVALID / 409 PROMO_USED / 429.
 */
import "server-only";

import { NextRequest } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { applyPromoCode } from "@/server/profile";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { profileError, profileOk } from "@/server/http";

export async function POST(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(`promo:${clientIp(req.headers.get("x-forwarded-for"))}`, 30, 60_000)) {
    return profileError("TOO_MANY_REQUESTS");
  }

  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");

  let code = "";
  try {
    const body = (await req.json()) as { code?: unknown };
    if (typeof body.code === "string") code = body.code;
  } catch {
    return profileError("PROMO_INVALID", "code");
  }
  if (code.trim() === "") return profileError("PROMO_INVALID", "code");

  try {
    const result = await applyPromoCode(user.id, code);
    if (!result.ok) {
      return profileError(result.error, "code");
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
