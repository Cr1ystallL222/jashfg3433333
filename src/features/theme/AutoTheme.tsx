/**
 * Автотема по времени суток (включается админом в «Кастомизации»).
 *
 * - Час берётся из `new Date().getHours()` — т.е. автоматически в часовом
 *   поясе гостя, ничего спрашивать не надо. День [dayStart, dayEnd) — светлая,
 *   остальное — тёмная (границы задаёт админ, переход через полночь держим).
 * - Работает ТОЛЬКО пока юзер ни разу не переключал тему сам: проверяем
 *   флаг-куку `opensea-theme-manual`. Флаг есть — молча выходим.
 * - Применяется через `setAutoTheme` (без куки и флага): следов не оставляет,
 *   каждый визит и каждая минута пересчитываются. Перепроверка раз в минуту —
 *   чтобы тема сама переключилась, если гость сидит через границу дня/ночи.
 * - Без вспышки на первом кадре помогает инлайн-скрипт в layout (тот же
 *   расчёт, дублируется намеренно — скрипт работает до React). Здесь —
 *   синхронизация стейта + живой пересчёт.
 */
"use client";

import { useEffect } from "react";
import { THEME_MANUAL_COOKIE, THEME_SYSTEM_COOKIE, isLightHour } from "@/shared/theme/theme";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { readCookie } from "@/shared/lib/cookies";

export function AutoTheme({
  enabled,
  dayStart,
  dayEnd,
}: {
  enabled: boolean;
  dayStart: number;
  dayEnd: number;
}) {
  const { theme, setAutoTheme } = useTheme();

  useEffect(() => {
    if (!enabled) return;
    const apply = () => {
      // Сам переключал или сидит на системной — святое, не трогаем
      if (readCookie(THEME_MANUAL_COOKIE) === "1") return;
      if (readCookie(THEME_SYSTEM_COOKIE) === "1") return;
      const want = isLightHour(new Date().getHours(), dayStart, dayEnd) ? "light" : "dark";
      if (want !== theme) setAutoTheme(want);
    };
    apply();
    const id = setInterval(apply, 60_000);
    return () => clearInterval(id);
  }, [enabled, dayStart, dayEnd, theme, setAutoTheme]);

  return null;
}
