/**
 * Клиентский хелпер админки — тот же email, что на сервере.
 * Используется для скрытия пункта меню (UX), реальная защита — на сервере (notFound + API 404).
 */

export const ADMIN_EMAIL = "vkostuk773@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
