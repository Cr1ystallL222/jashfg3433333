"""Тексты и форматирование: подписи, помощь, тикеты, статистика.

Чистый модуль: никакого Telegram API и файловой БД, только строки.
Данные подставляет вызывающий код (load_tickets из store.py).
"""

from __future__ import annotations

from datetime import datetime

START_CAPTION = "<b>Бот технической поддержки Open Sea</b>"

HELP_TEXT = (
    "<b>Бот поддержки</b>\n\n"
    "Ответ юзеру: сделайте <b>реплай</b> на сообщение тикета и напишите текст —\n"
    "он появится на сайте в «Моих обращениях».\n\n"
    "/id — показать ваш Telegram ID (вписать в ADMIN_IDS)\n"
    "/last [n] — последние обращения с сайта (по умолчанию 5)\n"
    "/stats — счётчики по статусам\n"
    "/admin — панель администраторов\n"
    "/help — это сообщение"
)




def start_caption_for(user) -> str:
    # Эмодзи убраны: подпись всегда чистым текстом, user игнорируется
    # (параметр оставлен, чтобы не трогать вызывающий код).
    return START_CAPTION


def fmt_time(iso: str) -> str:
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.strftime("%d.%m.%Y %H:%M")
    except (ValueError, TypeError):
        return iso or "—"


def format_tickets(tickets: list[dict], limit: int = 5) -> str:
    tickets = sorted(tickets, key=lambda t: t.get("createdAt", ""), reverse=True)[:limit]
    lines = []
    for t in tickets:
        lines.append(
            f"<code>{str(t.get('id', '—'))[:8]}</code> "
            f"[{t.get('status', '?')}] {fmt_time(str(t.get('createdAt', '')))}\n"
            f"{t.get('login', '?')}\n"
            f"{t.get('subject', '')}\n"
            f"{str(t.get('message', ''))[:200]}"
        )
    return "\n\n".join(lines)


def format_stats(tickets: list[dict]) -> str:
    total = len(tickets)
    open_n = sum(1 for t in tickets if t.get("status") == "open")
    answered_n = sum(1 for t in tickets if t.get("status") == "answered")
    closed_n = sum(1 for t in tickets if t.get("status") == "closed")
    return (
        f"<b>Статистика обращений</b>\n\n"
        f"Всего: <b>{total}</b>\n"
        f"Открыто: <b>{open_n}</b>\n"
        f"Отвечено: <b>{answered_n}</b>\n"
        f"Закрыто: <b>{closed_n}</b>"
    )


def format_admin_panel() -> str:
    return "<b>Панель администрации</b>"


TICKETS_TITLE = "<b>Обращения пользователей в техническую поддержку</b>"


def format_ticket_screen(title: str, tickets: list[dict], limit: int, empty_text: str) -> str:
    """Экран подраздела обращений: заголовок + тикеты или заглушка пустоты."""
    if not tickets:
        return f"{title}\n\n{empty_text}"
    return f"{title}\n\n" + format_tickets(tickets, limit)
