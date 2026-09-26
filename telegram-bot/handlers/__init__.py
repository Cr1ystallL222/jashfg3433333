"""Хендлеры бота: единая точка регистрации.

Порядок важен: реплай на тикет — раньше текстового fallback,
иначе ответ менеджеру съест подсказка.
"""

from __future__ import annotations

from aiogram import Dispatcher, F
from aiogram.filters import Command

from .admin import cmd_admin, on_admin, on_admin_back, on_admin_notif
from .fallback import on_fallback
from .reply import on_reply
from .start import cmd_help, cmd_id, cmd_start
from .stats import cmd_stats, on_stats, on_stats_back, on_stats_refresh
from .inline import on_inline_query
from .tickets import cmd_last, on_tickets, on_tickets_back, on_tickets_list


def register_handlers(dp: Dispatcher) -> None:
    dp.message.register(cmd_start, Command("start"))
    dp.message.register(cmd_id, Command("id"))
    dp.message.register(cmd_last, Command("last"))
    dp.message.register(cmd_stats, Command("stats"))
    dp.message.register(cmd_admin, Command("admin"))
    dp.message.register(cmd_help, Command("help"))
    dp.callback_query.register(on_tickets, F.data == "tickets")
    dp.callback_query.register(on_tickets_list, F.data == "tickets:list")
    dp.callback_query.register(on_tickets_back, F.data == "tickets:back")
    dp.inline_query.register(on_inline_query)
    dp.callback_query.register(on_stats, F.data == "stats")
    dp.callback_query.register(on_stats_refresh, F.data == "stats:refresh")
    dp.callback_query.register(on_stats_back, F.data == "stats:back")
    dp.callback_query.register(on_admin, F.data == "admin")
    dp.callback_query.register(on_admin_notif, F.data == "admin:notif")
    dp.callback_query.register(on_admin_back, F.data == "admin:back")
    # Реплай на уведомление тикета — раньше fallback-подсказки!
    dp.message.register(on_reply, F.reply_to_message)
    # Всё остальное — подсказка (уведомления идут сайтом через Bot API
    # напрямую, см. src/server/support-notify.ts).
    dp.message.register(on_fallback, F.text)
