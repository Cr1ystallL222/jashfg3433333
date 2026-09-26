/**
 * Таблица ТОКЕНОВ → файл `data/tokens.json`.
 *
 * СТАТУС: ЗАГОТОВКА НА КОНЕЦ РАЗРАБОТКИ (сейчас не используется).
 * Сюда лягут продуктовые токены — предложения/листинги/инвойсы
 * (НЕ сессии: сессии живут отдельно в sessions.table.ts).
 *
 * Оставлена специально, чтобы зафиксировать правило проекта:
 * КАЖДАЯ СУЩНОСТЬ БД — ОТДЕЛЬНЫЙ ФАЙЛ:
 *   accounts.json  — аккаунты            (accounts.table.ts) ✅
 *   sessions.json  — сессии входа        (sessions.table.ts) ✅
 *   tokens.json    — продуктовые токены  (этот файл)         🔜 конец разработки
 *   + следующие: offers.json, listings.json, ... — так же, по одному файлу.
 *
 * Когда дойдёте сюда: опишите интерфейс TokenRow ниже и пользуйтесь
 * теми же методами движка (find/insert/update/remove) — engine.ts
 * менять не нужно.
 */
import "server-only";

import { createTable, type Table } from "./engine";

/** TODO(конец разработки): описать поля продуктового токена */
export interface TokenRow {
  id: string;
  /** Заглушка, чтобы тип не был пустым — заменить реальными полями */
  kind: "offer" | "listing" | "invoice";
  createdAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const tokensTable: Table<TokenRow> = createTable<TokenRow>("tokens.json");
