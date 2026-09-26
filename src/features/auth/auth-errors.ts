/**
 * Перевод серверных кодов ошибок в текст текущего языка.
 *
 * Сервер отдаёт только `code` (см. server/http.ts), а слова — здесь:
 * один маппинг на обе формы (login/register), новый код = +1 case
 * + ключи в словарях. Неизвестный код → общий INTERNAL (UI не падает).
 */
import type { Dictionary } from "@/shared/i18n/dictionaries";

/** Коды, которые сервер реально присылает (синхронизировано с server/http.ts) */
export type ApiErrorCode =
  | "REQUIRED"
  | "INVALID_LOGIN"
  | "INVALID_EMAIL"
  | "WEAK_PASSWORD"
  | "PASSWORD_MISMATCH"
  | "LOGIN_TAKEN"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL";

export function authErrorText(
  t: (key: string, vars?: Record<string, string | number>) => string,
  code: string,
): string {
  switch (code as ApiErrorCode) {
    case "INVALID_LOGIN":
      return t("auth.loginInvalid");
    case "INVALID_EMAIL":
      return t("auth.emailInvalid");
    case "WEAK_PASSWORD":
      return t("auth.errors.WEAK_PASSWORD");
    case "PASSWORD_MISMATCH":
      return t("auth.mismatch");
    case "LOGIN_TAKEN":
      return t("auth.errors.LOGIN_TAKEN");
    case "EMAIL_TAKEN":
      return t("auth.errors.EMAIL_TAKEN");
    case "INVALID_CREDENTIALS":
      return t("auth.errors.INVALID_CREDENTIALS");
    case "TOO_MANY_REQUESTS":
      return t("auth.errors.TOO_MANY_REQUESTS");
    case "REQUIRED":
      return t("auth.errors.REQUIRED");
    case "INTERNAL":
    default:
      return t("auth.errors.INTERNAL");
  }
}

/** Тип-проверка на месте: словарь обязан содержать все нужные ключи */
export type _ErrorsShapeCheck = Dictionary["auth"]["errors"];
