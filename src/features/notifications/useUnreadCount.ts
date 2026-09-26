/**
 * Счётчик непрочитанных уведомлений для бейджа на колоколе.
 *
 * Прочитанность — метка времени в localStorage (`os-notif-seen:<userId>`):
 * всё, что новее метки (ответы поддержки + системные), считается новым.
 * Открытие шторки = метка обновляется, бейдж гаснет. По-бэкендному флага
 * `read` нет — для демо достаточно, синхронизации между устройствами нет.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { getPrefs } from "./notif-prefs";

function seenKey(userId: string): string {
  return `os-notif-seen:${userId}`;
}

/** Событие окна: вотчер поймал новое критичное — бейджу пересчитаться сразу */
export const NOTIF_ARRIVED_EVENT = "opensea:notif-arrived";

export function notifyArrived(): void {
  try {
    window.dispatchEvent(new Event(NOTIF_ARRIVED_EVENT));
  } catch {
    /* некому слушать — бейдж обновится при следующем монтировании */
  }
}

async function fetchDates(): Promise<{ date: string; kind: "support" | "system" }[]> {
  const dates: { date: string; kind: "support" | "system" }[] = [];
  try {
    const [support, system] = await Promise.all([
      fetch("/api/support/mine").then((r) => r.json()).catch(() => null),
      fetch("/api/notifications/mine").then((r) => r.json()).catch(() => null),
    ]);
    if (support?.ok && Array.isArray(support.tickets)) {
      for (const t of support.tickets as { replies?: { createdAt: string }[] }[]) {
        for (const reply of t.replies ?? []) {
          if (typeof reply.createdAt === "string") dates.push({ date: reply.createdAt, kind: "support" });
        }
      }
    }
    if (system?.ok && Array.isArray(system.notifications)) {
      for (const n of system.notifications as { createdAt: string }[]) {
        if (typeof n.createdAt === "string") dates.push({ date: n.createdAt, kind: "system" });
      }
    }
  } catch {
    // Тихо: нет данных — нет бейджа
  }
  return dates;
}

export function useUnreadCount(userId: string | undefined): {
  count: number;
  refresh: () => void;
  markSeen: () => void;
} {
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    if (!userId) {
      setCount(0);
      return;
    }
    const seen = localStorage.getItem(seenKey(userId)) ?? "";
    // Выключенные в настройках типы в бейдж не попадают
    const prefs = getPrefs();
    void fetchDates().then((dates) => {
      // ISO-даты сравниваются лексикографически — корректно для одного формата
      setCount(dates.filter((d) => d.date > seen && prefs[d.kind]).length);
    });
  }, [userId]);

  const markSeen = useCallback(() => {
    if (!userId) return;
    localStorage.setItem(seenKey(userId), new Date().toISOString());
    setCount(0);
  }, [userId]);

  useEffect(() => {
    refresh();
    // Вотчер поймал новое — пересчитать бейдж сразу, а не после перезагрузки
    window.addEventListener(NOTIF_ARRIVED_EVENT, refresh);
    return () => window.removeEventListener(NOTIF_ARRIVED_EVENT, refresh);
  }, [refresh]);

  return { count, refresh, markSeen };
}
