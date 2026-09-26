/**
 * Перевод серверных кодов profile-API в текст текущего языка.
 * Тот же подход, что в features/auth/auth-errors.ts: сервер шлёт
 * только `code`, слова — здесь. Неизвестный код → общий INTERNAL.
 */
export type ProfileApiErrorCode =
  | "UNAUTHORIZED"
  | "PROMO_INVALID"
  | "PROMO_USED"
  | "INVALID_AMOUNT"
  | "INSUFFICIENT_FUNDS"
  | "INVALID_LOGIN"
  | "LOGIN_TAKEN"
  | "INVALID_URL"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL";

export function profileErrorText(
  t: (key: string, vars?: Record<string, string | number>) => string,
  code: string,
): string {
  switch (code as ProfileApiErrorCode) {
    case "PROMO_INVALID":
      return t("profile.errors.PROMO_INVALID");
    case "PROMO_USED":
      return t("profile.errors.PROMO_USED");
    case "INVALID_AMOUNT":
      return t("profile.errors.INVALID_AMOUNT");
    case "INSUFFICIENT_FUNDS":
      return t("profile.errors.INSUFFICIENT_FUNDS");
    case "INVALID_LOGIN":
      return t("profile.errors.INVALID_LOGIN");
    case "LOGIN_TAKEN":
      return t("profile.errors.LOGIN_TAKEN");
    case "INVALID_URL":
      return t("profile.errors.INVALID_URL");
    case "UNAUTHORIZED":
      return t("profile.errors.UNAUTHORIZED");
    case "TOO_MANY_REQUESTS":
      // Отдельного ключа нет — смысл тот же, что у auth-лимита; берём общий текст
      return t("auth.errors.TOO_MANY_REQUESTS");
    case "INTERNAL":
    default:
      return t("profile.errors.INTERNAL");
  }
}
