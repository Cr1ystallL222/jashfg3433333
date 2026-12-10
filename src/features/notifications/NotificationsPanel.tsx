/**
 * Шторка уведомлений — открывается колоколом в шапке (мобайл, залогинен).
 *
 * Drawer как мобильное меню: на всю ширину, выезд справа, закрытие —
 * крест, фон, Escape и свайп вправо (размонтирование после анимации выхода).
 *
 * Табы All/Price/Activity (ценовых алертов нет — Price пустой).
 * Уведомления = ответы поддержки из тикетов юзера (GET /api/support/mine):
 * каждое — ссылка на /support. Нет данных — пустое состояние как в оригинале.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import { getPrefs } from "./notif-prefs";
import { localizeCustomText } from "./notif-text";
import styles from "./NotificationsPanel.module.css";

type Tab = "all" | "price" | "activity";

/** Дистанция свайпа вправо, после которой шторка закрывается */
const SWIPE_CLOSE_PX = 90;
/** Длительность анимации выхода — совпадает с transition в CSS */
const EXIT_MS = 500;

interface PanelNotification {
  id: string;
  kind: "reply" | "welcome" | "banned" | "custom";
  title: string;
  text: string;
  createdAt: string;
  href: string;
  severity?: "info" | "success" | "attention" | "error" | "warning";
}

/** Степень кастомного → иконка */
const SEVERITY_ICON: Record<NonNullable<PanelNotification["severity"]>, IconName> = {
  info: "info",
  success: "check",
  attention: "alert",
  error: "close",
  warning: "warn",
};

/** Класс плашки по степени (отдельно: styles резолвится при рендере) */
function severityClass(sev: keyof typeof SEVERITY_ICON, styles: Record<string, string>): string {
  return (
    (sev === "info" && styles.itemIconInfo) ||
    (sev === "success" && styles.itemIconSuccess) ||
    (sev === "attention" && styles.itemIconAttention) ||
    (sev === "error" && styles.itemIconError) ||
    styles.itemIconWarning
  );
}

export function NotificationsPanel({ onClose }: { onClose: () => void }) {
  const { t, lang } = useLanguage();
  const [tab, setTab] = useState<Tab>("all");
  const [items, setItems] = useState<PanelNotification[] | null>(null);

  // `entered` — конец анимации входа, `leaving` — идёт анимация выхода
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  // Флаг выхода в ref — нужен внутри нативных touch-хендлеров без переподписок
  const leavingRef = useRef(false);
  const exitTimer = useRef<number | null>(null);

  /** Плавно уехать вправо и только потом размонтироваться */
  const startClose = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    setEntered(false);
    exitTimer.current = window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  const startCloseRef = useRef(startClose);
  startCloseRef.current = startClose;

  // Анимация входа: два rAF, чтобы браузер успел применить начальный transform
  useEffect(() => {
    const raf1 = requestAnimationFrame(() =>
      requestAnimationFrame(() => setEntered(true)),
    );
    return () => cancelAnimationFrame(raf1);
  }, []);

  // Блокировка скролла фона + закрытие по Escape + чистка таймера.
  // Лочим ТОЛЬКО body: лок documentElement пересоздаёт скролл-контейнер
  // вьюпорта — мобильный Chrome при этом дёргает URL-бар/пересчитывает
  // залипшую шапку, и она мигает (видно только когда проскроллено).
  // Цепочка скролла заперта через overscroll-behavior в CSS.
  useEffect(() => {
    const prevBody = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") startCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevBody;
      document.removeEventListener("keydown", onKey);
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    };
  }, []);

  // Свайп вправо для закрытия (зеркало шторки бургера: та закрывается влево)
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;
    let isHorizontal = false;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
      isHorizontal = false;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking || leavingRef.current) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      // Ждём выраженный жест, чтобы не мешать тапам и скроллу
      if (!isHorizontal) {
        if (Math.abs(dx) < 12) return;
        isHorizontal = true;
        // Вертикальный жест — это скролл списка, шторку не трогаем
        if (Math.abs(dy) > Math.abs(dx)) {
          tracking = false;
          return;
        }
      }
      // Шторка справа: влево её тянуть некуда, реагируем только на движение вправо
      if (dx < 0) return;

      e.preventDefault(); // гасим скролл, пока идёт горизонтальный свайп
      el.style.transition = "none"; // шторка следует за пальцем 1-в-1
      el.style.transform = `translateX(${dx}px)`;
      // Затемнение гаснет пропорционально уходу шторки
      if (backdropRef.current) {
        backdropRef.current.style.opacity = String(Math.max(0, 1 - dx / 320));
      }
    };

    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      // Возвращаем управление CSS-переходам
      el.style.transition = "";
      el.style.transform = "";
      if (backdropRef.current) backdropRef.current.style.opacity = "";
      // Недотянули — шторка пружинит обратно, дотянули — закрываем
      if (dx >= SWIPE_CLOSE_PX) startCloseRef.current();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
    };
  }, []);

  const shown = entered && !leaving;

  // Уведомления: ответы поддержки из тикетов + системные (welcome).
  // Тихо: не загрузилось — пустое состояние.
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/api/support/mine").then((r) => r.json()).catch(() => null),
      fetch("/api/notifications/mine").then((r) => r.json()).catch(() => null),
    ]).then(([support, system]) => {
      if (!alive) return;
      const list: PanelNotification[] = [];
      if (support?.ok && Array.isArray(support.tickets)) {
        for (const ticket of (support.tickets as {
          id: string;
          subject: string;
          replies?: { text: string; createdAt: string }[];
        }[])) {
          for (const reply of ticket.replies ?? []) {
            list.push({
              id: `reply:${ticket.id}:${reply.createdAt}`,
              kind: "reply",
              title: ticket.subject,
              text: reply.text,
              createdAt: reply.createdAt,
              href: "/support",
            });
          }
        }
      }
      if (system?.ok && Array.isArray(system.notifications)) {
        for (const n of (system.notifications as {
          id: string;
          kind: string;
          createdAt: string;
          title?: unknown;
          body?: unknown;
          severity?: unknown;
          i18n?: unknown;
        }[])) {
          if (n.kind === "welcome") {
            list.push({
              id: `welcome:${n.id}`,
              kind: "welcome",
              title: t("notifications.welcomeTitle"),
              text: t("notifications.welcomeText"),
              createdAt: n.createdAt,
              href: "/help",
            });
          } else if (n.kind === "banned") {
            list.push({
              id: `banned:${n.id}`,
              kind: "banned",
              title: t("notifications.bannedTitle"),
              text: t("notifications.bannedText"),
              createdAt: n.createdAt,
              href: "/support",
            });
          } else if (n.kind === "custom") {
            // Авторский текст админа + версия под язык получателя
            const loc = localizeCustomText(n, lang);
            const sev =
              n.severity === "info" ||
              n.severity === "success" ||
              n.severity === "attention" ||
              n.severity === "error" ||
              n.severity === "warning"
                ? n.severity
                : "info";
            list.push({ id: `custom:${n.id}`, kind: "custom", title: loc.title, text: loc.text, createdAt: n.createdAt, href: "/", severity: sev });
          }
        }
      }
      // Оба источника ответили — фиксируем (иначе ждём, чтобы не мигать пустотой)
      if (support && system) {
        // Выключенные в Settings → Notifications типы не показываем
        // (бан и кастомные — системные, идут вместе с welcome)
        const prefs = getPrefs();
        const kept = list.filter((n) =>
          n.kind === "welcome" || n.kind === "banned" || n.kind === "custom" ? prefs.system : prefs.support,
        );
        kept.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
        setItems(kept);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = useMemo(() => {
    if (!items) return null;
    // Price-алертов нет на бэке; Activity/All — ответы поддержки
    if (tab === "price") return [];
    return items;
  }, [items, tab]);

  const locale = lang === "UA" ? "uk-UA" : lang === "KZ" ? "kk-KZ" : lang === "EN" ? "en-GB" : "ru-RU";
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.toLocaleDateString(locale)} ${d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
  };

  const tabs: { id: Tab; label: string; icon?: "tokens" | "activity" }[] = [
    { id: "all", label: t("notifications.all") },
    { id: "price", label: t("notifications.price"), icon: "tokens" },
    { id: "activity", label: t("notifications.activity"), icon: "activity" },
  ];

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={t("notifications.title")}>
      {/* Затемнение страницы БЕЗ блюра. Клик — закрыть. */}
      <div
        ref={backdropRef}
        className={cn(styles.backdrop, shown && styles.backdropShow)}
        onClick={startClose}
      />
      {/* Сама шторка: выезжает справа, свайп вправо — закрыть */}
      <div ref={panelRef} className={cn(styles.panel, shown && styles.panelOpen)}>
        <div className={styles.head}>
          <button
            type="button"
            className={styles.close}
            onClick={startClose}
            aria-label={t("notifications.closeAria")}
          >
            <Icon name="close" size={18} />
          </button>
          <h2 className={styles.title}>{t("notifications.title")}</h2>
          <span />
        </div>

        <div className={styles.tabs} role="tablist">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`${styles.tab} ${tab === item.id ? styles.active : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.icon ? <Icon name={item.icon} size={15} /> : null}
              {item.label}
            </button>
          ))}
        </div>

        <div className={styles.content}>
          {visible === null || visible.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <Icon name="bell" size={26} />
                <span className={styles.emptyBadge}>
                  <Icon name="close" size={10} />
                </span>
              </span>
              <p className={styles.emptyTitle}>{t("notifications.empty")}</p>
              <p className={styles.emptyHint}>{t("notifications.emptyHint")}</p>
            </div>
          ) : (
            <div className={styles.list}>
              {visible.map((n) => {
                const sev = n.kind === "custom" && n.severity ? n.severity : null;
                return (
                  <Link key={n.id} href={n.href} className={styles.item} onClick={startClose}>
                    <span
                      className={cn(
                        styles.itemIcon,
                        n.kind === "welcome" && styles.itemIconWelcome,
                        n.kind === "banned" && styles.itemIconDanger,
                        sev && severityClass(sev, styles),
                      )}
                    >
                      <Icon
                        name={
                          n.kind === "welcome"
                            ? "compass"
                            : n.kind === "banned"
                              ? "shield"
                              : sev
                                ? SEVERITY_ICON[sev]
                                : "chat"
                        }
                        size={18}
                      />
                    </span>
                    <span className={styles.itemMeta}>
                      <p className={styles.itemTitle}>{n.title}</p>
                      <p className={styles.itemText}>{n.text}</p>
                      <p className={styles.itemDate}>{fmtDate(n.createdAt)}</p>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
