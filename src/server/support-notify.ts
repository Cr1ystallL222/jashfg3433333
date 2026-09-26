/**
 * Уведомления о тикетах поддержки в Telegram (через Bot API напрямую).
 *
 * Юзер пишет на /support → тикет в data/support.json → сообщение уходит:
 * - в группу (TELEGRAM_ADMIN_CHAT_ID) — ВСЕГДА;
 * - в личку админам — только тем, у кого включён тумблер «Уведомления»
 *   в админ-панели бота (telegram-bot/admins.json, поле muted).
 *
 * НАСТРОЙКА (корневой .env, см. .env.example):
 *   TELEGRAM_BOT_TOKEN    — токен бота от @BotFather
 *   TELEGRAM_ADMIN_CHAT_ID — ID группы (бот подскажет свой ID по /id)
 * Без них — молча ничего не делаем (сайт работает как раньше).
 *
 * Боту из telegram-bot/ для отправки работать НЕ нужно: шлём HTTP
 * напрямую в api.telegram.org. Сам бот нужен для команд и тумблеров.
 *
 * ТОЛЬКО СЕРВЕР: fetch к внешнему API + секреты из env.
 */
import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { SupportRow } from "./db/support.table";

/** Экранирование под parse_mode=HTML (юзерский ввод нельзя вставлять сырым) */
function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** `2026-09-14T...` → `14.09.2026 17:40` */
function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Один sendMessage best-effort: ошибка = warn, исключение не бросаем. */
async function sendTg(token: string, chatId: string, text: string): Promise<void> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
      // Не висим, если телега недоступна: тикет важнее уведомления
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn(`[support-notify] telegram ${res.status} (chat ${chatId}): ${await res.text()}`);
    }
  } catch (e) {
    console.warn(`[support-notify] telegram send failed (chat ${chatId}):`, e);
  }
}

/**
 * Лички админов с включёнными уведомлениями (бот пишет тумблеры
 * в telegram-bot/admins.json: {"admins": [...], "muted": [...]}).
 * Возвращает Telegram ID строкой. Файла нет/битый — пусто (только группа).
 */
async function loadNotifRecipients(exceptChatId: string): Promise<string[]> {
  try {
    const raw = await readFile(join(process.cwd(), "telegram-bot", "admins.json"), "utf-8");
    const data = (JSON.parse(raw) ?? {}) as { admins?: unknown; muted?: unknown };
    const admins = Array.isArray(data.admins) ? data.admins.map(String) : [];
    const muted = new Set(Array.isArray(data.muted) ? data.muted.map(String) : []);
    return admins.filter(
      (id) => /^-?\d+$/.test(id) && !muted.has(id) && id !== exceptChatId,
    );
  } catch {
    return [];
  }
}

/**
 * Отправить уведомление о тикете: группа всегда + лички включённых.
 * Никогда не бросает: тикет уже сохранён, телега — best-effort.
 * Вызывать БЕЗ await: `void notifySupportTicket(ticket)`.
 */
export async function notifySupportTicket(ticket: SupportRow): Promise<void> {
  const token = (process.env.TELEGRAM_BOT_TOKEN ?? "").trim();
  const chatId = (process.env.TELEGRAM_ADMIN_CHAT_ID ?? "").trim();
  if (!token || !chatId) return; // не настроено — пропускаем

  const text =
    `<b>Новое обращение в поддержку</b>\n` +
    `Логин: <code>${esc(ticket.login)}</code>\n` +
    `Тема: ${esc(ticket.subject)}\n` +
    `${esc(ticket.message.slice(0, 1000))}\n` +
    `${esc(fmtTime(ticket.createdAt))}\n` +
    `Тикет: <code>${esc(ticket.id)}</code>`;

  // Группа — всегда; лички — параллельно, каждая best-effort.
  await sendTg(token, chatId, text);
  const recipients = await loadNotifRecipients(chatId);
  if (recipients.length > 0) {
    await Promise.allSettled(recipients.map((id) => sendTg(token, id, text)));
  }
}
