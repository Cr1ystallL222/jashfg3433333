/**
 * Сессии входа на opaque-токенах (таблица sessions.json).
 *
 * ПОТОК:
 * 1. register/login → `createSessionToken(accountId)` → токен в httpOnly-cookie.
 * 2. Каждый запрос к `/api/auth/me` → `getSessionUser()` читает cookie,
 *    находит токен, проверяет срок, подтягивает аккаунт.
 * 3. logout → `destroySession()` удаляет строку + чистит cookie.
 *
 * ПОЧЕМУ COOKIE httpOnly, А НЕ localStorage:
 * - localStorage читается любым JS на странице → кража через XSS.
 * - httpOnly-cookie JS не видит в принципе; кража возможна лишь вместе
 *   с сессией через CSRF — поэтому SameSite=Lax (формы с чужих сайтов
 *   cookie не повезут). Для денежных операций позже добавим CSRF-токен.
 *
 * NOTE (Next 15): `cookies()` — асинхронный, всегда `await cookies()`.
 */
import "server-only";

import { cookies, headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { db, toPublicUser, type PublicUser } from "@/server/db";

/** Имя cookie сессии (одно на проект, менять только вместе с фронтом) */
export const SESSION_COOKIE = "os_session";

/** Время жизни сессии: 30 дней (продлевать sliding-ом будем позже, если надо) */
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Новый токен: 32 случайных байта → 64 hex-символа (перебор невозможен) */
function newToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Нужен ли флаг Secure для cookie.
 * Secure-cookie браузеры/клиенты отправляют ТОЛЬКО по https — если влепить
 * его всегда в проде, сломаются локальные тесты по http (localhost, LAN).
 * Поэтому: за прокси смотрим X-Forwarded-Proto, напрямую — хост
 * (localhost/127.0.0.1 всегда без Secure), иначе — по NODE_ENV.
 */
async function wantSecureCookie(): Promise<boolean> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto");
  if (proto) return proto === "https";
  const host = (h.get("host") ?? "").split(":")[0];
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
  return process.env.NODE_ENV === "production";
}

/** Записать cookie сессии в ответ (вызывать в route-хендлерах) */
export async function setSessionCookie(token: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, // JS не читает — защита от XSS-кражи
    sameSite: "lax", // чужие сайты cookie не повезут — базовая anti-CSRF
    secure: await wantSecureCookie(), // https — только secure, локальный http — без
    path: "/", // видна всем роутам
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

/** Убрать cookie сессии (logout / битая сессия) */
export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/**
 * Создать сессию для аккаунта: строка в sessions.json + возврат токена.
 * Заодно лениво чистим протухшие сессии (дешёвый full-scan, сессий мало).
 */
export async function createSessionToken(accountId: string): Promise<string> {
  const now = new Date();
  const token = newToken();

  // Ленивая чистка: удаляем всё протухшее при каждом логине.
  // O(n) по сессиям — при миллионах сессий вынести в крон.
  const all = await db.sessions.all();
  for (const s of all) {
    if (new Date(s.expiresAt).getTime() <= now.getTime()) {
      await db.sessions.remove(s.id);
    }
  }

  await db.sessions.insert({
    id: token,
    accountId,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
  });
  return token;
}

/**
 * Текущий юзер по cookie. null = гость (нет cookie / нет строки /
 * протухла / аккаунт удалён). Никогда не бросает — для `me` это норма.
 *
 * Бан НЕ выкидывает из аккаунта: флаг banned закрывает только НОВЫЕ входы
 * (login/google отвечают BANNED), а текущая сессия живёт дальше —
 * жертва видит попап и ленту, но заново зайти уже не сможет.
 */
export async function getSessionUser(): Promise<PublicUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.sessions.findById(token);
  if (!session) return null;

  // Протухла — подчищаем за собой и считаем гостем
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    await db.sessions.remove(session.id);
    await clearSessionCookie();
    return null;
  }

  const account = await db.accounts.findById(session.accountId);
  if (!account) {
    // Аккаунт удалён, а сессия осталась — чистим обе стороны
    await db.sessions.remove(session.id);
    await clearSessionCookie();
    return null;
  }

  return toPublicUser(account);
}

/** Разлогин: удалить строку сессии + убрать cookie */
export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.sessions.remove(token);
  await clearSessionCookie();
}

/**
 * Разлогин ВЕЗДЕ: снести все сессии аккаунта + убрать cookie.
 * Возвращает число убитых сессий (для ответа API).
 * Кейс — «Log out of all devices» в настройках безопасности.
 */
export async function destroyAllSessions(accountId: string): Promise<number> {
  const all = await db.sessions.all();
  let removed = 0;
  for (const s of all) {
    if (s.accountId === accountId) {
      await db.sessions.remove(s.id);
      removed += 1;
    }
  }
  await clearSessionCookie();
  return removed;
}
