"""Экраны на месте: перерисовка того же сообщения (edit, не новое).

/start — фото с баннером, поэтому статистика/назад правят подпись
(edit_caption), а для текстового fallback — текст (edit_text).
"""

from __future__ import annotations

from aiogram.exceptions import TelegramBadRequest
from aiogram.types import Message

from keyboards import build_start_keyboard, build_stats_keyboard
from store import load_tickets
from texts import START_CAPTION, format_stats, start_caption_for


def is_media_message(message: Message) -> bool:
    return bool(getattr(message, "photo", None))


async def edit_screen(message: Message, text: str, keyboard) -> None:
    """Перерисовать то же сообщение (фото — подпись, текст — текст)."""
    try:
        if is_media_message(message):
            await message.edit_caption(caption=text, parse_mode="HTML", reply_markup=keyboard)
        else:
            await message.edit_text(text=text, parse_mode="HTML", reply_markup=keyboard)
    except TelegramBadRequest as e:
        if "message is not modified" not in str(e).lower():
            raise


async def show_stats_screen(message: Message, user) -> bool:
    """Перерисовать сообщение экраном статистики. True — изменено, False — уже актуально."""
    text = format_stats(load_tickets())
    keyboard = build_stats_keyboard()
    try:
        if is_media_message(message):
            await message.edit_caption(caption=text, parse_mode="HTML", reply_markup=keyboard)
        else:
            await message.edit_text(text=text, parse_mode="HTML", reply_markup=keyboard)
        return True
    except TelegramBadRequest as e:
        if "message is not modified" in str(e).lower():
            return False
        raise


async def show_start_screen(message: Message, user) -> None:
    """Вернуть сообщение к виду /start (баннер остаётся, меняются подпись+кнопки)."""
    total = len(load_tickets())
    keyboard = build_start_keyboard(total)
    try:
        if is_media_message(message):
            await message.edit_caption(caption=START_CAPTION, parse_mode="HTML", reply_markup=keyboard)
        else:
            await message.edit_text(text=START_CAPTION, parse_mode="HTML", reply_markup=keyboard)
    except TelegramBadRequest as e:
        if "message is not modified" in str(e).lower():
            return
        raise
