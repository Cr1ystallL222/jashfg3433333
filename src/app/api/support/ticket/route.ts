/**
 * POST /api/support/ticket — новое обращение в поддержку.
 *
 * ТЕЛО: `{ subject, message }` (строки, пробелы режем).
 * - Только залогиненные (менеджер отвечает прямо на сайте в аккаунт).
 * - Лимиты длин: тема 4–120, сообщение 10–2000 символов.
 * - Лимит частоты: 10 обращений/минуту с IP (анти-спам).
 *
 * УСПЕХ: 200 `{ ok, ticketId }` — номер показываем юзеру на /support.
 * Чтение очереди — будущая админка менеджера (таблица уже готова).
 */
import "server-only";

import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { supportError, supportOk } from "@/server/http";
import { notifySupportTicket } from "@/server/support-notify";

const MIN_SUBJECT = 4;
const MAX_SUBJECT = 120;
const MIN_MESSAGE = 10;
const MAX_MESSAGE = 2000;

export async function POST(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(`support:${clientIp(req.headers.get("x-forwarded-for"))}`, 10, 60_000)) {
    return supportError("TOO_MANY_REQUESTS");
  }

  const user = await getSessionUser();
  if (!user) return supportError("UNAUTHORIZED");

  let subject = "";
  let message = "";
  try {
    const body = (await req.json()) as { subject?: unknown; message?: unknown };
    if (typeof body.subject === "string") subject = body.subject.trim();
    if (typeof body.message === "string") message = body.message.trim();
  } catch {
    return supportError("SHORT_MESSAGE", "message");
  }

  if (subject.length < MIN_SUBJECT) return supportError("SHORT_SUBJECT", "subject");
  if (message.length < MIN_MESSAGE) return supportError("SHORT_MESSAGE", "message");

  try {
    const ticket = await db.support.insert({
      accountId: user.id,
      login: user.login, // снапшот (см. support.table.ts)
      subject: subject.slice(0, MAX_SUBJECT),
      message: message.slice(0, MAX_MESSAGE),
      status: "open",
      createdAt: new Date().toISOString(),
    });
    // Уведомление админу в Telegram — best-effort, ответ не ждём
    // (без токена в env — молча пропускается, см. support-notify.ts).
    void notifySupportTicket(ticket);
    return supportOk({ ticketId: ticket.id });
  } catch (e) {
    console.error("[support/ticket] failed:", e);
    return supportError("INTERNAL");
  }
}
