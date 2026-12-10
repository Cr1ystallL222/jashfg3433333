"""Статистика: /stats и кнопки «Статистика / Обновить / Назад»."""

from __future__ import annotations

from aiogram.types import CallbackQuery, Message

from access import deny_text, is_admin
from keyboards import build_stats_keyboard
from store import load_tickets
from texts import format_stats

from .screens import show_start_screen, show_stats_screen


async def cmd_stats(message: Message) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    await message.answer(format_stats(load_tickets()), parse_mode="HTML", reply_markup=build_stats_keyboard())


async def on_stats(callback: CallbackQuery) -> None:
    """Кнопка «Статистика» → тот же месседж перерисовывается статистикой."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    await callback.answer()
    if isinstance(callback.message, Message):
        await show_stats_screen(callback.message, callback.from_user)


async def on_stats_refresh(callback: CallbackQuery) -> None:
    """«Обновить статистику» → перечитать support.json и перерисовать."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    if isinstance(callback.message, Message):
        changed = await show_stats_screen(callback.message, callback.from_user)
        await callback.answer("Обновлено" if changed else "Уже актуально")
    else:
        await callback.answer()


async def on_stats_back(callback: CallbackQuery) -> None:
    """«Назад» → вернуть вид /start в том же сообщении."""
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return
    await callback.answer()
    if isinstance(callback.message, Message):
        await show_start_screen(callback.message, callback.from_user)
