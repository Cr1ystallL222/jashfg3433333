/**
 * Таблица ЛЕДЖЕРА → файл `data/ledger.json`.
 *
 * ЕДИНАЯ ЛЕНТА ДЕНЕГ: сюда пишется КАЖДОЕ движение средств аккаунта —
 * промокоды, пополнения, выводы, позже сделки. Профиль читает отсюда
 * сразу два блока (см. server/profile.ts):
 * - "Money movement" (операции): виды promo/deposit/withdraw;
 * - "Ledger" (транзакции): вид trade (пока пусто — сделки в конце разработки).
 *
 * СТРОКА (append-only: строки только добавляем, никогда не правим —
 * это финансовый журнал, история не переписывается):
 * - `accountId` — чьё движение; `kind` — вид (см. LedgerKind);
 * - `amountCents` — сумма в ЦЕНТАХ, знаковое: + пополнение, − вывод;
 * - `code` — опционально (напр. код промокода WELCOME10);
 * - `createdAt` — ISO-дата (сортировка desc = последние сверху).
 *
 * ПОЧЕМУ ЦЕНТЫ, А НЕ ДОЛЛАРЫ: float 0.1+0.2≠0.3 — копейки "уплывут".
 * Целые центы точны всегда; в доллары переводим только на показе
 * (shared/lib/format.ts → formatUsd).
 */
import "server-only";

import { createTable, type Table } from "./engine";

/** Виды движений. Новые виды (trade, fee, reward) — дописать сюда. */
export type LedgerKind = "promo" | "deposit" | "withdraw" | "trade";

export interface LedgerRow {
  id: string;
  accountId: string;
  kind: LedgerKind;
  /** Сумма в центах: + начисление, − списание */
  amountCents: number;
  /** Уточнение (код промокода и т.п.), null если не нужно */
  code: string | null;
  createdAt: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const ledgerTable: Table<LedgerRow> = createTable<LedgerRow>("ledger.json");
