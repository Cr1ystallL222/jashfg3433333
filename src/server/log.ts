/**
 * Серверный лог с режимами (админка → Настройки → Логирование).
 *
 * - basic (обычное): только ошибки (существующие console.error не трогаем).
 * - advanced (продвинутое): + ключевые события (входы, регистрации,
 *   деньги, действия админа) одной строкой.
 * - extended (расширенное): + детали событий (id, суммы — паролей и
 *   токенов здесь нет и быть не должно).
 *
 * Отдельный рубильник — дублирование в Discord (админка → Настройки):
 * если включён и вбит webhook, каждое залогированное событие летит
 * и в канал. Best-effort с таймаутом, ответ не ждём.
 *
 * Все вызовы — fire-and-forget (`void logEvent(...)`): лог никогда
 * не тормозит ответ и не роняет запрос. Режим читается из appearance
 * (кеш движка в памяти — дёшево).
 */
import "server-only";

import { getSiteAppearance, type LogMode } from "./appearance";

type Area = "auth" | "admin" | "money";

function formatDetails(details?: Record<string, string | number | boolean>): string {
  if (!details) return "";
  const parts = Object.entries(details).map(([k, v]) => `${k}=${v}`);
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

export async function logEvent(area: Area, message: string, details?: Record<string, string | number | boolean>): Promise<void> {
  try {
    const site = await getSiteAppearance();
    const mode: LogMode = site.logging;
    if (mode === "basic" && !site.discordLogging) return;
    const line = `[${area}] ${message}${mode === "extended" ? formatDetails(details) : ""}`;
    if (mode !== "basic") {
      if (mode === "extended" && details) console.info(line, details);
      else console.info(line);
    }
    // Discord — тем же текстом (без деталей при обычном режиме)
    if (site.discordLogging && site.discordWebhook !== "") {
      const text = mode === "extended" ? `${line}${formatDetails(details)}` : `[${area}] ${message}`;
      void fetch(site.discordWebhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text.slice(0, 1900) }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => {
        /* вебхук сдох — молча, лог консоли живёт */
      });
    }
  } catch {
    /* лог умер — запрос живёт дальше */
  }
}
