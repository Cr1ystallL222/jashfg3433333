"""Inline-клавиатуры бота.

`style="primary"` — синяя кнопка (Bot API 9.4+, клиент от 09.02.2026;
на старых клиентах просто обычная кнопка без цвета).

`icon_custom_emoji_id` — премиум-иконка слева от текста кнопки. Ставится
на отправке и одна на всех зрителей сообщения, поэтому иконку даём только
если запросивший юзер с Premium (см. tickets_icon_for): у остальных кнопка
без иконки, иначе вместо неё будет пустой квадрат.
"""

from __future__ import annotations

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup

# ID иконок живут в icons_emoji.py (меняются только там).
# Реэкспорт — чтобы `from keyboards import TICKETS_ICON_ID` не ломался.
from icons_emoji import BACK_ICON_ID, REFRESH_ICON_ID, STATS_ICON_ID, TICKETS_ICON_ID

__all__ = [
    "TICKETS_ICON_ID",
    "STATS_ICON_ID",
    "REFRESH_ICON_ID",
    "BACK_ICON_ID",
    "tickets_icon_for",
    "stats_icon_for",
    "refresh_icon_for",
    "back_icon_for",
    "build_start_keyboard",
    "build_stats_keyboard",
    "build_admin_keyboard",
    "build_tickets_keyboard",
    "build_tickets_back_keyboard",
]


def _premium_icon_for(user, icon_id: str) -> str | None:
    """ID иконки для юзера: Premium — кастомная, остальные — None (без иконки)."""
    if user is not None and getattr(user, "is_premium", False) is True:
        return icon_id
    return None


def tickets_icon_for(user) -> str | None:
    return _premium_icon_for(user, TICKETS_ICON_ID)


def stats_icon_for(user) -> str | None:
    return _premium_icon_for(user, STATS_ICON_ID)


def refresh_icon_for(user) -> str | None:
    return _premium_icon_for(user, REFRESH_ICON_ID)


def back_icon_for(user) -> str | None:
    return _premium_icon_for(user, BACK_ICON_ID)


def build_start_keyboard(total: int) -> InlineKeyboardMarkup:
    # Без эмодзи вообще: ни обычных, ни премиум-иконок — чистый текст.
    # Хелперы *_icon_for ниже пока не используются (оставлены для возврата).
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="Админ-панель",
                    callback_data="admin",
                    style="primary",
                )
            ],
            [
                InlineKeyboardButton(
                    text=f"Обращения: {total}",
                    callback_data="tickets",
                    style="primary",
                )
            ],
            [
                InlineKeyboardButton(
                    text="Статистика",
                    callback_data="stats",
                    style="primary",
                )
            ],
        ]
    )


def build_admin_keyboard(notif_enabled: bool = True) -> InlineKeyboardMarkup:
    # Панель администрации: тумблер личек первым, дальше управление, назад.
    # Вкл — зелёная (success), Выкл — красная (danger).
    toggle = (
        InlineKeyboardButton(text="Уведомления: Вкл", callback_data="admin:notif", style="success")
        if notif_enabled
        else InlineKeyboardButton(text="Уведомления: Выкл", callback_data="admin:notif", style="danger")
    )
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [toggle],
            [InlineKeyboardButton(text="Назад", callback_data="admin:back")],
        ]
    )


def build_tickets_keyboard(open_n: int, closed_n: int) -> InlineKeyboardMarkup:
    # Экран «Обращения»: счётчики + список + назад.
    # Открытые/Закрытые — инлайн прямо в текущем чате (без «Выберите чат»):
    # жмут → в поле ввода подставляется @бот open/closed и сразу результаты.
    # (включается в @BotFather: /setinline).
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text=f"Открытые: {open_n}",
                    switch_inline_query_current_chat="open",
                    style="primary",
                )
            ],
            [
                InlineKeyboardButton(
                    text=f"Закрытые: {closed_n}",
                    switch_inline_query_current_chat="closed",
                    style="danger",
                )
            ],
            [InlineKeyboardButton(text="Список обращений", callback_data="tickets:list")],
            [InlineKeyboardButton(text="Назад", callback_data="tickets:back")],
        ]
    )


def build_tickets_back_keyboard() -> InlineKeyboardMarkup:
    # Подразделы обращений: только возврат на экран «Обращения».
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="Назад", callback_data="tickets")],
        ]
    )


def build_stats_keyboard() -> InlineKeyboardMarkup:
    # Экран статистики (редактируем то же сообщение): обновить + назад.
    # Без эмодзи вообще: ни обычных, ни премиум-иконок — чистый текст.
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="Обновить статистику",
                    callback_data="stats:refresh",
                    style="primary",
                )
            ],
            [
                InlineKeyboardButton(
                    text="Назад",
                    callback_data="stats:back",
                )
            ],
        ]
    )
