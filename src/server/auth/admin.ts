/**
 * Проверка админ-доступа — ЕДИНСТВЕННОЕ место с email владельца.
 *
 * Почему отдельный модуль: чтобы имейл не дублировался строками по проекту.
 * Клиент и сервер импортируют ОТСЮДА, а не хардкодят строку сами.
 */
import "server-only";

export const ADMIN_EMAIL = "vkostuk773@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}
