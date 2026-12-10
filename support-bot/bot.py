"""Telegram-бот поддержки OpenSea-клона (aiogram 3). Точка входа.

КАК ЭТО РАБОТАЕТ:
- Юзер пишет в форму на /support → сайт сохраняет тикет в data/support.json
  И тут же шлёт уведомление админу через Bot API напрямую
  (см. src/server/support-notify.ts — боту для этого работать НЕ нужно).
- Админ отвечает РЕПЛАЕМ на сообщение тикета → бот POSTит ответ на сайт
  (POST /api/support/answer) → тикет становится answered → юзер видит
  ответ на /support в «Моих обращениях».
- Команды: /start (баннер + счётчик), /id, /last, /stats, /admin, /help.

СТРУКТУРА (плоские модули + пакет handlers):
- config.py — .env, пути (SUPPORT_JSON, BANNER_IMG), settings
- access.py — is_admin / deny_text (системные + добавленные)
- admins.py — добавленные админы (admins.json, несётся отдельно от .env)
- texts.py — подписи, HELP_TEXT, форматирование тикетов/статистики/админов
- store.py — чтение data/support.json
- keyboards.py — клавиатуры старта, статистики и админ-панели
- site_api.py — POST ответов на сайт
- handlers/ — команды и колбэки: start, tickets, stats (+screens),
  admin (панель + тумблер уведомлений), reply, fallback
- bot.py (этот файл) — только запуск polling + регистрация хендлеров

ЗАПУСК:
    cd support-bot
    pip install -r requirements.txt
    copy .env.example .env   # (Windows) заполнить BOT_TOKEN и остальное
    python bot.py
"""

from __future__ import annotations

import asyncio
import logging

from aiogram import Bot, Dispatcher

from admins import get_all_admin_ids
from config import settings
from handlers import register_handlers

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("support-bot")


async def main() -> None:
    if not settings.bot_token or settings.bot_token.startswith("123"):
        raise SystemExit("Заполните BOT_TOKEN в support-bot/.env (см. .env.example)")
    bot = Bot(token=settings.bot_token)
    dp = Dispatcher()
    register_handlers(dp)
    log.info("Бот запущен. Админы: %s", sorted(get_all_admin_ids()) or "НЕТ (доступ закрыт)")
    log.info("Сайт для ответов: %s", settings.site_url)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())


