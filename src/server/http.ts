/**
 * Общий формат ответов auth-API — единый контракт с фронтом.
 *
 * УСПЕХ:  `{ "ok": true, ...данные }`
 * ОШИБКА: `{ "ok": false, "code": "LOGIN_TAKEN", "field": "login" }`
 * - `code` — машинный код (фронт маппит его в словарь своего языка,
 *   см. features/auth/auth-errors.ts). Тексты на сервере НЕ хардкодим,
 *   иначе их не перевести.
 * - `field` — какое поле формы подсветить (нет поля = общий баннер).
 *
 * HTTP-статусы — правильные (400/401/409/429), но фронт смотрит
 * только на `ok`/`code`: так проще и не зависит от fetch-обёрток.
 */
import "server-only";

import { NextResponse } from "next/server";

/** Все коды ошибок auth (фронт обязан знать каждый — см. auth-errors.ts) */
export type AuthErrorCode =
  | "REQUIRED" // пустое тело / нет нужных полей
  | "INVALID_LOGIN" // логин не по маске
  | "INVALID_EMAIL" // email не по маске
  | "WEAK_PASSWORD" // пароль короче 6
  | "PASSWORD_MISMATCH" // confirm != password
  | "LOGIN_TAKEN" // логин занят (409)
  | "EMAIL_TAKEN" // email занят (409)
  | "INVALID_CREDENTIALS" // мимо (401, специально общее — не палим, что именно)
  | "TOO_MANY_REQUESTS" // лимит (429)
  | "INTERNAL"; // что-то упало (500, детали только в логах сервера)

const STATUS: Record<AuthErrorCode, number> = {
  REQUIRED: 400,
  INVALID_LOGIN: 400,
  INVALID_EMAIL: 400,
  WEAK_PASSWORD: 400,
  PASSWORD_MISMATCH: 400,
  LOGIN_TAKEN: 409,
  EMAIL_TAKEN: 409,
  INVALID_CREDENTIALS: 401,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
};

/**
 * P0-1: приватные ответы никогда не отдаём в общий кеш.
 * CDN/прокси по `next.config.ts` уже режет их, но дублируем заголовок
 * и на origin-ответе: `fetch(...,{cache:'no-store'})` на клиенте
 * общий CDN-кеш НЕ отменяет.
 */
const NO_STORE_HEADERS = { "Cache-Control": "private, no-store, must-revalidate" } as const;
/** Публичная витрина (только общие для всех успешные GET). */
export const PUBLIC_SHOWCASE_HEADERS = {
  "Cache-Control": "public, s-maxage=180, stale-while-revalidate=600",
} as const;

/** Приватный JSON (профиль/сессия/админ/поддержка) — всегда no-store. */
export function privateJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { ...NO_STORE_HEADERS } });
}

/** Публичный JSON витрины — только для общих данных. */
export function publicJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { ...PUBLIC_SHOWCASE_HEADERS } });
}

export function authError(code: AuthErrorCode, field?: string): NextResponse {
  return NextResponse.json({ ok: false, code, field }, { status: STATUS[code], headers: { ...NO_STORE_HEADERS } });
}

export function authOk<T extends Record<string, unknown>>(data: T): NextResponse {
  return NextResponse.json({ ok: true, ...data }, { status: 200, headers: { ...NO_STORE_HEADERS } });
}

/**
 * Коды ошибок ПРОФИЛЯ (деньги/промо). Контракт тот же: фронт маппит
 * code в словарь (см. features/profile/profile-errors.ts), тексты
 * на сервере не хардкодим.
 */
export type ProfileErrorCode =
  | "UNAUTHORIZED" // нет сессии (401)
  | "PROMO_INVALID" // нет такого/выключен (404)
  | "PROMO_USED" // уже применяли (409)
  | "INVALID_AMOUNT" // сумма не прошла проверку (400)
  | "INSUFFICIENT_FUNDS" // не хватает баланса (400)
  | "INVALID_LOGIN" // логин не по маске (PATCH /api/profile, 400)
  | "LOGIN_TAKEN" // логин занят другим (PATCH /api/profile, 409)
  | "INVALID_URL" // ссылка не http(s) (PATCH /api/profile, 400)
  | "TOO_MANY_REQUESTS" // лимит (429)
  | "INTERNAL"; // что-то упало (500)

const PROFILE_STATUS: Record<ProfileErrorCode, number> = {
  UNAUTHORIZED: 401,
  PROMO_INVALID: 404,
  PROMO_USED: 409,
  INVALID_AMOUNT: 400,
  INSUFFICIENT_FUNDS: 400,
  INVALID_LOGIN: 400,
  LOGIN_TAKEN: 409,
  INVALID_URL: 400,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
};

export function profileError(code: ProfileErrorCode, field?: string): NextResponse {
  return NextResponse.json(
    { ok: false, code, field },
    { status: PROFILE_STATUS[code], headers: { ...NO_STORE_HEADERS } },
  );
}

export function profileOk<T extends Record<string, unknown>>(data: T): NextResponse {
  return NextResponse.json({ ok: true, ...data }, { status: 200, headers: { ...NO_STORE_HEADERS } });
}

/**
 * Коды ошибок ПОДДЕРЖКИ (форма на /support). Контракт тот же:
 * фронт маппит code в словарь, тексты на сервере не хардкодим.
 */
export type SupportErrorCode =
  | "UNAUTHORIZED" // гость без сессии (401)
  | "FORBIDDEN" // чужой секрет (answer-роут бота, 403)
  | "NOT_FOUND" // нет такого тикета (answer-роут бота, 404)
  | "SHORT_SUBJECT" // тема короче 4 символов (400)
  | "SHORT_MESSAGE" // сообщение короче 10 символов (400)
  | "TOO_MANY_REQUESTS" // лимит (429)
  | "INTERNAL"; // что-то упало (500)

const SUPPORT_STATUS: Record<SupportErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SHORT_SUBJECT: 400,
  SHORT_MESSAGE: 400,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
};

export function supportError(code: SupportErrorCode, field?: string): NextResponse {
  return NextResponse.json(
    { ok: false, code, field },
    { status: SUPPORT_STATUS[code], headers: { ...NO_STORE_HEADERS } },
  );
}

export function supportOk<T extends Record<string, unknown>>(data: T): NextResponse {
  return NextResponse.json({ ok: true, ...data }, { status: 200, headers: { ...NO_STORE_HEADERS } });
}
