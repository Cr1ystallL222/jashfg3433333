"""Админы сверх .env + личные тумблеры уведомлений (admins.json).

Итоговые права = ADMIN_IDS (.env, системные, снимаются только через .env)
+ admins.json (добавленные ботом, снимаются кнопкой «Удалить»).

Файл: {"admins": [...], "muted": [...]} — muted = ID с выключенными
личками о тикетах. По умолчанию лички включены у всех.
"""

from __future__ import annotations

import json
import logging

from config import BASE_DIR, settings

log = logging.getLogger("support-bot")

# Рядом с ботом, не коммитится (см. корневой .gitignore). Удалите файл —
# останутся только системные админы из .env с включёнными личками.
EXTRA_ADMINS_PATH = BASE_DIR / "admins.json"

_mem: dict | None = None  # {"admins": set[int], "muted": set[int]}


def _load() -> dict:
    global _mem
    if _mem is not None:
        return _mem

    def _ids(value) -> set[int]:
        raw = value if isinstance(value, list) else []
        return {int(x) for x in raw if str(x).lstrip("-").isdigit()}

    try:
        data = json.loads(EXTRA_ADMINS_PATH.read_text(encoding="utf-8"))
        data = data if isinstance(data, dict) else {}
        _mem = {"admins": _ids(data.get("admins")), "muted": _ids(data.get("muted"))}
    except (OSError, ValueError) as e:
        if EXTRA_ADMINS_PATH.exists():
            log.warning("Не прочитал %s: %s", EXTRA_ADMINS_PATH, e)
        _mem = {"admins": set(), "muted": set()}
    return _mem


def _save() -> None:
    try:
        EXTRA_ADMINS_PATH.write_text(
            json.dumps({"admins": sorted(_mem["admins"]), "muted": sorted(_mem["muted"])}),
            encoding="utf-8",
        )
    except OSError as e:
        log.warning("Не сохранил %s: %s", EXTRA_ADMINS_PATH, e)


def load_extra_admins() -> set[int]:
    """Добавленные через панель ID (из admins.json)."""
    return set(_load()["admins"])


def load_muted() -> set[int]:
    """ID с выключенными личками о тикетах."""
    return set(_load()["muted"])


def is_notif_enabled(user_id: int) -> bool:
    """Личка о тикетах включена? По умолчанию да."""
    return user_id not in _load()["muted"]


def set_notif_enabled(user_id: int, enabled: bool) -> None:
    """Переключить личку. Тумблер трогал админ — фиксируем его и в списке."""
    mem = _load()
    mem["admins"].add(user_id)
    if enabled:
        mem["muted"].discard(user_id)
    else:
        mem["muted"].add(user_id)
    _save()


def get_all_admin_ids() -> set[int]:
    """Все ID с доступом: системные (.env) + добавленные (admins.json)."""
    return set(settings.admin_ids) | load_extra_admins()


def is_env_admin(user_id: int) -> bool:
    """Системный админ из .env (кнопкой не снимается)."""
    return user_id in settings.admin_ids


def add_extra_admin(user_id: int) -> str:
    """Добавить админа. Возвращает added | exists | env."""
    if user_id in settings.admin_ids:
        return "env"
    mem = _load()
    if user_id in mem["admins"]:
        return "exists"
    mem["admins"].add(user_id)
    _save()
    return "added"


def remove_extra_admin(user_id: int) -> str:
    """Снять админа. Возвращает removed | env | missing | last."""
    if user_id in settings.admin_ids:
        return "env"
    mem = _load()
    if user_id not in mem["admins"]:
        return "missing"
    if len(get_all_admin_ids()) <= 1:
        return "last"  # запрет: бот без админов
    mem["admins"].discard(user_id)
    mem["muted"].discard(user_id)
    _save()
    return "removed"
