/**
 * Проверка админ-доступа — ЕДИНСТВЕННОЕ место с email владельца.
 *
 * P0-2: email из формы — НЕ доказательство владения. Админ — только:
 *  1. `account.isAdmin === true` (явный флаг, ставится вручную
 *     скриптом по проверенной личности), ИЛИ
 *  2. Google-вход владельца: `provider=google + emailVerified=true`
 *     + email совпал с ADMIN_EMAIL (Google подтвердил владение через
 *     `email_verified`, см. api/auth/google*).
 * Парольный аккаунт с тем же email — НЕ админ (почта не подтверждена).
 */
import "server-only";

import type { AccountRow } from "@/server/db/accounts.table";

export const ADMIN_EMAIL = "vkostuk773@gmail.com";

/** Легаси-проверка строки (только для UX-скрытия пункта меню, НЕ охрана). */
export function isAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

/** Серверная охрана: вызывать везде вместо isAdminEmail. */
export function isAdminAccount(account: AccountRow | null | undefined): boolean {
  if (!account) return false;
  if (account.isAdmin === true) return true;
  // Bootstrap владельца через проверенный Google (без флага в БД):
  // Google уже доказал владение почтой (email_verified=true).
  if (
    account.provider === "google" &&
    account.emailVerified === true &&
    typeof account.emailLower === "string" &&
    account.emailLower === ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  return false;
}

/** Удобно для API-роутов: грузит аккаунт по сессии и проверяет роль. */
export async function requireAdminAccount(
  getUser: () => Promise<{ id: string } | null>,
  loadById: (id: string) => Promise<AccountRow | undefined>,
): Promise<AccountRow | null> {
  const session = await getUser();
  if (!session) return null;
  const account = await loadById(session.id);
  if (!account) return null;
  return isAdminAccount(account) ? account : null;
}
