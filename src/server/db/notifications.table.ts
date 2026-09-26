/**
 * Таблица СИСТЕМНЫХ УВЕДОМЛЕНИЙ → файл `data/notifications.json`.
 *
 * СТРОКА:
 * - `accountId` — кому (уведомления строго личные, чужое не отдаём);
 * - `kind` — тип (пока только `welcome`, тексты — в словарях фронта,
 *   поэтому переводы переключаются языком на лету, а не зашиты в БД);
 * - `createdAt` — ISO-дата (сортировка ленты).
 *
 * Сидится лениво: GET /api/notifications/mine создаёт `welcome`,
 * если у аккаунта ещё нет системных уведомлений, — так приветствие
 * получат и аккаунты, созданные до появления таблицы.
 */
import "server-only";

import { createTable, type Table } from "./engine";

/** Тип системного уведомления (расширяется по мере нужды) */
export type NotificationKind = "welcome" | "banned" | "custom";

/** Степень важности кастомного уведомления (иконка и цвет в ленте) */
export type NotificationSeverity = "info" | "success" | "attention" | "error" | "warning";

export interface NotificationRow {
  id: string;
  accountId: string;
  kind: NotificationKind;
  createdAt: string;
  /**
   * Кастомный текст (только kind === "custom", пишет админ из управления).
   * welcome/banned берут тексты из словарей фронта (переводы на лету),
   * а тут — авторский текст админа как есть, на его языке.
   */
  title?: string | null;
  body?: string | null;
  severity?: NotificationSeverity | null;
  /**
   * Автопереводы заголовка+тела (uk/kk/en, см. server/translate.ts).
   * Кладём при отправке; чтение выбирает версию по языку получателя.
   * Пусто/нет нужного — показываем оригинал.
   */
  i18n?: Partial<Record<"uk" | "kk" | "en", { title: string; body: string }>> | null;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const notificationsTable: Table<NotificationRow> =
  createTable<NotificationRow>("notifications.json");
