/**
 * POST /api/admin/notify — отправить уведомление клиенту (только для админа).
 *
 * ТЕЛО: `{ id, severity: "info"|"success"|"attention"|"error"|"warning",
 *          title (1–100), body (1–500) }`.
 * Текст хранится как есть (авторский текст админа, переводов нет).
 * Клиент увидит: попап на телефоне + звук + запись в ленте + бейдж
 * (всё это уже умеет NotificationWatcher/панель по kind === "custom").
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import type { NotificationSeverity } from "@/server/db/notifications.table";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";
import { translateNotify } from "@/server/translate";

export const dynamic = "force-dynamic";

const SEVERITIES: readonly NotificationSeverity[] = ["info", "success", "attention", "error", "warning"];
const TITLE_MAX = 100;
const BODY_MAX = 500;

export async function POST(req: NextRequest): Promise<Response> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  if (!isAdminAccount(full)) return new Response(null, { status: 404 });

  let body: { id?: unknown; severity?: unknown; title?: unknown; body?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) return Response.json({ ok: false, code: "REQUIRED" }, { status: 400 });
  if (typeof body.severity !== "string" || !(SEVERITIES as readonly string[]).includes(body.severity)) {
    return Response.json({ ok: false, code: "INVALID_SEVERITY" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (title.length === 0 || title.length > TITLE_MAX || text.length === 0 || text.length > BODY_MAX) {
    return Response.json({ ok: false, code: "INVALID_TEXT" }, { status: 400 });
  }

  try {
    const target = await db.accounts.findById(id);
    if (!target) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    // №4: чек сразу — вставляем оригинал и отвечаем, перевод догоняет фоном.
    // Юзер видит уведомление мгновенно (на своём языке — оригинал RU),
    // переводы появляются при следующем опросе ленты.
    const row = await db.notifications.insert({
      accountId: id,
      kind: "custom",
      title,
      body: text,
      severity: body.severity as NotificationSeverity,
      createdAt: new Date().toISOString(),
    });
    void (async () => {
      try {
        const i18n = await translateNotify(title, text);
        if (Object.keys(i18n).length > 0) {
          await db.notifications.update(row.id, { i18n });
        }
      } catch {
        /* best-effort — оригинал уже у юзера */
      }
    })();
    return Response.json({ ok: true, notification: { id: row.id } });
  } catch (e) {
    console.error("[admin/notify] failed:", e);
    return Response.json({ ok: false, code: "INTERNAL" }, { status: 500 });
  }
}
