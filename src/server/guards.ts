/**
 * P1-5 + P1-6: общие сторожа входящих запросов.
 * Вызывать ДО дорогой работы (JSON-парсинг, scrypt, внешние API).
 */
import "server-only";

/** Допустимый размер JSON-тела по типу (Content-Length — только эвристика). */
export function bodyTooLarge(req: Request, maxBytes: number): boolean {
  const clen = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(clen) && clen > 0 && clen > maxBytes) return true;
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  // Формы шлют JSON; чужой MIME для JSON-роутов — сразу мимо.
  if (ct && !ct.includes("application/json") && !ct.includes("+json")) return true;
  return false;
}

/** Query поиска: 2–80 символов после трима (пусто — решает вызывающий). */
export function normalizeSearchQuery(raw: unknown, max = 80): string | null {
  if (typeof raw !== "string") return null;
  const q = raw.trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > max) return null;
  return q;
}

/** Слаг коллекции: буквы/цифры/дефис, до 100. */
export function normalizeSlug(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (s.length < 2 || s.length > 100) return null;
  if (!/^[a-z0-9-]+$/.test(s)) return null;
  return s;
}

/** Лимит списков: clamp к [min,max], NaN → def. */
export function clampLimit(raw: unknown, def: number, min: number, max: number): number {
  const n = typeof raw === "string" ? Number(raw) : Number(raw);
  if (!Number.isFinite(n)) return def;
  return Math.min(Math.max(Math.floor(n), min), max);
}
