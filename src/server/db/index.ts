/**
 * Точка входа в БД: собирает все таблицы в один объект `db`.
 *
 * Серверный код импортирует таблицы ОТСЮДА, а не из engine напрямую:
 *   import { db } from "@/server/db";
 *   await db.accounts.find(...)
 *
 * Новую сущность подключают так:
 *  1. создать `myentity.table.ts` (образец — tokens.table.ts);
 *  2. добавить строчку ниже. Всё, таблица готова к использованию.
 */
import "server-only";

import { accountsTable } from "./accounts.table";
import { sessionsTable } from "./sessions.table";
import { ledgerTable } from "./ledger.table";
import { promoTable } from "./promo.table";
import { supportTable } from "./support.table";
import { notificationsTable } from "./notifications.table";
import { tokensTable } from "./tokens.table";
import { appearanceTable } from "./appearance.table";

export const db = {
  /** Аккаунты (data/accounts.json) */
  accounts: accountsTable,
  /** Сессии входа (data/sessions.json) */
  sessions: sessionsTable,
  /** Лента денег — все движения средств (data/ledger.json) */
  ledger: ledgerTable,
  /** Промокоды (data/promo.json) */
  promo: promoTable,
  /** Обращения в поддержку (data/support.json) */
  support: supportTable,
  /** Системные уведомления (data/notifications.json) */
  notifications: notificationsTable,
  /** Продуктовые токены, заготовка (data/tokens.json) */
  tokens: tokensTable,
  /** Дефолты внешнего вида от админа (data/appearance.json) */
  appearance: appearanceTable,
} as const;

// Переэкспорт типов строк — чтобы роуты не лазили по table-файлам
export type { AccountRow, AuthProvider, PublicUser } from "./accounts.table";
// toPublicUser — ЗНАЧЕНИЕ (срезает хеш), экспортируется отдельно от типов
export { toPublicUser } from "./accounts.table";
export type { SessionRow } from "./sessions.table";
export type { LedgerRow, LedgerKind } from "./ledger.table";
export type { PromoRow } from "./promo.table";
export type { SupportRow, SupportReply, TicketStatus } from "./support.table";
export type { NotificationRow, NotificationKind, NotificationSeverity } from "./notifications.table";
export type { TokenRow } from "./tokens.table";
export type { AppearanceRow } from "./appearance.table";
export { APPEARANCE_ID } from "./appearance.table";
