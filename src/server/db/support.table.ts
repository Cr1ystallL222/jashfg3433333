/**
 * Таблица ОБРАЩЕНИЙ В ПОДДЕРЖКУ → файл `data/support.json`.
 *
 * СТРОКА:
 * - `accountId` + `login` — кто написал (снапшот логина на момент
 *   обращения: если юзер сменит логин, история не поплывёт);
 * - `subject` / `message` — тема и текст (лимиты длин — в API-роуте);
 * - `status` — open (новое) → answered (менеджер ответил) → closed.
 *   Ответы менеджера лежат тут же (поле replies) — пишет их
 *   POST /api/support/answer (бот пересылает реплаи админа из Telegram).
 * - `createdAt` — ISO-дата (очередь менеджера сортируется по ней).
 *
 * Пишет только POST /api/support/ticket (форма на /support).
 * Чтение списком — будущая админка менеджера (пока не нужна).
 */
import "server-only";

import { createTable, type Table } from "./engine";

/** Статус обращения (воркфлоу менеджера, расширяется по мере нужды) */
export type TicketStatus = "open" | "answered" | "closed";

export interface SupportRow {
  id: string;
  accountId: string;
  /** Логин на момент обращения (снапшот, см. шапку) */
  login: string;
  subject: string;
  message: string;
  status: TicketStatus;
  createdAt: string;
  /** Ответы менеджера (новые сверху не сортируем — append, старые тикеты без поля) */
  replies?: SupportReply[];
}

/** Один ответ менеджера (прилетает из Telegram-бота реплаем на тикет) */
export interface SupportReply {
  text: string;
  createdAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const supportTable: Table<SupportRow> = createTable<SupportRow>("support.json");
