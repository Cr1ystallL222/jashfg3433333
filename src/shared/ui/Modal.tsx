/**
 * Модалка-основа (оверлей + центрированная панель 400px).
 *
 * Использование:
 * ```tsx
 * <Modal onClose={close}>
 *   <h2>Заголовок</h2>
 *   ...
 * </Modal>
 * ```
 * - Клик по фону и Escape закрывают.
 * - Скролл body блокируется, пока открыта.
 */
"use client";

import { useEffect, type ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Modal.module.css";

export function Modal({
  children,
  onClose,
  label = "Закрыть",
}: {
  children: ReactNode;
  onClose: () => void;
  label?: string;
}) {
  // Закрытие по Escape + блокировка скролла фона
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true">
      <div className={styles.backdrop} onClick={onClose} />
      <div className={styles.panel}>
        <div className={styles.header}>
          <button
            className={styles.close}
            onClick={onClose}
            aria-label={label}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  );
}
