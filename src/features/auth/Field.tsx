/**
 * Поле формы в стиле макета: подпись сверху, инпут, под ним —
 * либо подсказка (hint), либо ошибка валидации (error).
 *
 * Использование:
 * ```tsx
 * <Field label={t("auth.loginLabel")} hint={t("auth.loginHint")} error={loginError}>
 *   <Input value={...} onChange={...} />
 * </Field>
 * ```
 * Стили лежат рядом в `AuthForms.module.css` (общие для всех auth-форм).
 */
import type { ReactNode } from "react";
import styles from "./AuthForms.module.css";

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  const msg = error ?? hint;
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      {children}
      {msg ? (
        <span className={error ? styles.fieldError : styles.fieldHint} role={error ? "alert" : undefined}>
          {msg}
        </span>
      ) : null}
    </label>
  );
}
