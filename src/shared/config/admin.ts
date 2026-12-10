/**
 * Клиентский хелпер админки — тот же email, что на сервере.
 * ТОЛЬКО для скрытия пункта меню (UX). Реальная защита — на сервере
 * по роли `isAdmin` из БД (см. server/auth/admin.ts:isAdminAccount).
 * P0-2: совпадение email в форме админом НЕ делает.
 */

export const ADMIN_EMAIL = "vkostuk773@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
