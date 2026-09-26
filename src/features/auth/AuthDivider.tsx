/**
 * Разделитель «или» между Google-кнопкой и email-формой.
 */
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./AuthDivider.module.css";

export function AuthDivider() {
  const { t } = useLanguage();
  return (
    <div className={styles.row} aria-hidden="true">
      <span />
      <em>{t("auth.or")}</em>
      <span />
    </div>
  );
}
