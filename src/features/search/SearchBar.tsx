/**
 * Поиск по коллекциям — контролируемый инпут с иконкой.
 *
 * Родитель владеет `value` (например, страница /collections фильтрует список),
 * компонент только рисует тёмное поле как в шапке оригинала.
 * Плейсхолдер по умолчанию — из словарей (переводится сам).
 */
"use client";

import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./SearchBar.module.css";

export function SearchBar({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const { t } = useLanguage();
  return (
    <label className={styles.wrap}>
      <span className={styles.icon}>
        <Icon name="search" size={18} />
      </span>
      <input
        type="search"
        className={styles.input}
        placeholder={placeholder ?? t("header.searchPh")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
