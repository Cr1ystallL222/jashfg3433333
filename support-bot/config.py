"""Конфиг бота: читает support-bot/.env (рядом с этим файлом).

Обязательно: BOT_TOKEN (от @BotFather).
Желательно: ADMIN_IDS (кому доступны команды, через запятую).
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

# Файловая БД сайта: <проект>/data/support.json (см. src/server/db/support.table.ts)
SUPPORT_JSON = BASE_DIR.parent / "data" / "support.json"

# Баннер для /start (показывается как photo с подписью).
BANNER_IMG = BASE_DIR / "image.png"


def _parse_admin_ids(raw: str) -> set[int]:
    ids: set[int] = set()
    for part in raw.split(","):
        part = part.strip()
        if part.lstrip("-").isdigit():
            ids.add(int(part))
    return ids


@dataclass(frozen=True)
class Settings:
    bot_token: str = os.getenv("BOT_TOKEN", "").strip()
    admin_ids: set[int] = field(default_factory=lambda: _parse_admin_ids(os.getenv("ADMIN_IDS", "")))
    # Сайт: куда POSTить ответы менеджера (см. src/app/api/support/answer/route.ts).
    site_url: str = os.getenv("SITE_URL", "http://localhost:3000").strip().rstrip("/")
    site_api_secret: str = os.getenv("SITE_API_SECRET", "").strip()


settings = Settings()

