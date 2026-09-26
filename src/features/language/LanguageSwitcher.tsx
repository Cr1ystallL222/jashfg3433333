/**
 * Переключатель языка — кнопка с выпадающим меню (как у взрослых сервисов).
 *
 * - Триггер: глобус + флаг и код текущего языка + шеврон.
 * - Меню: флаг + родное название + код + галочка у активного.
 * - Закрытие: выбор, клик мимо, Escape. Позиция — вниз по умолчанию,
 *   `dropUp` (футер) — вверх, чтобы не упираться в край экрана.
 * - Новый язык: словарь + LANGS + ветка в `FlagIcon` и строка в NAMES ниже.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { LANGS, type Lang } from "@/shared/i18n/dictionaries";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { FlagIcon } from "./FlagIcon";
import { Icon } from "@/shared/ui/Icon";
import { cn } from "@/shared/lib/cn";
import styles from "./LanguageSwitcher.module.css";

/** Родные названия языков (имена собственные — не переводятся) */
export const NAMES: Record<Lang, string> = {
  RU: "Русский",
  UA: "Українська",
  KZ: "Қазақша",
  EN: "English",
};

export function LanguageSwitcher({ dropUp = false }: { dropUp?: boolean }) {
  const { lang, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Закрытие по клику мимо и по Escape (только пока открыто)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  return (
    <div ref={ref} className={cn(styles.wrap, dropUp && styles.up)}>
      <button
        type="button"
        className={cn(styles.trigger, open && styles.triggerOpen)}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("drawer.langTitle")}
        title={t("drawer.langTitle")}
      >
        <Icon name="globe" size={16} />
        <FlagIcon lang={lang} />
        <span className={styles.code}>{lang}</span>
        <span className={styles.chev}>
          <Icon name="chevDown" size={14} />
        </span>
      </button>

      {open ? (
        <div className={styles.menu} role="menu">
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              role="menuitemradio"
              aria-checked={lang === l}
              className={styles.opt}
              onClick={() => {
                setLang(l);
                setOpen(false);
              }}
            >
              <FlagIcon lang={l} />
              <span className={styles.optName}>{NAMES[l]}</span>
              <span className={styles.optCode}>{l}</span>
              {lang === l ? (
                <span className={styles.optCheck}>
                  <Icon name="check" size={16} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
