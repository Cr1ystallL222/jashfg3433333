/**
 * Оценка надёжности пароля (0–4) для формы регистрации.
 *
 * Логика повторяет оригинал (local-router.js):
 * +1 за длину ≥6, +1 за длину ≥10, +1 за mixed-case,
 * +1 за цифру, +1 за спецсимвол, максимум 4.
 *
 * Подписи уровней живут в словарях (`auth.strength[level]`) —
 * lib возвращает только уровень и цвет, тексты не захардкожены.
 */

export type PasswordStrength = {
  /** 0..4 — количество закрашенных сегментов */
  level: 0 | 1 | 2 | 3 | 4;
  /** Цвет сегментов */
  color: string;
};

const COLORS = ["#e24756", "#f47100", "#ffcc00", "#47bb64", "#47bb64"];

export function checkPasswordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  const level = Math.min(score, 4) as PasswordStrength["level"];
  return { level, color: COLORS[level] };
}
