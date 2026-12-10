/**
 * Бизнес-логика профиля (деньги аккаунта).
 *
 * СЛОЙ: роуты (`app/api/profile/*`) — тонкие: валидация входа, вызов
 * сюда, ответ. ВСЯ работа с таблицами — здесь, чтобы её можно было
 * переиспользовать (напр. будущая админка) и тестировать без HTTP.
 *
 * ЧТО УМЕЕТ:
 * - `getProfileView()` — баланс, код клиента, статы, последние операции
 *   и транзакции для страницы /profile;
 * - `applyPromoCode()` — промокод → +баланс + запись в леджер;
 * - `depositFunds()` / `withdrawFunds()` — пополнение/вывод + леджер.
 *
 * ДЕНЬГИ — В ЦЕНТАХ (целые числа) на всех уровнях вплоть до показа.
 * МИГРАЦИЯ "НА ЛЕТУ": аккаунты, созданные до введения баланса/кода,
 * добирают поля при первом чтении профиля (ensureAccountExtras) —
 * отдельных миграционных скриптов не нужно.
 */
import "server-only";

import { db, toPublicUser, type AccountRow, type LedgerKind, type PublicUser } from "@/server/db";
import { ensurePromoSeeded } from "@/server/db/promo.table";
import { MAX_MONEY_CENTS, getSiteAppearance } from "@/server/appearance";

/** Верхний потолок одной операции (источник — appearance, чтобы админский макс не превысил) */
const MAX_OPERATION_CENTS = MAX_MONEY_CENTS;

/**
 * P0-3: сериализация «прочитал→проверил→записал» по ключу.
 * Очередь engine сериализует ОТДЕЛЬНЫЕ записи, но не весь цикл и не
 * две таблицы (accounts+ledger+promo). Без этого два параллельных
 * списания/промо дают потерю обновления/двойное начисление.
 * Для демо — цепочки промисов по accountId/promo; для реальных денег —
 * SQL-транзакция (см. шапку плана). Однопроцессно, как весь движок.
 */
const keyChains = new Map<string, Promise<void>>();

async function withKeyLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = keyChains.get(key) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((res) => {
    release = res;
  });
  keyChains.set(key, prev.then(() => mine));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (keyChains.get(key) === mine) keyChains.delete(key);
  }
}

/** Деньги — по аккаунту; промо — по аккаунту+коду (два юзера один код — тоже серия). */
function withAccount<T>(accountId: string, fn: () => Promise<T>): Promise<T> {
  return withKeyLock(`acct:${accountId}`, fn);
}

function withPromo<T>(accountId: string, codeLower: string, fn: () => Promise<T>): Promise<T> {
  return withKeyLock(`promo:${codeLower}`, () => withAccount(accountId, fn));
}

/** Операция для UI: вид + сумма + дата (+ код для промо) */
export interface ProfileOperation {
  id: string;
  kind: Exclude<LedgerKind, "trade"> | "trade";
  amountCents: number;
  code: string | null;
  createdAt: string;
}

/** Всё, что нужно странице /profile одним запросом */
export interface ProfileView {
  user: PublicUser;
  /** Баланс в центах */
  balanceCents: number;
  /** Код клиента (6 цифр) */
  clientCode: string;
  stats: {
    collected: number;
    listed: number;
    trades: number;
    watching: number;
  };
  /** Последние 5 движений денег (promo/deposit/withdraw) */
  operations: ProfileOperation[];
  /** Последние 5 сделок (пока всегда пусто — сделки в конце разработки) */
  transactions: ProfileOperation[];
}

/** Случайный 6-значный код клиента ("460122" как в оригинале) */
function randomClientCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Добивка полей старых аккаунтов: баланс 0 + уникальный код клиента.
 * Возвращает гарантированно полные значения. Пишет в БД только если
 * чего-то не хватало (новые аккаунты уже создаются полными — см. register).
 */
async function ensureAccountExtras(
  account: AccountRow,
): Promise<{ balanceCents: number; clientCode: string }> {
  let { balanceCents, clientCode } = account;
  let dirty = false;

  if (typeof balanceCents !== "number") {
    balanceCents = 0;
    dirty = true;
  }

  if (typeof clientCode !== "string" || clientCode === "") {
    // Уникальность кода: проверяем по таблице (пространство 900k — коллизии редки)
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = randomClientCode();
      const taken = await db.accounts.find((a) => a.clientCode === candidate);
      if (!taken) {
        clientCode = candidate;
        break;
      }
    }
    clientCode ??= randomClientCode(); // крайний fallback (практически недостижим)
    dirty = true;
  }

  if (dirty) {
    await db.accounts.update(account.id, { balanceCents, clientCode });
  }
  return { balanceCents: balanceCents as number, clientCode: clientCode as string };
}

/** Свежий баланс из БД (после начислений/списаний) */
async function readBalanceCents(accountId: string): Promise<number> {
  const account = await db.accounts.findById(accountId);
  return typeof account?.balanceCents === "number" ? account.balanceCents : 0;
}

function toOperation(row: {
  id: string;
  kind: LedgerKind;
  amountCents: number;
  code: string | null;
  createdAt: string;
}): ProfileOperation {
  return {
    id: row.id,
    kind: row.kind,
    amountCents: row.amountCents,
    code: row.code,
    createdAt: row.createdAt,
  };
}

/** Полный профиль одним вызовом. null — аккаунта нет (сессия протухла). */
export async function getProfileView(accountId: string): Promise<ProfileView | null> {
  const account = await db.accounts.findById(accountId);
  if (!account) return null;

  const { balanceCents, clientCode } = await ensureAccountExtras(account);

  // Лента читается одним проходом и режется на два списка уже в памяти:
  // операций мало, отдельный запрос на каждый список — лишний I/O.
  const ledger = await db.ledger.all();
  const mine = ledger.filter((r) => r.accountId === accountId);
  const byDateDesc = [...mine].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const operations = byDateDesc
    .filter((r) => r.kind === "promo" || r.kind === "deposit" || r.kind === "withdraw")
    .slice(0, 5)
    .map(toOperation);
  const tradeRows = byDateDesc.filter((r) => r.kind === "trade");
  const transactions = tradeRows.slice(0, 5).map(toOperation);

  return {
    user: toPublicUser(account),
    balanceCents,
    clientCode,
    stats: {
      // TODO(конец разработки): collected/listed/watching — когда появятся
      // entities владения, листингов и избранного. trades уже честный.
      collected: 0,
      listed: 0,
      trades: tradeRows.length,
      watching: 0,
    },
    operations,
    transactions,
  };
}

export type PromoResult =
  | { ok: true; balanceCents: number; amountCents: number; code: string }
  | { ok: false; error: "PROMO_INVALID" | "PROMO_USED" };

/**
 * Применение промокода: проверка → начисление → пометка использования → леджер.
 * Повторное применение тем же аккаунтом отклоняется (usedByAccountIds).
 */
export async function applyPromoCode(accountId: string, rawCode: string): Promise<PromoResult> {
  await ensurePromoSeeded();

  const code = rawCode.trim();
  const codeLower = code.toLowerCase();
  // P0-3: весь цикл под замком по коду+аккаунту (повторный запрос ждёт).
  return withPromo(accountId, codeLower, async () => {
    // Перечитываем ВНУТРИ замка: иначе два параллельных запроса видят одно.
    const promo = await db.promo.find((p) => p.codeLower === codeLower);
    if (!promo || !promo.active || promo.deleted) return { ok: false, error: "PROMO_INVALID" };
    if (promo.usedByAccountIds.includes(accountId)) return { ok: false, error: "PROMO_USED" };

    const account = await db.accounts.findById(accountId);
    if (!account) return { ok: false, error: "PROMO_INVALID" };
    const { balanceCents } = await ensureAccountExtras(account);

    const nextBalance = balanceCents + promo.amountCents;
    await db.accounts.update(accountId, { balanceCents: nextBalance });
    await db.promo.update(promo.id, { usedByAccountIds: [...promo.usedByAccountIds, accountId] });
    await db.ledger.insert({
      accountId,
      kind: "promo",
      amountCents: promo.amountCents,
      code: promo.code,
      createdAt: new Date().toISOString(),
    });

    return { ok: true, balanceCents: nextBalance, amountCents: promo.amountCents, code: promo.code };
  });
}

export type MoneyResult =
  | { ok: true; balanceCents: number }
  | { ok: false; error: "INVALID_AMOUNT" | "INSUFFICIENT_FUNDS" };

/** Общая проверка суммы для deposit/withdraw (центы, >0, в пределах потолка) */
function checkAmountCents(amountCents: number): boolean {
  return Number.isInteger(amountCents) && amountCents > 0 && amountCents <= MAX_OPERATION_CENTS;
}

/** Пополнение (демо: деньги "приходят" сразу, шлюза пока нет) */
export async function depositFunds(accountId: string, amountCents: number): Promise<MoneyResult> {
  if (!checkAmountCents(amountCents)) return { ok: false, error: "INVALID_AMOUNT" };
  // P0-3: читаем баланс и пишем под замком аккаунта.
  return withAccount(accountId, async () => {
    const account = await db.accounts.findById(accountId);
    if (!account) return { ok: false, error: "INVALID_AMOUNT" };
    // Лимиты: сначала глобальные админа, потом личный минимум клиента.
    // 0 = без лимита. Отдельного текста нет — фронт показывает общий INVALID_AMOUNT.
    const site = await getSiteAppearance();
    if (site.maxDepositCents > 0 && amountCents > site.maxDepositCents)
      return { ok: false, error: "INVALID_AMOUNT" };
    const minDep = Math.max(
      site.minDepositCents,
      typeof account.minDepositCents === "number" ? account.minDepositCents : 0,
    );
    if (minDep > 0 && amountCents < minDep) {
      return { ok: false, error: "INVALID_AMOUNT" };
    }

    const { balanceCents } = await ensureAccountExtras(account);
    const nextBalance = balanceCents + amountCents;
    await db.accounts.update(accountId, { balanceCents: nextBalance });
    await db.ledger.insert({
      accountId,
      kind: "deposit",
      amountCents,
      code: null,
      createdAt: new Date().toISOString(),
    });
    return { ok: true, balanceCents: nextBalance };
  });
}

/** Вывод: проверяем достаточность средств до списания */
export async function withdrawFunds(accountId: string, amountCents: number): Promise<MoneyResult> {
  if (!checkAmountCents(amountCents)) return { ok: false, error: "INVALID_AMOUNT" };
  return withAccount(accountId, async () => {
    const account = await db.accounts.findById(accountId);
    if (!account) return { ok: false, error: "INVALID_AMOUNT" };
    // Лимиты как в пополнении: глобальные админа, потом личный минимум клиента
    const site = await getSiteAppearance();
    if (site.maxWithdrawCents > 0 && amountCents > site.maxWithdrawCents)
      return { ok: false, error: "INVALID_AMOUNT" };
    const minWd = Math.max(
      site.minWithdrawCents,
      typeof account.minWithdrawCents === "number" ? account.minWithdrawCents : 0,
    );
    if (minWd > 0 && amountCents < minWd) {
      return { ok: false, error: "INVALID_AMOUNT" };
    }

    const { balanceCents } = await ensureAccountExtras(account);
    if (balanceCents < amountCents) return { ok: false, error: "INSUFFICIENT_FUNDS" };

    const nextBalance = balanceCents - amountCents;
    await db.accounts.update(accountId, { balanceCents: nextBalance });
    await db.ledger.insert({
      accountId,
      kind: "withdraw",
      amountCents: -amountCents, // списания храним отрицательными (см. ledger.table.ts)
      code: null,
      createdAt: new Date().toISOString(),
    });
    return { ok: true, balanceCents: nextBalance };
  });
}

/**
 * Админский бонус (массовые действия): как deposit, но в леджере помечен
 * кодом ADMIN_BONUS — в ленте операций видно, что деньги от админа, а не шлюза.
 * Вид kind оставляем "deposit", чтобы профиль рисовал его без новых веток.
 */
export async function bonusFunds(accountId: string, amountCents: number): Promise<MoneyResult> {
  if (!checkAmountCents(amountCents)) return { ok: false, error: "INVALID_AMOUNT" };
  return withAccount(accountId, async () => {
    const account = await db.accounts.findById(accountId);
    if (!account) return { ok: false, error: "INVALID_AMOUNT" };

    const { balanceCents } = await ensureAccountExtras(account);
    const nextBalance = balanceCents + amountCents;
    await db.accounts.update(accountId, { balanceCents: nextBalance });
    await db.ledger.insert({
      accountId,
      kind: "deposit",
      amountCents,
      code: "ADMIN_BONUS",
      createdAt: new Date().toISOString(),
    });
    return { ok: true, balanceCents: nextBalance };
  });
}
