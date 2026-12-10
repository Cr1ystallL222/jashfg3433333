/**
 * POST /api/auth/login — вход по логину ИЛИ email + пароль.
 *
 * ТЕЛО: `{ identifier, password }`
 * - В идентификаторе есть `@` — ищем по email, иначе — по логину
 *   (та же логика, что в клиентском `isValidIdentifier`).
 *
 * БЕЗОПАСНОСТЬ ОТВЕТОВ: при любом промахе (нет юзера / не тот пароль) —
 * одинаковый 401 INVALID_CREDENTIALS. Раздельные "нет такого юзера" и
 * "неверный пароль" позволили бы перебирать существующие логины.
 *
 * СКОРОСТЬ ОТВЕТА: scrypt считается ~100мс и для верного, и для неверного
 * пароля; для НЕсуществующего юзера делаем холостой хеш мусорной строки,
 * чтобы время ответа не выдавало факт существования логина (timing-атака).
 * Дешевле одного хеша, спокойнее на порядок.
 *
 * УСПЕХ: 200 `{ ok, user }` + httpOnly-cookie сессии.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { createSessionToken, setSessionCookie } from "@/server/auth/session";
import { checkRateLimit, clientIpFromHeaders, rateLimitedResponse } from "@/server/auth/rate-limit";
import { clientIp } from "@/server/auth/rate-limit";
import { ensureAccountOrigin } from "@/server/geo";
import { logEvent } from "@/server/log";
import { authError, authOk } from "@/server/http";
import { toPublicUser } from "@/server/db/accounts.table";

/** Мусор для холостого хеша (см. шапку: выравнивание времени ответа) */
const DUMMY_HASH_SEED = "dummy:user-not-found";

interface LoginBody {
  identifier?: unknown;
  password?: unknown;
}

export async function POST(req: NextRequest): Promise<Response> {
  // 1. Лимит строже, чем на регистрацию: 20 попыток/минуту (анти-брутфорс).
  // P1-4: до дорогой работы (scrypt), по IP; ниже — второй контур по аккаунту.
  const ip = clientIpFromHeaders(req.headers);
  if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
    return rateLimitedResponse((c) => authError(c), 60_000);
  }

  let body: LoginBody;
  try {
    body = (await req.json()) as LoginBody;
  } catch {
    return authError("REQUIRED");
  }

  const identifier = typeof body.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (identifier === "" || password === "") return authError("REQUIRED");
  // P1-5: длины до scrypt и поиска (очень длинный ввод = CPU/память).
  if (identifier.length > 254 || password.length > 128) return authError("INVALID_CREDENTIALS");

  try {
    // 2. Поиск аккаунта (email или логин, case-insensitive)
    const key = identifier.toLowerCase();
    const account = identifier.includes("@")
      ? await db.accounts.find((a) => a.emailLower === key)
      : await db.accounts.find((a) => a.loginLower === key);

    // 3. Проверка: нет юзера → холостой хеш + общий 401 (см. шапку, почему так)
    if (!account) {
      await hashPassword(DUMMY_HASH_SEED);
      return authError("INVALID_CREDENTIALS");
    }
    if (!(await verifyPassword(password, account.passHash))) {
      return authError("INVALID_CREDENTIALS");
    }

    // P1-4: второй контур — по аккаунту (одна сеть не блокирует друг друга,
    // но один логин не перебирают с разных IP безнаказанно).
    if (!checkRateLimit(`login-acct:${account.id}`, 30, 60_000)) {
      return rateLimitedResponse((c) => authError(c), 60_000);
    }

    // 4. Порядок: новая сессия + cookie.
    // Пароль сошёлся — provider известен точно: добиваем статистику
    // старым аккаунтам (у новых поля уже с регистрации).
    await ensureAccountOrigin(account, "password", req.headers, clientIpFromHeaders(req.headers));
    const token = await createSessionToken(account.id);
    await setSessionCookie(token);
    void logEvent("auth", "login ok", { id: account.id });

    return authOk({ user: toPublicUser(account) });
  } catch (e) {
    console.error("[auth/login] failed:", e);
    return authError("INTERNAL");
  }
}
