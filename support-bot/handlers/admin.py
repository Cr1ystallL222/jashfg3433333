"""Админ-панель: /admin и тумблер личек о тикетах."""

from __future__ import annotations

import logging

from aiogram.types import CallbackQuery, Message

from access import deny_text, is_admin
from admins import is_notif_enabled, set_notif_enabled
from keyboards import build_admin_keyboard
from texts import format_admin_panel

from .screens import is_media_message, show_start_screen

log = logging.getLogger("support-bot")


def _panel_keyboard(uid: int):
    return build_admin_keyboard(is_notif_enabled(uid))


async def _edit(message: Message, keyboard) -> None:
    from aiogram.exceptions import TelegramBadRequest

    try:
        if is_media_message(message):
            await message.edit_caption(
                caption=format_admin_panel(), parse_mode="HTML", reply_markup=keyboard
            )
        else:
            await message.edit_text(
                text=format_admin_panel(), parse_mode="HTML", reply_markup=keyboard
            )
    except TelegramBadRequest as e:
        if "message is not modified" not in str(e).lower():
            raise


async def cmd_admin(message: Message) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    await message.answer(
        format_admin_panel(),
        parse_mode="HTML",
        reply_markup=_panel_keyboard(uid),
    )


async def on_admin(callback: CallbackQuery) -> None:
    """Кнопка «Админ-панель» — экран панели (то же сообщение)."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    await callback.answer()
    if isinstance(callback.message, Message):
        await _edit(callback.message, _panel_keyboard(uid))


async def on_admin_notif(callback: CallbackQuery) -> None:
    """Тумблер «Уведомления: Вкл/Выкл» — личка о новых тикетах."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    enabled = not is_notif_enabled(uid)
    set_notif_enabled(uid, enabled)
    log.info("Админ %s %s лички о тикетах", uid, "включил" if enabled else "выключил")
    await callback.answer("Уведомления включены" if enabled else "Уведомления выключены")
    if isinstance(callback.message, Message):
        await _edit(callback.message, _panel_keyboard(uid))


async def on_admin_back(callback: CallbackQuery) -> None:
    """Кнопка «Назад» из панели — вернуть вид /start."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    await callback.answer()
    if isinstance(callback.message, Message):
        await show_start_screen(callback.message, callback.from_user)


__all__ = [
    "cmd_admin",
    "on_admin",
    "on_admin_back",
    "on_admin_notif",
]
