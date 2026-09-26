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
import { isAdminEmail } from "@/server/auth/admin";
import { bonusFunds } from "@/server/profile";
import { logEvent } from "@/server/log";

export const dynamic = "force-dynamic";

const MAX_IDS = 200;

type BulkAction = "bonus" | "pin" | "unpin" | "unpin-all" | "clear-notes" | "delete-promos";

/** Действиям «для всех» список id не нужен */
const GLOBAL_ACTIONS: readonly BulkAction[] = ["unpin-all", "clear-notes", "delete-promos"];

export async function POST(req: NextRequest): Promise<Response> {
  const user = await getSessionUser();
  if (!isAdminEmail(user?.email)) return new Response(null, { status: 404 });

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
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      return Response.json({ ok: false, code: "INVALID_AMOUNT" }, { status: 400 });
    }
  }

  try {
    let applied = 0;
    let skipped = 0;
    for (const id of ids) {
      if (action === "bonus") {
        const res = await bonusFunds(id, amountCents);
        if (res.ok) applied++;
        else skipped++;
      } else {
        const updated = await db.accounts.update(id, { pinned: action === "pin" });
        if (updated) applied++;
        else skipped++;
      }
    }
    if (action === "unpin-all") {
      for (const a of await db.accounts.all()) {
        if (!a.pinned) continue;
        const updated = await db.accounts.update(a.id, { pinned: false });
        if (updated) applied++;
        else skipped++;
      }
    }
    if (action === "clear-notes") {
      for (const a of await db.accounts.all()) {
        if (!a.note) continue;
        const updated = await db.accounts.update(a.id, { note: "" });
        if (updated) applied++;
        else skipped++;
      }
    }
    if (action === "delete-promos") {
      for (const p of await db.promo.all()) {
        if (p.deleted) continue;
        const updated = await db.promo.update(p.id, { deleted: true, active: false });
        if (updated) applied++;
        else skipped++;
      }
    }
    void logEvent("admin", "bulk ok", { action, applied });
    return Response.json({ ok: true, applied, skipped });
  } catch (e) {
    console.error("[admin/bulk] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}
