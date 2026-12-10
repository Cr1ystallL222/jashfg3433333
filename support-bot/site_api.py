"""Сайт API: ответы менеджера уходят на POST /api/support/answer."""

from __future__ import annotations

from aiohttp import ClientSession, ClientTimeout

from config import settings


async def post_answer(ticket_id: str, text: str) -> tuple[bool, str]:
    """POST /api/support/answer на сайт. Возвращает (успех, пояснение)."""
    if not settings.site_api_secret:
        return False, "не задан SITE_API_SECRET в support-bot/.env"
    url = f"{settings.site_url}/api/support/answer"
    try:
        async with ClientSession(timeout=ClientTimeout(total=10)) as session:
            async with session.post(
                url,
                json={"ticketId": ticket_id, "text": text},
                headers={"Authorization": f"Bearer {settings.site_api_secret}"},
            ) as resp:
                data = await resp.json(content_type=None)
                if resp.status == 200 and data.get("ok"):
                    return True, ""
                return False, f"сайт ответил {resp.status}: {data.get('code', '?')}"
    except Exception as e:  # сайт лежит / нет сети — админ должен знать
        return False, f"не достучался до сайта: {e}"

