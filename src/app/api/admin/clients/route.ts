/**
 * /api/admin/clients — клиенты (только для админа).
 * GET — список (публичные поля + createdAt + clientCode + note + pinned, без хеша).
 * PATCH — заметка/закреп: { id, note?, pinned? }.
 * note — приватна: живёт только здесь, toPublicUser её не отдаёт.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db, toPublicUser } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { logEvent } from "@/server/log";

export const dynamic = "force-dynamic";

/** Лимит заметки (textarea на фронте режет так же, сервер перепроверяет) */
const NOTE_MAX = 500;

async function requireAdmin(): Promise<boolean> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  return isAdminAccount(full);
}

export async function GET(): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  try {
    const rows = await db.accounts.all();
    // Сделки/объём считаем одним проходом по леджеру (вид trade)
    const tradeCount = new Map<string, number>();
    const tradeVolume = new Map<string, number>();
    for (const entry of await db.ledger.all()) {
      if (entry.kind !== "trade") continue;
      tradeCount.set(entry.accountId, (tradeCount.get(entry.accountId) ?? 0) + 1);
      tradeVolume.set(entry.accountId, (tradeVolume.get(entry.accountId) ?? 0) + Math.abs(entry.amountCents));
    }
    const list = rows
      .map((r) => ({
        ...toPublicUser(r),
        createdAt: r.createdAt,
        clientCode: r.clientCode ?? "",
        note: r.note ?? "",
        pinned: r.pinned ?? false,
        banned: r.banned ?? false,
        balanceCents: typeof r.balanceCents === "number" ? r.balanceCents : 0,
        trades: tradeCount.get(r.id) ?? 0,
        volumeCents: tradeVolume.get(r.id) ?? 0,
        minDepositCents: typeof r.minDepositCents === "number" ? r.minDepositCents : 0,
        minWithdrawCents: typeof r.minWithdrawCents === "number" ? r.minWithdrawCents : 0,
      }))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return Response.json({ ok: true, clients: list });
  } catch (e) {
    console.error("[admin/clients] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  let body: { id?: unknown; note?: unknown; pinned?: unknown; banned?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });

  const patch: {
    note?: string;
    pinned?: boolean;
    banned?: boolean;
    minDepositCents?: number;
    minWithdrawCents?: number;
  } = {};
  if (body.note !== undefined) {
    if (typeof body.note !== "string") return Response.json({ ok: false, code: "INVALID_NOTE" }, { status: 400 });
    const note = body.note.trim();
    if (note.length > NOTE_MAX) return Response.json({ ok: false, code: "INVALID_NOTE" }, { status: 400 });
    patch.note = note;
  }
  if (body.pinned !== undefined) {
    if (typeof body.pinned !== "boolean") return Response.json({ ok: false, code: "INVALID_PINNED" }, { status: 400 });
    patch.pinned = body.pinned;
  }
  if (body.banned !== undefined) {
    if (typeof body.banned !== "boolean") return Response.json({ ok: false, code: "INVALID_BANNED" }, { status: 400 });
    patch.banned = body.banned;
  }
  // Лимиты в центах: целое безопасное число ≥ 0 (0 — без лимита).
  // Потолка нет: огромный минимум = фактический запрет операций.
  for (const key of ["minDepositCents", "minWithdrawCents"] as const) {
    const raw = (body as Record<string, unknown>)[key];
    if (raw !== undefined) {
      const n = typeof raw === "string" ? Number(raw) : raw;
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) {
        return Response.json({ ok: false, code: "INVALID_LIMIT" }, { status: 400 });
      }
      patch[key] = n;
    }
  }
  if (Object.keys(patch).length === 0) return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });

  try {
    const target = await db.accounts.findById(id);
    if (!target) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    const updated = await db.accounts.update(id, patch);
    if (!updated) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    // Бан: только уведомление. Сессии резать НЕ надо: флаг banned сам
    // закрывает доступ везде через getSessionUser, а живые сессии нужны,
    // чтобы вотчер жертвы успел показать попап (лента для бана открыта).
    if (patch.banned === true) {
      try {
        await db.notifications.insert({
          accountId: id,
          kind: "banned",
          createdAt: new Date().toISOString(),
        });
      } catch (e) {
        console.error("[admin/clients PATCH notify] failed:", e);
      }
    }
    void logEvent("admin", "client patch ok", { id });
    return Response.json({
      ok: true,
      client: {
        ...toPublicUser(updated),
        createdAt: updated.createdAt,
        clientCode: updated.clientCode ?? "",
        note: updated.note ?? "",
        pinned: updated.pinned ?? false,
        banned: updated.banned ?? false,
        minDepositCents: typeof updated.minDepositCents === "number" ? updated.minDepositCents : 0,
        minWithdrawCents: typeof updated.minWithdrawCents === "number" ? updated.minWithdrawCents : 0,
      },
    });
  } catch (e) {
    console.error("[admin/clients PATCH] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}
