/**
 * Строка-переключатель темы (как в топбаре оригинала):
 * солнце в круге + подпись + свитч справа.
 *
 * - Свитч — настоящий `role="switch"` с `aria-checked` (доступность).
 * - Состояние — из `useTheme()`, применяется мгновенно + сохраняется в cookie.
 * - Используется в мобильной шторке (полная строка). В десктопном сайдбаре —
 *   компактная иконка-кнопка прямо в Sidebar.tsx (рейка узкая для свитча).
 */
"use client";

import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { cn } from "@/shared/lib/cn";
import styles from "./ThemeToggle.module.css";

export function ThemeToggle() {
  const { t } = useLanguage();
  const { theme, toggle } = useTheme();
  const light = theme === "light";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={light}
      aria-label={t("theme.toggle")}
      className={styles.row}
      onClick={toggle}
    >
      <span className={styles.tile}>
        {/* Солнце/луна — кроссфейд с поворотом (оба в одном слоте) */}
        <span className={styles.iconStack} aria-hidden="true">
          <span className={cn(styles.icon, light && styles.iconShown)}>
            <Icon name="sun" size={20} />
          </span>
          <span className={cn(styles.icon, !light && styles.iconShown)}>
            <Icon name="moon" size={18} />
          </span>
        </span>
      </span>
      <span className={styles.label}>{t("theme.light")}</span>
      <span className={cn(styles.track, light && styles.trackOn)} aria-hidden="true">
        <span className={styles.knob} />
      </span>
    </button>
  );
}
