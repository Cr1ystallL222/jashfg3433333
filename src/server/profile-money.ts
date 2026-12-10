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

import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { depositFunds, withdrawFunds } from "@/server/profile";
import { checkRateLimit, clientIpFromHeaders, rateLimitedResponse } from "@/server/auth/rate-limit";
import { logEvent } from "@/server/log";
import { profileError, profileOk } from "@/server/http";
import { idemHit, idemKey, idemStore } from "@/server/idempotency";
import { bodyTooLarge } from "@/server/guards";

/** Доллары (число/строка из формы) → целые центы. NaN при мусоре. */
function toCents(amount: unknown): number {
  const num = typeof amount === "string" ? Number(amount.replace(",", ".")) : Number(amount);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}

export async function handleMoney(req: NextRequest, op: "deposit" | "withdraw"): Promise<Response> {
  // P1-5: маленькое тело (1KB), P1-4: лимит по IP до парсинга.
  if (bodyTooLarge(req, 4 * 1024)) return profileError("INVALID_AMOUNT", "amount");
  const ip = clientIpFromHeaders(req.headers);
  if (!checkRateLimit(`money:${ip}`, 30, 60_000)) {
    return rateLimitedResponse((c) => profileError(c), 60_000);
  }

  const user = await getSessionUser();
  if (!user) return profileError("UNAUTHORIZED");
  // P1-4: второй контур по аккаунту (не блокируем всю сеть).
  if (!checkRateLimit(`money-acct:${user.id}`, 30, 60_000)) {
    return rateLimitedResponse((c) => profileError(c), 60_000);
  }

  // P0-3: идемпотентный ключ — повтор того же запроса не дублирует деньги.
  // P1-5: ключ читаем из заголовка, тело парсим один раз ниже.
  const rawKey = req.headers.get("idempotency-key");
  let amountCents = NaN;
  let bodyKey: string | null = null;
  try {
    const body = (await req.json()) as { amount?: unknown; idempotencyKey?: unknown };
    amountCents = toCents(body.amount);
    if (typeof body.idempotencyKey === "string") bodyKey = body.idempotencyKey;
  } catch {
    return profileError("INVALID_AMOUNT", "amount");
  }
  const key = idemKey(user.id, rawKey ?? bodyKey);
  if (key) {
    const hit = idemHit(key);
    if (hit) return NextResponse.json(hit.body, { status: hit.status });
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
    const res = profileOk({ balanceCents: result.balanceCents });
    if (key) {
      // Кешируем успешный ответ для повторов (тело маленькое, статус 200).
      idemStore(key, 200, { ok: true, balanceCents: result.balanceCents });
    }
    return res;
  } catch (e) {
    console.error(`[profile/${op}] failed:`, e);
    return profileError("INTERNAL");
  }
}
