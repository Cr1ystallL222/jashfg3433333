/**
 * Кнопка — главный CTA-элемент (синяя, как «Войти» / «Connect Wallet»).
 *
 * Варианты:
 * - `primary` — заливка var(--accent) (по умолчанию).
 * - `ghost` — прозрачная с бордером (для второстепенных действий).
 * - `dark` — поверхность var(--surface-2) (иконки, крестики).
 */
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/shared/lib/cn";
import styles from "./Button.module.css";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "dark";
  fullWidth?: boolean;
}

export function Button({
  variant = "primary",
  fullWidth = false,
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cn(
        styles.btn,
        styles[variant],
        fullWidth && styles.full,
        className,
      )}
      {...rest}
    />
  );
}
