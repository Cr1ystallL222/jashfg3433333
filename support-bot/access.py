"""Доступ к боту: системные ADMIN_IDS + добавленные через панель.

Выделено из bot.py: вся проверка прав — здесь, хендлеры только спрашивают
`is_admin(...)`. Никого нет — закрыто для всех (кроме /id, он публичный
и живёт в handlers/start.py — иначе свой ID не узнать).
"""

from __future__ import annotations

import logging

from admins import get_all_admin_ids

log = logging.getLogger("support-bot")


def is_admin(user_id: int | None) -> bool:
    """Доступ у системных (.env) и добавленных (admins.json). Пусто — закрыто."""
    if user_id is None:
        return False
    all_ids = get_all_admin_ids()
    if not all_ids:
        log.warning("Админов нет — доступ закрыт для всех. Заполните ADMIN_IDS в .env!")
        return False
    return user_id in all_ids


def deny_text(user_id: int | None) -> str:
    hint = f" Ваш ID: <code>{user_id}</code> — добавьте его в ADMIN_IDS." if user_id else ""
    return f"Нет доступа. Только для администраторов.{hint}"
