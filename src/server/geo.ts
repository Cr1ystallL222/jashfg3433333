/**
 * Страна посетителя по IP — для статистики админки («с какой страны типы»).
 *
 * ИЕРАРХИЯ ИСТОЧНИКОВ (дешёвое → дорогое):
 * 1. Заголовки прокси (Cloudflare `cf-ipcountry`, Vercel `x-vercel-ip-country`):
 *    бесплатно, мгновенно, без сети. За своим nginx — пробросить заголовок.
 * 2. Best-effort GeoIP через ip-api.com (free tier, без ключа): только для
 *    публичных IP, с коротким таймаутом. Не ответил — null, а не ошибка.
 * 3. Иначе null → в статистике bucket «Неизвестно» (локалка, VPN без заголовков).
 *
 * ЧЕСТНЫЕ ОГРАНИЧЕНИЯ (показаны в админке подписью):
 * - VPN/прокси искажают картину — это страна ВЫХОДА, не паспорта.
 * - IP не храним вообще, только двухбуквенный код страны.
 */
import "server-only";

import { db, type AuthProvider } from "./db";
import type { AccountRow } from "./db/accounts.table";

/** Таймаут внешнего GeoIP: статистика не должна тормозить регистрацию/вход */
const GEO_TIMEOUT_MS = 2500;

/** Код из заголовков прокси. "XX"/"T1" у Cloudflare = «неизвестно». */
export function countryFromHeaders(h: Headers): string | null {
  const raw = h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country") ?? h.get("x-country-code");
  if (!raw) return null;
  const v = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(v) || v === "XX" || v === "T1") return null;
  return v;
}

/** Приватные/локальные адреса — по ним страну не ищем (и сеть не дёргаем) */
function isPublicIp(ip: string): boolean {
  if (!ip || ip === "local") return false;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.|0\.)/.test(ip)) return false;
  if (ip === "::1" || ip === "::" || ip.toLowerCase().startsWith("fc") || ip.toLowerCase().startsWith("fd")) {
    return false;
  }
  return true;
}

/**
 * Внешний GeoIP без новых зависимостей. Best-effort: любой чих —
 * null, вызывающий решает сам (обычно «оставить как было»).
 */
export async function lookupCountryByIp(ip: string): Promise<string | null> {
  if (!isPublicIp(ip)) return null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), GEO_TIMEOUT_MS);
    // Free tier ip-api — только http, только нужные поля
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { status?: unknown; countryCode?: unknown };
    const code = typeof data.countryCode === "string" ? data.countryCode.toUpperCase() : "";
    return data.status === "success" && /^[A-Z]{2}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

/** Страна запроса: бесплатные заголовки → осторожный lookup → null */
export async function resolveRequestCountry(h: Headers, ip: string): Promise<string | null> {
  return countryFromHeaders(h) ?? (await lookupCountryByIp(ip));
}

/**
 * Добивка старых аккаунтов (у новых поля уже есть с регистрации).
 * provider при входе известен ТОЧНО (пароль проверили / Google подтвердил),
 * страну добираем только если пусто. Ошибки глотаем: статистика
 * никогда не должна ронять вход.
 */
export async function ensureAccountOrigin(
  account: Pick<AccountRow, "id" | "provider" | "country">,
  provider: AuthProvider,
  h: Headers,
  ip: string,
): Promise<void> {
  const patch: { provider?: AuthProvider; country?: string } = {};
  if (!account.provider) patch.provider = provider;
  if (!account.country) {
    const country = await resolveRequestCountry(h, ip);
    if (country) patch.country = country;
  }
  if (Object.keys(patch).length === 0) return;
  try {
    await db.accounts.update(account.id, patch);
  } catch {
    /* статистика — не повод ломать вход */
  }
}
