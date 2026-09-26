/**
 * Всплывающее уведомление сверху (тост-шторка, не модалка на пол-экрана).
 *
 * - Фиксировано под шапкой по центру, плавно выезжает и уезжает обратно
 *   (transition + два rAF на вход, отложенный unmount на выход —
 *   тот же приём, что в NotificationsPanel).
 * - Колокол + едва заметное «НОВОЕ УВЕДОМЛЕНИЕ» + заголовок + текст + крестик.
 * - Само гаснет через `durationMs` (запись остаётся в ленте уведомлений).
 * - Используется вотчером, а не вручную.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import styles from "./SystemNotice.module.css";

/** Цвет плашки под степень (классы — в CSS модуля) */
const TONE_CLASS = {
  bell: "",
  info: styles.toneInfo,
  success: styles.toneSuccess,
  attention: styles.toneAttention,
  error: styles.toneError,
  warning: styles.toneWarning,
} as const;

/** Длительность анимации выезда — совпадает с transition в CSS */
const EXIT_MS = 280;

export function SystemNotice({
  title,
  text,
  icon = "bell",
  tone = "bell",
  onClose,
  durationMs = 8000,
}: {
  title: string;
  text: string;
  /** Иконка попапа (степень кастомного; бан — колокол) */
  icon?: IconName;
  /** Цвет плашки под степень (бан — жёлтый как был) */
  tone?: "bell" | "info" | "success" | "attention" | "error" | "warning";
  onClose: () => void;
  /** Через сколько сам гаснет (0 — только крестиком) */
  durationMs?: number;
}) {
  const { t } = useLanguage();
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Флаг в ref — нужен внутри таймеров без переподписок
  const leavingRef = useRef(false);

  /** Плавно уехать наверх и только потом размонтироваться */
  const close = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  // Въезд: два rAF, чтобы браузер успел применить начальный transform
  useEffect(() => {
    const raf1 = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
    return () => cancelAnimationFrame(raf1);
  }, []);

  // Бургер/модалка открылись (все лочат body) — уезжаем анимированно,
  // а не висим поверх чужой шторки
  useEffect(() => {
    const obs = new MutationObserver(() => {
      if (document.body.style.overflow === "hidden") close();
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ["style"] });
    return () => obs.disconnect();
  }, [close]);

  // Автогашение
  useEffect(() => {
    if (!durationMs) return;
    const timer = window.setTimeout(close, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, close]);

  return (
    <div
      className={cn(styles.toast, entered && !leaving && styles.toastShow, leaving && styles.toastHide)}
      role="alert"
      aria-live="assertive"
    >
      <div className={styles.row}>
        <span className={cn(styles.bell, TONE_CLASS[tone])} aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
        <div className={styles.meta}>
          <p className={styles.eyebrow}>{t("notifications.newTitle")}</p>
          <p className={styles.title}>{title}</p>
        </div>
        <button
          type="button"
          className={styles.toastClose}
          onClick={close}
          aria-label={t("notifications.close")}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
      <p className={styles.text}>{text}</p>
    </div>
  );
}
