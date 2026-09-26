/**
 * Таблица ПРОМОКОДОВ → файл `data/promo.json`.
 *
 * СТРОКА:
 * - `code` — как показывать ("WELCOME10"), `codeLower` — для поиска
 *   (коды case-insensitive: "welcome10" тоже сработает);
 * - `amountCents` — сколько начислить на баланс;
 * - `active` — выключенный код отклоняется (для будущих акций);
 * - `usedByAccountIds` — кто уже применил (повторно нельзя).
 *
 * СИДЫ: отсутствуют (системные коды удалены, см. ensurePromoSeeded).
 * Коды создаёт только админ через /admin → Промокоды.
 */
import "server-only";

import { createTable, type Table } from "./engine";

export interface PromoRow {
  id: string;
  code: string;
  codeLower: string;
  /** Начисление в центах */
  amountCents: number;
  active: boolean;
  /** Мягкое удаление — карточка остаётся в списке как «удалён» */
  deleted?: boolean;
  /** id аккаунтов, уже применивших код */
  usedByAccountIds: string[];
  createdAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const promoTable: Table<PromoRow> = createTable<PromoRow>("promo.json");

/**
 * Стартовые коды ОТКЛЮЧЕНЫ (были WELCOME10/START50 для разработки).
 * Системные промокоды удалены по решению админа — дальше только ручные
 * коды через админку. Функция оставлена no-op, чтобы не трогать вызывающий
 * код (profile.ts, admin/promo): вызовы безвредны, таблица сама не растёт.
 *
 * ЗАМЕЧАНИЕ О ДУБЛЯХ: раньше параллельные запросы могли дважды увидеть
 * пустую таблицу и вставить START50 дважды (гонка в ensureSeeded) —
 * с выключенным сидом это невозможно.
 */
export async function ensurePromoSeeded(): Promise<void> {
  return;
}
