/**
 * Сторож уведомлений: пока юзер сидит на сайте — опрашиваем
 * /api/notifications/mine и ловим новые КРИТИЧНЫЕ (бан + кастомные от админа).
 *
 * - Проверка сразу при монтировании + по интервалу + МГНОВЕННО при возврате
 *   на вкладку (visibility/focus): переключился на таб жертвы — попап уже тут,
 *   ждать тиканья интервала не надо.
 * - Увиденные id помним в localStorage (перезагрузка не показывает заново).
 * - Новое критичное → звук (best-effort, в основном для ПК) + попап
 *   SystemNotice. Обычные ответы поддержки так не пушим — только лента+бейдж.
 * - Критичность важнее настроек: показываем даже если системные выключены
 *   (бан пропустить нельзя).
 * - Невидимый, монтируется в layout внутри AuthSessionProvider.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "@/features/auth/useSession";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { playNotifySound } from "@/shared/lib/notify-sound";
import { SystemNotice } from "./SystemNotice";
import { notifyArrived } from "./useUnreadCount";
import { localizeCustomText } from "./notif-text";

/**
 * P2-7: интервал 30с (было 15с) + мгновенно по фокусу.
 * Опрос лёгкий (последние 50), дубли с панелью терпимы до переезда на WS.
 */
const POLL_MS = 30_000;
/** Сколько id помним (хватит за глаза, старые отваливаются) */
const SEEN_CAP = 50;
const SEEN_KEY = "opensea-seen-critical";

interface CriticalNotice {
  id: string;
  kind: "banned" | "custom";
  severity: "info" | "success" | "attention" | "error" | "warning" | null;
  /** Сырые поля строки (текст считаем при РЕНДЕРЕ — язык всегда свежий) */
  title: unknown;
  body: unknown;
  i18n: unknown;
}

/** Степень кастомного → иконка попапа (бан — колокол как раньше) */
const SEVERITY_ICON = {
  info: "info",
  success: "check",
  attention: "alert",
  error: "close",
  warning: "warn",
} as const;

function loadSeen(): Set<string> {
  try {
    if (typeof window === "undefined") return new Set();
    const raw = window.localStorage.getItem(SEEN_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function saveSeen(seen: Set<string>): void {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-SEEN_CAP)));
  } catch {
    /* приватный режим — покажем снова, не страшно */
  }
}

export function NotificationWatcher() {
  const { user, markBanned } = useSession();
  const { t, lang } = useLanguage();
  const [notice, setNotice] = useState<CriticalNotice | null>(null);
  const seenRef = useRef<Set<string> | null>(null);
  if (seenRef.current === null) seenRef.current = loadSeen();

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const check = async () => {
      try {
        const res = await fetch("/api/notifications/mine", { cache: "no-store" });
        const data = (await res.json()) as {
          ok: boolean;
          sound?: unknown;
          notifications?: { id: string; kind: string; createdAt: string }[];
        };
        if (!alive || !data.ok || !Array.isArray(data.notifications)) return;
        const seen = seenRef.current ?? new Set<string>();
        for (const n of data.notifications as {
          id: string;
          kind: string;
          createdAt: string;
          title?: unknown;
          body?: unknown;
          severity?: unknown;
        }[]) {
          const critical = n.kind === "banned" || n.kind === "custom";
          if (!critical || seen.has(n.id)) continue;
          // Шторка/модалка открыта (бургер, панель, диалог — все лочат body) —
          // не лезем поверх, id НЕ помечаем: покажем следующим опросом/фокусом.
          if (typeof document !== "undefined" && document.body.style.overflow === "hidden") return;
          seen.add(n.id);
          saveSeen(seen);
          // Кладём СЫРЬЁ: текст посчитаем при рендере под текущий язык
          // (замыкание check может нести старый lang — так было с RU на EN).
          setNotice({
            id: n.id,
            kind: n.kind as "banned" | "custom",
            severity:
              n.severity === "info" ||
              n.severity === "success" ||
              n.severity === "attention" ||
              n.severity === "error" ||
              n.severity === "warning"
                ? n.severity
                : null,
            title: n.title,
            body: n.body,
            i18n: (n as { i18n?: unknown }).i18n,
          });
          // Звук — только если админ не выключил рубильник (sound !== false)
          if (data.sound !== false) playNotifySound();
          notifyArrived(); // колокол в шапке пересчитается сразу
          // Полосу бана включаем ТОЛЬКО для бана: обычное уведомление
          // блокировкой не является (раньше включали всем — баг)
          if (n.kind === "banned") markBanned();
          break; // одно за раз, остальные — следующим опросом
        }
      } catch {
        /* сеть легла — попробуем через интервал */
      }
    };
    void check();
    const timer = window.setInterval(check, POLL_MS);
    // Вернулся на вкладку — проверить сразу, не ждать интервал
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
    // lang в зависимостях намеренно: смена языка должна пересобрать check
    // с новым языком (иначе перевод подхватит старый — был баг с RU-текстом на EN)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, lang]);

  const dismiss = useCallback(() => setNotice(null), []);

  // Тост-шторка — только мобайл (<1024px, там где нет сайдбара).
  // На ПК работают звук + красная полоса под шапкой, тост не нужен.
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (!notice || !isMobile) return null;
  // Текст считаем ЗДЕСЬ, при рендере: язык всегда текущий, даже если
  // уведомление прилетело до переключения языка.
  const isBanned = notice.kind === "banned";
  const loc = isBanned
    ? null
    : localizeCustomText({ title: notice.title, body: notice.body, i18n: notice.i18n }, lang);
  return (
    <SystemNotice
      title={isBanned ? t("notifications.bannedTitle") : (loc?.title ?? "")}
      text={isBanned ? t("notifications.bannedText") : (loc?.text ?? "")}
      icon={notice.kind === "custom" && notice.severity ? SEVERITY_ICON[notice.severity] : "bell"}
      tone={notice.kind === "custom" && notice.severity ? notice.severity : "bell"}
      onClose={dismiss}
    />
  );
}
