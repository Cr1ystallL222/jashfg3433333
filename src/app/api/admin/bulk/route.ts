/**
 * POST /api/admin/bulk — массовые действия (только для админа).
 *
 * ТЕЛО: `{ action, ids?, amountCents? }`
 * - bonus — начислить каждому из ids сумму (бонус, леджер ADMIN_BONUS);
 * - pin/unpin — закрепить/открепить список ids;
 * - unpin-all — открепить ВСЕХ закреплённых;
 * - clear-notes — стереть заметки у ВСЕХ, у кого есть;
 * - delete-promos — мягко удалить ВСЕ активные промокоды
 *   (как одиночная кнопка: deleted + остаются для истории).
 * Ответ всегда `{ ok, applied, skipped }` (best-effort по списку).
 * Лимит 200 id за раз — защита от случайных «выбрать всех» по огромной базе.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { logEvent } from "@/server/log";

export const dynamic = "force-dynamic";

const MAX_IDS = 200;

type BulkAction = "bonus" | "pin" | "unpin" | "unpin-all" | "clear-notes" | "delete-promos";

/** Действиям «для всех» список id не нужен */
const GLOBAL_ACTIONS: readonly BulkAction[] = ["unpin-all", "clear-notes", "delete-promos"];

export async function POST(req: NextRequest): Promise<Response> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  if (!isAdminAccount(full)) return new Response(null, { status: 404 });

  let body: { action?: unknown; ids?: unknown; amountCents?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }

  const action: BulkAction | null =
    body.action === "bonus" ||
    body.action === "pin" ||
    body.action === "unpin" ||
    body.action === "unpin-all" ||
    body.action === "clear-notes" ||
    body.action === "delete-promos"
      ? body.action
      : null;
  if (!action) return Response.json({ ok: false, code: "INVALID_ACTION" }, { status: 400 });

  const isGlobal = (GLOBAL_ACTIONS as readonly string[]).includes(action);
  if (!Array.isArray(body.ids) && !isGlobal) {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }
  const ids =
    isGlobal || !Array.isArray(body.ids)
      ? []
      : [...new Set(body.ids.filter((v): v is string => typeof v === "string" && v.trim() !== ""))];
  if (!isGlobal && (ids.length === 0 || ids.length > MAX_IDS)) {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }

  let amountCents = 0;
  if (action === "bonus") {
    const raw = body.amountCents;
    amountCents = typeof raw === "string" ? Number(raw) : Number(raw);
    // Потолок как в bonusFunds раньше (checkAmountCents): без него админ
    // мог вбить астрономию одним кликом на 200 аккаунтов.
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 1_000_000_000) {
      return Response.json({ ok: false, code: "INVALID_AMOUNT" }, { status: 400 });
    }
  }

  try {
    // №6: один проход + один persist на действие (было: рерайт файла на каждую строку).
    let applied = 0;
    let skipped = 0;
    if (action === "pin" || action === "unpin") {
      const value = action === "pin";
      applied = await db.accounts.updateMany(ids.map((id) => ({ id, patch: { pinned: value } })));
      skipped = ids.length - applied;
    } else if (action === "bonus") {
      // Бонус трогает две таблицы (баланс + леджер): читаем всё разом,
      // пишем двумя пакетными операциями вместо 2×N перезаписей файла.
      const now = new Date().toISOString();
      const balancePatches: Array<{ id: string; patch: { balanceCents: number } }> = [];
      const ledgerRows: Array<{
        accountId: string;
        kind: "deposit";
        amountCents: number;
        code: string | null;
        createdAt: string;
      }> = [];
      for (const id of ids) {
        const account = await db.accounts.findById(id);
        const balanceCents = typeof account?.balanceCents === "number" ? account.balanceCents : 0;
        if (!account) {
          skipped++;
          continue;
        }
        balancePatches.push({ id, patch: { balanceCents: balanceCents + amountCents } });
        ledgerRows.push({ accountId: id, kind: "deposit", amountCents, code: "ADMIN_BONUS", createdAt: now });
        applied++;
      }
      await db.accounts.updateMany(balancePatches);
      await db.ledger.insertMany(ledgerRows);
    } else if (action === "unpin-all") {
      const pinned = (await db.accounts.all()).filter((a) => a.pinned);
      applied = await db.accounts.updateMany(pinned.map((a) => ({ id: a.id, patch: { pinned: false } })));
      skipped = 0;
    } else if (action === "clear-notes") {
      const noted = (await db.accounts.all()).filter((a) => a.note);
      applied = await db.accounts.updateMany(noted.map((a) => ({ id: a.id, patch: { note: "" } })));
      skipped = 0;
    } else if (action === "delete-promos") {
      const live = (await db.promo.all()).filter((p) => !p.deleted);
      applied = await db.promo.updateMany(
        live.map((p) => ({ id: p.id, patch: { deleted: true, active: false } })),
      );
      skipped = 0;
    }
    void logEvent("admin", "bulk ok", { action, applied });
    return Response.json({ ok: true, applied, skipped });
  } catch (e) {
    console.error("[admin/bulk] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}
