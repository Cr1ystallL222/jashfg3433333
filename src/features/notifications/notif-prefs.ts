/**
 * Настройки уведомлений (раздел Settings → Notifications).
 *
 * Два тумблера в localStorage (`os-notif-prefs`): ответы поддержки
 * и системные. Их уважают и бейдж на колоколе, и шторка уведомлений.
 * По умолчанию всё включено.
 */
"use client";

export interface NotifPrefs {
  support: boolean;
  system: boolean;
}

const KEY = "os-notif-prefs";
const DEFAULTS: NotifPrefs = { support: true, system: true };

export function getPrefs(): NotifPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<NotifPrefs>;
    return {
      support: parsed.support ?? true,
      system: parsed.system ?? true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setPrefs(prefs: NotifPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // приватный режим и т.п. — тихо живём с дефолтами
  }
}
