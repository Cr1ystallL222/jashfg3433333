/**
 * Общий хендлер POST /api/profile/deposit и /api/profile/withdraw.
 *
 * ТЕЛО ОБОИХ: `{ amount }`, где amount — доллары числом или строкой
 * ("12.50" из инпута). Сервер переводит в центы сам:
 *   Math.round(Number(amount) * 100)
 * Не число / ≤0 / больше потолка → 400 INVALID_AMOUNT.
 * Вывод больше баланса → 400 INSUFFICIENT_FUNDS.
 *
 * Это ДЕМО-шлюз (деньги "приходят" сразу). Настоящий эквайринг позже
 * встанет между валидацией и вызовом depositFunds/withdrawFunds —
 * сигнатуры менять не придётся.
 */
import "server-only";

import { NextRequest } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { depositFunds, withdrawFunds } from "@/server/profile";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { logEvent } from "@/server/log";
import { profileError, profileOk } from "@/server/http";

/** Доллары (число/строка из формы) → целые центы. NaN при мусоре. */
function toCents(amount: unknown): number {
  const num = typeof amount === "string" ? Number(amount.replace(",", ".")) : Number(amount);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}

export async function handleMoney(req: NextRequest, op: "deposit" | "withdraw"): Promise<Response> {
  if (!checkRateLimit(`money:${clientIp(req.headers.get("x-forwarded-for"))}`, 30, 60_000)) {
    return profileError("TOO_MANY_REQUESTS");
  }

  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");

  let amountCents = NaN;
  try {
    const body = (await req.json()) as { amount?: unknown };
    amountCents = toCents(body.amount);
  } catch {
    return profileError("INVALID_AMOUNT", "amount");
  }

  try {
    const result =
      op === "deposit"
        ? await depositFunds(user.id, amountCents)
        : await withdrawFunds(user.id, amountCents);
    if (!result.ok) {
      return profileError(result.error, "amount");
    }
    void logEvent("money", `${op} ok`, { id: user.id, balanceCents: result.balanceCents });
    return profileOk({ balanceCents: result.balanceCents });
  } catch (e) {
    console.error(`[profile/${op}] failed:`, e);
    return profileError("INTERNAL");
  }
}
