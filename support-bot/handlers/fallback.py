"""Fallback: всё непонятое — подсказка (только админам)."""

from __future__ import annotations

from aiogram.types import Message

from access import deny_text, is_admin
from texts import HELP_TEXT


async def on_fallback(message: Message) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    await message.answer("Не понял. " + HELP_TEXT, parse_mode="HTML")
