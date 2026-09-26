/**
 * Валидаторы полей авторизации (чистые функции — легко покрыть тестами).
 *
 * Правила — с макета:
 * - Логин: 3–30 символов, латиница/цифры/точка/дефис/подчёркивание.
 * - Email: обычная проверка формата; пустой email допустим там,
 *   где поле необязательно (регистрация — вход будет по логину).
 */

/** Логин по правилам макета */
export const LOGIN_RE = /^[A-Za-z0-9._-]{3,30}$/;

/** Простая проверка email (без фанатизма RFC — для формы достаточно) */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidLogin(value: string): boolean {
  return LOGIN_RE.test(value.trim());
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

/** Необязательный email: пусто — ок, заполнено — должен быть валидным */
export function isValidOptionalEmail(value: string): boolean {
  return value.trim() === "" || isValidEmail(value);
}

/** Идентификатор входа: email (если есть @) либо логин */
export function isValidIdentifier(value: string): boolean {
  const v = value.trim();
  if (v === "") return false;
  return v.includes("@") ? isValidEmail(v) : isValidLogin(v);
}
