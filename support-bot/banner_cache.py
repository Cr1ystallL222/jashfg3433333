"""Кеш баннера /start: повторная отправка через file_id без перезаливки.

Было: каждый /start грузил image.png с диска и заливал в Telegram заново.
Стало: первая отправка кеширует file_id (память + .banner_cache.json),
следующие /start шлют file_id — Telegram берёт файл у себя, без трафика.

Инвалидация (авто, ничего делать не нужно):
- image.png изменился (сверяем sha256) → перезаливка;
- Telegram отверг file_id («wrong file identifier») → перезаливка;
- кеша нет (первый запуск) → заливка.
"""

from __future__ import annotations

import hashlib
import json
import logging

from aiogram.exceptions import TelegramBadRequest
from aiogram.types import FSInputFile, Message

from config import BANNER_IMG, BASE_DIR

log = logging.getLogger("support-bot")

# Рядом с ботом, не коммитится (см. корневой .gitignore). Удалите файл —
# баннер просто зальётся заново при следующем /start.
CACHE_PATH = BASE_DIR / ".banner_cache.json"

_mem: dict | None = None  # {"sha256": ..., "file_id": ...}


def _file_hash() -> str | None:
    try:
        return hashlib.sha256(BANNER_IMG.read_bytes()).hexdigest()
    except OSError:
        return None


def _load_cache() -> dict | None:
    global _mem
    if _mem is not None:
        return _mem
    try:
        data = json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        _mem = data if isinstance(data, dict) else None
    except (OSError, ValueError):
        _mem = None
    return _mem


def get_banner_file_id() -> str | None:
    """file_id баннера, если кеш валиден (хеш image.png совпал). Иначе None."""
    digest = _file_hash()
    if not digest:
        return None
    cached = _load_cache()
    if cached and cached.get("sha256") == digest and cached.get("file_id"):
        return str(cached["file_id"])
    return None


def remember_banner_file_id(sent: Message) -> None:
    """Запомнить file_id из только что отправленного фото (берём большой размер)."""
    global _mem
    try:
        sizes = getattr(sent, "photo", None) or []
        file_id = sizes[-1].file_id if sizes else None
    except (IndexError, AttributeError):
        file_id = None
    digest = _file_hash()
    if not file_id or not digest:
        return
    _mem = {"sha256": digest, "file_id": file_id}
    try:
        CACHE_PATH.write_text(json.dumps(_mem), encoding="utf-8")
    except OSError as e:
        log.warning("Не сохранил кеш баннера: %s", e)


def forget_banner_file_id() -> None:
    """Сбросить кеш (протухший file_id, либо тесты)."""
    global _mem
    _mem = None
    try:
        CACHE_PATH.unlink(missing_ok=True)
    except OSError:
        pass


def _is_bad_file_id(exc: TelegramBadRequest) -> bool:
    text = str(exc).lower()
    return "file identifier" in text or "wrong remote file" in text or "wrong file" in text


async def send_cached_banner(message: Message, caption: str, keyboard) -> None:
    """Отправить баннер: сначала кеш (file_id), иначе заливка с диска + кеширование.

    TelegramBadRequest из-за caption (premium-эмодзи) пробрасывается наружу —
    вызывающий делает plain-fallback. Протухший file_id перезаливается внутри.
    """
    file_id = get_banner_file_id()
    if file_id:
        try:
            await message.answer_photo(file_id, caption=caption, parse_mode="HTML", reply_markup=keyboard)
            return
        except TelegramBadRequest as e:
            if _is_bad_file_id(e):
                log.warning("Кеш баннера протух — перезаливаю image.png.")
                forget_banner_file_id()
            else:
                raise
    sent = await message.answer_photo(
        FSInputFile(BANNER_IMG), caption=caption, parse_mode="HTML", reply_markup=keyboard
    )
    remember_banner_file_id(sent)
