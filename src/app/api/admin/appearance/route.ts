/**
 * /api/admin/appearance — дефолты внешнего вида (только для админа).
 * GET — прочитать (для формы «Кастомизация»), PUT — сохранить целиком.
 * Ошибки — кодами (тексты подбирает фронт), как в admin/promo.
 */
import "server-only";

import { NextRequest } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { db } from "@/server/db";
import { getSiteAppearance, invalidateAppearanceMemo, validateAppearanceInput } from "@/server/appearance";
import { logEvent } from "@/server/log";
import { writeAppearanceRow } from "@/server/db/appearance.table";

export const dynamic = "force-dynamic";

async function requireAdmin(): Promise<boolean> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  return isAdminAccount(full);
}

export async function GET(): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  try {
    return Response.json({ ok: true, appearance: await getSiteAppearance() });
  } catch (e) {
    console.error("[admin/appearance GET] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest): Promise<Response> {
  if (!(await requireAdmin())) return new Response(null, { status: 404 });
  let body: unknown;
  try {
    body = (await req.json()) as unknown;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }
  const checked = validateAppearanceInput(body);
  if (!checked.ok) return Response.json({ ok: false, code: checked.code }, { status: 400 });
  try {
    const row = await writeAppearanceRow(checked.value);
    const { id: _id, updatedAt: _updatedAt, ...appearance } = row;
    invalidateAppearanceMemo();
    void logEvent("admin", "appearance saved");
    return Response.json({ ok: true, appearance });
  } catch (e) {
    console.error("[admin/appearance PUT] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}
