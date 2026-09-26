/**
 * Поле ввода (тёмное, h=56px, радиус 12px — как в AuthModal оригинала).
 *
 * Поддерживает иконку справа (например, «глаз» для пароля)
 * через `slotRight`.
 */
import type { InputHTMLAttributes, ReactNode } from "react";
import styles from "./Input.module.css";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  slotRight?: ReactNode;
}

export function Input({ slotRight, ...rest }: InputProps) {
  return (
    <div className={styles.wrap}>
      <input className={styles.input} {...rest} />
      {slotRight ? <span className={styles.slot}>{slotRight}</span> : null}
    </div>
  );
}
