/**
 * POST /api/support/answer — ответ менеджера на обращение.
 *
 * КТО ЗОВЁТ: только Telegram-бот (админ отвечает реплаем на сообщение
 * тикета → бот POSTит сюда). Юзеры сюда не ходят.
 *
 * АВТОРИЗАЦИЯ: `Authorization: Bearer <SUPPORT_API_SECRET>` (корневой .env,
 * тот же секрет лежит у бота в support-bot/.env как SITE_API_SECRET).
 * Без секрета в env — роут закрыт для всех (503 через INTERNAL).
 *
 * ТЕЛО: `{ ticketId, text }` (text 1–2000 символов, пробелы режем).
 * УСПЕХ: 200 `{ ok, ticketId }`. Ответ дописывается в `replies`,
 * статус тикета → `answered` (история ответов сохраняется целиком).
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { supportError, supportOk } from "@/server/http";

const MAX_TEXT = 2000;

function hasAccess(req: NextRequest): boolean {
  const secret = (process.env.SUPPORT_API_SECRET ?? "").trim();
  if (!secret) return false; // секрет не задан — закрыто для всех
  const header = req.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

export async function POST(req: NextRequest): Promise<Response> {
  if (!hasAccess(req)) return supportError("FORBIDDEN");

  let ticketId = "";
  let text = "";
  try {
    const body = (await req.json()) as { ticketId?: unknown; text?: unknown };
    if (typeof body.ticketId === "string") ticketId = body.ticketId.trim();
    if (typeof body.text === "string") text = body.text.trim();
  } catch {
    return supportError("SHORT_MESSAGE", "text");
  }

  if (!ticketId) return supportError("NOT_FOUND");
  if (text.length < 1) return supportError("SHORT_MESSAGE", "text");

  try {
    const ticket = await db.support.findById(ticketId);
    if (!ticket) return supportError("NOT_FOUND");

    const replies = [...(ticket.replies ?? []), {
      text: text.slice(0, MAX_TEXT),
      createdAt: new Date().toISOString(),
    }];
    await db.support.update(ticket.id, { replies, status: "answered" });
    return supportOk({ ticketId: ticket.id });
  } catch (e) {
    console.error("[support/answer] failed:", e);
    return supportError("INTERNAL");
  }
}

