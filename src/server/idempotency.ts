/**
 * P0-3: идемпотентность операций (двойной клик / повторный POST).
 *
 * Клиент шлёт `Idempotency-Key` (или поле `idempotencyKey`): повтор
 * с тем же ключом от того же аккаунта возвращает ПЕРВЫЙ результат,
 * а не выполняет операцию заново. Для демо — память процесса
 * (как rate-limit); для денег — уникальные ключи в SQL.
 */
import "server-only";

interface Entry {
  at: number;
  status: number;
  body: unknown;
}

const seen = new Map<string, Entry>();
const TTL_MS = 10 * 60 * 1000;
const MAX_KEYS = 2000;

function gc(): void {
  if (seen.size < MAX_KEYS) return;
  const now = Date.now();
  for (const [k, v] of seen) {
    if (now - v.at > TTL_MS) seen.delete(k);
    if (seen.size < MAX_KEYS - 200) break;
  }
}

export function idemKey(accountId: string, raw: string | null | undefined): string | null {
  const k = (raw ?? "").trim();
  if (!k || k.length > 100) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(k)) return null;
  return `${accountId}:${k}`;
}

export function idemHit(key: string): { status: number; body: unknown } | null {
  const hit = seen.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    seen.delete(key);
    return null;
  }
  return { status: hit.status, body: hit.body };
}

export function idemStore(key: string, status: number, body: unknown): void {
  gc();
  seen.set(key, { at: Date.now(), status, body });
}
