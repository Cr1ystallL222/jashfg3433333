/**
 * Таблица ВНЕШНЕГО ВИДА САЙТА → файл `data/appearance.json`.
 *
 * Одна строка с фиксированным id ("global") — глобальные дефолты,
 * которые админ крутит в разделе «Кастомизация»:
 * - `defaultTheme` — тема новичков (без своей куки темы);
 * - `autoThemeEnabled` + `dayStart`/`dayEnd` — автотема по часам гостя
 *   (7 → 19 по умолчанию: днём светлая, ночью тёмная);
 * - `defaultAccent` — акцент новичков (без своей куки акцента);
 * - `defaultLang` — язык новичков (без своей куки языка).
 *
 * Валидация значений — НЕ здесь, а в `server/appearance.ts`
 * (таблица хранит, appearance чинит/проверяет). Файл может отсутствовать —
 * тогда `readAppearanceRow` вернёт undefined, а appearance подставит дефолты.
 */
import "server-only";

import { createTable, type Table } from "./engine";
import type { Theme } from "@/shared/theme/theme";
import type { Lang } from "@/shared/i18n/dictionaries";
import type { Currency } from "@/shared/config/currencies";
import type { LogMode } from "@/server/appearance";

export interface AppearanceRow {
  id: string;
  defaultTheme: Theme;
  autoThemeEnabled: boolean;
  /** Час начала «дня» (0–23), с этого часа — светлая тема */
  dayStart: number;
  /** Час конца «дня» (0–23), с этого часа — тёмная. != dayStart */
  dayEnd: number;
  /** Hex "#rrggbb" */
  defaultAccent: string;
  defaultLang: Lang;
  /**
   * Liquid Glass шапки (прозрачность + блюр). false — глухая плашка.
   * ГЛОБАЛЬНО для всех (не дефолт новичка): применяется через
   * html[data-glass] в CSS, личные куки значения не имеют.
   */
  glassHeader: boolean;
  /** Режим серверного лога (админка → Настройки) */
  logging: LogMode;
  /** Глобальные лимиты одной операции в центах */
  minDepositCents: number;
  maxDepositCents: number;
  minWithdrawCents: number;
  maxWithdrawCents: number;
  /** Валюта подписей сумм в админке */
  defaultCurrency: Currency;
  /**
   * Сторож несохранённого: спрашивать при уходе/перезагрузке, если формы
   * настроек/кастомизации грязные. Дефолт true (безопаснее).
   */
  unsavedGuard: boolean;
  /** Звук уведомлений для всех (выкл — приходят тихо) */
  notifySound: boolean;
  /** Дублировать события лога в Discord-канал */
  discordLogging: boolean;
  /** Webhook Discord-канала (пусто — некуда слать) */
  discordWebhook: string;
  /** Сайдбар: белый текст вместо серого (глобально) */
  sidebarTextWhite: boolean;
  /** Сайдбар: жирность текста 400/450/500 */
  sidebarFontWeight: 400 | 450 | 500;
  updatedAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const appearanceTable: Table<AppearanceRow> = createTable<AppearanceRow>("appearance.json");

/** Единственная строка с дефолтами (других id в таблице быть не должно) */
export const APPEARANCE_ID = "global";

/** Прочитать строку дефолтов. Нет файла/строки — undefined (не падение). */
export async function readAppearanceRow(): Promise<AppearanceRow | undefined> {
  return appearanceTable.findById(APPEARANCE_ID);
}

/** Upsert строки дефолтов (insert при первом сохранении, дальше update). */
export async function writeAppearanceRow(
  row: Omit<AppearanceRow, "id" | "updatedAt">,
): Promise<AppearanceRow> {
  const updatedAt = new Date().toISOString();
  const prev = await appearanceTable.findById(APPEARANCE_ID);
  if (!prev) {
    return appearanceTable.insert({ ...row, id: APPEARANCE_ID, updatedAt });
  }
  const next = await appearanceTable.update(APPEARANCE_ID, { ...row, updatedAt });
  // Гонка удалила строку между find и update — пересоздаём
  if (!next) return appearanceTable.insert({ ...row, id: APPEARANCE_ID, updatedAt });
  return next;
}
