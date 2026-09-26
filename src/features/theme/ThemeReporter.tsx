/**
 * Докладчик темы для статистики админки («сколько сидит на белой/чёрной»).
 *
 * - Сервер тем клиентов не знает (тема живёт в cookie), поэтому клиент сам
 *   докладывает PUT /api/profile/theme: один раз при входе + при каждой смене.
 * - Только залогиненные: гостю писать некуда, он молча пропускается.
 * - Fire-and-forget с защитой от дублей (ref): сеть легла — ничего страшного,
 *   доложит в следующий раз, статистика не критична к секундам.
 * - Монтируется в layout внутри AuthSessionProvider (нужны и юзер, и тема).
 */
"use client";

import { useEffect, useRef } from "react";
import { useSession } from "@/features/auth/useSession";
import { useTheme } from "@/shared/theme/ThemeProvider";

export function ThemeReporter() {
  const { user } = useSession();
  const { theme } = useTheme();
  // Что уже отправлено ("userId:theme") — не шлём одно и то же дважды
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      sent.current = null;
      return;
    }
    const key = `${user.id}:${theme}`;
    if (sent.current === key) return;
    sent.current = key;
    fetch("/api/profile/theme", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    }).catch(() => {
      // Не долетело — сбросим ключ, попробуем при следующей смене/входе
      sent.current = null;
    });
  }, [user, theme]);

  return null;
}
