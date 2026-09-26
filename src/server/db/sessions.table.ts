/**
 * Таблица СЕССИЙ → файл `data/sessions.json`.
 *
 * ПОЧЕМУ НЕ JWT: opaque-токены (случайные 32 байта) отзываются одним
 * `remove()` — разлогин и "выйти везде" тривиальны, секрета подписи
 * хранить негде и не нужно. JWT заведём, когда появится второй сервис.
 *
 * СТРОКА:
 * - `id` === `token` (токен и есть первичный ключ — ищем напрямую по нему).
 * - `accountId` — владелец сессии.
 * - `createdAt` / `expiresAt` — ISO-даты; протухшие чистятся лениво
 *   (при создании новой сессии) + по крону вручную, если понадобится.
 *
 * Сам токен в cookie `os_session` (httpOnly, см. server/auth/session.ts).
 */
import "server-only";

import { createTable, type Table } from "./engine";

export interface SessionRow {
  /** Сам токен (hex 64 символа) — он же id */
  id: string;
  accountId: string;
  createdAt: string;
  expiresAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const sessionsTable: Table<SessionRow> = createTable<SessionRow>("sessions.json");
