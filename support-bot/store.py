"""Чтение тикетов из файловой БД сайта (data/support.json).

Только чтение: пишет тикеты сайт (POST /api/support/ticket), бот файл
не трогает — ответы уходят через site_api.post_answer.
"""

from __future__ import annotations

import json
import logging

from config import SUPPORT_JSON

log = logging.getLogger("support-bot")


def load_tickets() -> list[dict]:
    try:
        raw = SUPPORT_JSON.read_text(encoding="utf-8").strip()
        data = json.loads(raw) if raw else []
        return data if isinstance(data, list) else []
    except FileNotFoundError:
        return []
    except (OSError, ValueError) as e:
        log.error("Не прочитал %s: %s", SUPPORT_JSON, e)
        return []
