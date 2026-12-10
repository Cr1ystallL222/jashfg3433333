"""Инлайн-режим: поиск тикетов из любого чата.

Кнопки «Открытые»/«Закрытые» (switch_inline_query) подставляют запрос
"open"/"closed" — дальше можно дописать логин или тему для фильтра.
Пустой запрос — свежие тикеты. Результат: название — логин, описание — тема.
"""

from __future__ import annotations

import logging

from aiogram.types import (
    InlineQuery,
    InlineQueryResultArticle,
    InputTextMessageContent,
)

from access import is_admin
from store import load_tickets
from texts import fmt_time

log = logging.getLogger("support-bot")

MAX_RESULTS = 50


def filter_tickets(tickets: list[dict], query: str) -> list[dict]:
    """Фильтр инлайн-поиска: префикс open/closed + подстрока по логину/теме/тексту."""
    q = (query or "").strip().lower()
    status = None
    if q.startswith("open"):
        status, q = "open", q[4:].strip()
    elif q.startswith("closed"):
        status, q = "closed", q[6:].strip()
    result = [t for t in tickets if status is None or t.get("status") == status]
    if q:
        result = [
            t
            for t in result
            if q in str(t.get("login", "")).lower()
            or q in str(t.get("subject", "")).lower()
            or q in str(t.get("message", "")).lower()
        ]
    return sorted(result, key=lambda t: t.get("createdAt", ""), reverse=True)


def ticket_article(ticket: dict) -> InlineQueryResultArticle:
    tid = str(ticket.get("id", ""))
    text = (
        f"Логин: <code>{ticket.get('login', '?')}</code>\n"
        f"Тема: {ticket.get('subject', '')}\n"
        f"{str(ticket.get('message', ''))[:1000]}\n"
        f"{fmt_time(str(ticket.get('createdAt', '')))}\n"
        f"Тикет: <code>{tid}</code>"
    )
    return InlineQueryResultArticle(
        id=tid[:64],
        title=str(ticket.get("login", "?"))[:64],
        description=str(ticket.get("subject", ""))[:100],
        input_message_content=InputTextMessageContent(message_text=text, parse_mode="HTML"),
    )


def empty_label(query: str) -> str:
    """Текст плашки при пустом результате (зависит от фильтра)."""
    q = (query or "").strip().lower()
    if q.startswith("closed"):
        return "Закрытых обращений нет"
    if q.startswith("open"):
        return "Открытых обращений нет"
    return "Обращений нет"


async def on_inline_query(inline_query: InlineQuery) -> None:
    uid = inline_query.from_user.id if inline_query.from_user else None
    if not is_admin(uid):
        # Чужой: ничего не отдаём (пусто + долгий кэш — кнопка «как будто не работает»).
        await inline_query.answer([], cache_time=300, is_personal=True)
        return
    query = inline_query.query or ""
    tickets = filter_tickets(load_tickets(), query)[:MAX_RESULTS]
    if not tickets:
        # Пусто — показываем плашку вместо голого списка.
        await inline_query.answer(
            [],
            cache_time=5,
            is_personal=True,
            switch_pm_text=empty_label(query),
            switch_pm_parameter="empty",
        )
        return
    await inline_query.answer(
        [ticket_article(t) for t in tickets],
        cache_time=5,
        is_personal=True,
    )


__all__ = ["empty_label", "filter_tickets", "on_inline_query", "ticket_article"]
