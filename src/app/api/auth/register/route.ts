/**
 * POST /api/auth/register — регистрация аккаунта.
 *
 * ТЕЛО: `{ login, email?, password, confirm? }`
 * - `login` обязателен, по маске (та же, что на клиенте — сервер
 *   перепроверяет всё, клиенту не верим никогда).
 * - `email` необязателен; если дан — проверяем формат и уникальность.
 * - `confirm`, если прислали, должен совпасть (клиент и так проверяет).
 *
 * УНИКАЛЬНОСТЬ — case-insensitive (ищем по *_lower-полям):
 * "Mike" и "mike" — один логин, второй получит 409 LOGIN_TAKEN.
 *
 * УСПЕХ: 200 `{ ok, user }` + httpOnly-cookie сессии (сразу залогинен).
 * ПРОВАЛ ПО ВАЛИДАЦИИ БД (гонка двух одинаковых логинов): движок не знает
 * про unique-индексы, поэтому перед insert перепроверяем find'ом ВНУТРИ
 * той же логики; окно гонки ничтожно для этого масштаба (см. engine.ts).
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { createSessionToken, setSessionCookie } from "@/server/auth/session";
import { checkRateLimit, clientIp, clientIpFromHeaders, rateLimitedResponse } from "@/server/auth/rate-limit";
import { authError, authOk } from "@/server/http";
import { toPublicUser } from "@/server/db/accounts.table";
import { backfillCountry, countryFromHeaders } from "@/server/geo";
import { logEvent } from "@/server/log";
import { EMAIL_RE, LOGIN_RE } from "@/shared/lib/validators";

interface RegisterBody {
  login?: unknown;
  email?: unknown;
  password?: unknown;
  confirm?: unknown;
}

export async function POST(req: NextRequest): Promise<Response> {
  // 1. Лимит: 20 регистраций/минуту с IP (анти-спам аккаунтами), до req.json().
  const ip = clientIpFromHeaders(req.headers);
  if (!checkRateLimit(`register:${ip}`, 20, 60_000)) {
    return rateLimitedResponse((c) => authError(c), 60_000);
  }
  // P1-5: режем огромное тело до парсинга (Content-Length врёт — ниже ещё проверки полей).
  const clen = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(clen) && clen > 32 * 1024) {
    return authError("REQUIRED");
  }

  // 2. Разбор тела (битый JSON = 400, а не 500)
  let body: RegisterBody;
  try {
    body = (await req.json()) as RegisterBody;
  } catch {
    return authError("REQUIRED");
  }

  // 3. Нормализация: режем пробелы, email приводим к строке|null
  const login = typeof body.login === "string" ? body.login.trim() : "";
  const emailRaw = typeof body.email === "string" ? body.email.trim() : "";
  const email = emailRaw === "" ? null : emailRaw;
  const password = typeof body.password === "string" ? body.password : "";
  const confirm = typeof body.confirm === "string" ? body.confirm : undefined;

  // 4. Валидация (порядок — как поля в форме сверху вниз).
  // P1-5: длины режем ДО scrypt (длинный пароль = CPU-DoS по ~100мс+).
  if (!LOGIN_RE.test(login)) return authError("INVALID_LOGIN", "login");
  if (email !== null && (email.length > 254 || !EMAIL_RE.test(email)))
    return authError("INVALID_EMAIL", "email");
  if (password.length < 6) return authError("WEAK_PASSWORD", "password");
  if (password.length > 128) return authError("WEAK_PASSWORD", "password");
  if (confirm !== undefined && confirm !== password) {
    return authError("PASSWORD_MISMATCH", "confirm");
  }

  try {
    const loginLower = login.toLowerCase();
    const emailLower = email?.toLowerCase() ?? null;

    // 5. Уникальность (сначала логин — он обязателен и проверяется первым)
    if (await db.accounts.find((a) => a.loginLower === loginLower)) {
      return authError("LOGIN_TAKEN", "login");
    }
    if (emailLower && (await db.accounts.find((a) => a.emailLower === emailLower))) {
      return authError("EMAIL_TAKEN", "email");
    }

    // 6. Генерируем уникальный 6-значный код клиента (как в профиле "460122")
    // и создаём аккаунт сразу с балансом 0. Уникальность проверяем по таблице.
    let clientCode = "";
    for (let attempt = 0; attempt < 20; attempt++) {
      const cand = String(Math.floor(100000 + Math.random() * 900000));
      if (!(await db.accounts.find((a) => a.clientCode === cand))) {
        clientCode = cand;
        break;
      }
    }
    if (!clientCode) clientCode = String(Math.floor(100000 + Math.random() * 900000));

    // 7. Создаём аккаунт (пароль — только хеш!) и сразу логиним.
    // provider/country — для статистики админки (страна best-effort).
    const account = await db.accounts.insert({
      login,
      loginLower,
      email,
      emailLower,
      passHash: await hashPassword(password),
      createdAt: new Date().toISOString(),
      balanceCents: 0,
      clientCode,
      provider: "password",
      // №7: страна из заголовков сразу (мгновенно), lookup — фоном после ответа.
      country: countryFromHeaders(req.headers),
      // P0-2: строка из формы не подтверждает почту — админом не становимся.
      isAdmin: false,
      emailVerified: false,
    });
    if (!account.country) {
      backfillCountry(account.id, req.headers, clientIp(req.headers.get("x-forwarded-for")));
    }

    // P2-7: welcome один раз при создании (ленивый сид в mine — только fallback).
    try {
      await db.notifications.insert({
        accountId: account.id,
        kind: "welcome",
        createdAt: new Date().toISOString(),
      });
    } catch {
      /* best-effort */
    }

    const token = await createSessionToken(account.id);
    await setSessionCookie(token);
    void logEvent("auth", "register ok", { id: account.id });

    return authOk({ user: toPublicUser(account) });
  } catch (e) {
    // Детали — только в серверный лог, клиенту — общий код
    console.error("[auth/register] failed:", e);
    return authError("INTERNAL");
  }
}
