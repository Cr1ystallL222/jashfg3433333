/**
 * /api/admin/promo — CRUD промокодов (только для админа).
 * GET — список (включая удалённые), POST — создать, DELETE — мягкое удаление.
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { ensurePromoSeeded } from "@/server/db/promo.table";

export const dynamic = "force-dynamic";

async function requireAdmin(): Promise<boolean> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  return isAdminAccount(full);
}

export async function GET(): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  try {
    await ensurePromoSeeded();
    const promos = await db.promo.all();
    promos.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return Response.json({ ok: true, promos });
  } catch (e) {
    console.error("[admin/promo] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  let body: { code?: unknown; amount?: unknown; amountCents?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }
  const rawCode = typeof body.code === "string" ? body.code.trim() : "";
  const code = rawCode.toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
    return Response.json({ ok: false, code: "INVALID_CODE" }, { status: 400 });
  }
  const amountRaw = body.amountCents ?? body.amount;
  const amountCents = typeof amountRaw === "string" ? Number(amountRaw) : Number(amountRaw);
  if (!Number.isFinite(amountCents) || amountCents < 100 || amountCents > 1_000_000) {
    return Response.json({ ok: false, code: "INVALID_AMOUNT" }, { status: 400 });
  }
  try {
    await ensurePromoSeeded();
    if (await db.promo.find((p) => p.codeLower === code.toLowerCase())) {
      return Response.json({ ok: false, code: "CODE_TAKEN" }, { status: 409 });
    }
    const promo = await db.promo.insert({
      code,
      codeLower: code.toLowerCase(),
      amountCents: Math.floor(amountCents),
      active: true,
      deleted: false,
      usedByAccountIds: [],
      createdAt: new Date().toISOString(),
    });
    return Response.json({ ok: true, promo });
  } catch (e) {
    console.error("[admin/promo POST] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  let body: { id?: unknown; code?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim().toLowerCase() : "";
  try {
    const target = id
      ? await db.promo.findById(id)
      : code
        ? await db.promo.find((p) => p.codeLower === code)
        : null;
    if (!target) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    if (target.deleted) return Response.json({ ok: false, code: "ALREADY_DELETED" }, { status: 400 });
    await db.promo.update(target.id, { deleted: true, active: false });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[admin/promo DELETE] failed:", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
