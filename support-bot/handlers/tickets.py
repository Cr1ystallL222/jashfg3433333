"""Обращения: /last и экран «Обращения» (хаб + подразделы, всё edit)."""

from __future__ import annotations

from aiogram.filters import CommandObject
from aiogram.types import CallbackQuery, Message

from access import deny_text, is_admin
from keyboards import build_tickets_back_keyboard, build_tickets_keyboard
from store import load_tickets
from texts import TICKETS_TITLE, format_ticket_screen, format_tickets

from .screens import edit_screen, show_start_screen


def _counts(tickets: list[dict]) -> tuple[int, int]:
    open_n = sum(1 for t in tickets if t.get("status") == "open")
    closed_n = sum(1 for t in tickets if t.get("status") == "closed")
    return open_n, closed_n


async def _guard(callback: CallbackQuery) -> int | None:
    uid = callback.from_user.id if callback.from_user else None
    if not is_admin(uid):
        await callback.answer("Только для администраторов.", show_alert=True)
        return None
    await callback.answer()  # гасим «часики» на кнопке
    return uid


async def cmd_last(message: Message, command: CommandObject) -> None:
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    try:
        limit = int((command.args or "").strip() or 5)
    except ValueError:
        limit = 5
    limit = max(1, min(limit, 10))

    tickets = load_tickets()
    if not tickets:
        await message.answer("Обращений пока нет.")
        return
    await message.answer(format_tickets(tickets, limit), parse_mode="HTML")


async def on_tickets(callback: CallbackQuery) -> None:
    """Кнопка «Обращения: N» / «Назад» из подразделов — хаб (то же сообщение)."""
    if await _guard(callback) is None:
        return
    if isinstance(callback.message, Message):
        tickets = load_tickets()
        open_n, closed_n = _counts(tickets)
        await edit_screen(
            callback.message, TICKETS_TITLE, build_tickets_keyboard(open_n, closed_n)
        )


async def on_tickets_list(callback: CallbackQuery) -> None:
    """Кнопка «Список обращений» — все, новые сверху (5)."""
    if await _guard(callback) is None:
        return
    if isinstance(callback.message, Message):
        tickets = load_tickets()
        await edit_screen(
            callback.message,
            format_ticket_screen(
                f"Всего обращений: <b>{len(tickets)}</b>", tickets, 5, "Обращений пока нет."
            ),
            build_tickets_back_keyboard(),
        )


async def on_tickets_back(callback: CallbackQuery) -> None:
    """Кнопка «Назад» из хаба — вернуть вид /start."""
    if await _guard(callback) is None:
        return
    if isinstance(callback.message, Message):
        await show_start_screen(callback.message, callback.from_user)


__all__ = [
    "cmd_last",
    "on_tickets",
    "on_tickets_back",
    "on_tickets_list",
]
