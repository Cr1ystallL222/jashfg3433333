"""Ответы менеджера: реплай на уведомление тикета → POST на сайт."""

from __future__ import annotations

import re

from aiogram.types import Message

from access import deny_text, is_admin
from site_api import post_answer

# ID тикета в уведомлениях сайта: строка `Тикет: <uuid>`
TICKET_RE = re.compile(r"Тикет:\s*([0-9a-fA-F-]{36})")


async def on_reply(message: Message) -> None:
    """Реплай админа на сообщение тикета → ответ юзеру на сайт."""
    uid = message.from_user.id if message.from_user else None
    if not is_admin(uid):
        await message.answer(deny_text(uid), parse_mode="HTML")
        return
    quoted = message.reply_to_message
    quoted_text = (quoted.text or quoted.caption or "") if quoted else ""
    match = TICKET_RE.search(quoted_text)
    if not match:
        await message.answer(
            "Это реплай не на тикет: в исходном сообщении нет строки «Тикет: …».\n"
            "Отвечайте реплаем именно на уведомление о тикете."
        )
        return
    text = (message.text or message.caption or "").strip()
    if not text:
        await message.answer("Пустой ответ — напишите текст реплаем на тикет.")
        return
    ok, err = await post_answer(match.group(1), text[:2000])
    if ok:
        await message.answer(f"Ответ ушёл на сайт (тикет <code>{match.group(1)[:8]}</code>).", parse_mode="HTML")
    else:
        await message.answer(f"Не отправилось: {err}")
