"""Команды /start /help /id."""

from __future__ import annotations

import logging

from aiogram.types import Message

from access import deny_text, is_admin
from banner_cache import send_cached_banner
from config import BANNER_IMG
from keyboards import build_start_keyboard
from store import load_tickets
from texts import HELP_TEXT, START_CAPTION

log = logging.getLogger("support-bot")


async def cmd_start(message: Message) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    total = len(load_tickets())
    keyboard = build_start_keyboard(total)
    # Баннер image.png + подпись + inline-кнопки.
    # send_cached_banner: кеш file_id → мгновенно, miss → заливка с диска.
    try:
        if BANNER_IMG.is_file():
            await send_cached_banner(message, START_CAPTION, keyboard)
            return
        log.warning("Баннер %s не найден — шлю /start текстом.", BANNER_IMG)
    except Exception as e:
        log.warning("Не отправил баннер, шлю текстом: %s", e)
    await message.answer(START_CAPTION, parse_mode="HTML", reply_markup=keyboard)


async def cmd_help(message: Message) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    await message.answer(HELP_TEXT, parse_mode="HTML")


async def cmd_id(message: Message) -> None:
    # Публичная: иначе свой ID для ADMIN_IDS не узнать.
    uid = message.from_user.id if message.from_user else message.chat.id
    await message.answer(f"Ваш Telegram ID: <code>{uid}</code>", parse_mode="HTML")
