/**
 * Микро-лимитер для auth-роутов: скользящее окно в памяти.
 *
 * ЗАЧЕМ: без лимита форму логина можно долбить перебором паролей
 * (брутфорс) и забивать scrypt-хешированием CPU (DoS: один хеш ~100мс).
 * Лимит 20 попыток/минуту с IP режет оба вектора, честным юзерам не мешает.
 *
 * КАК РАБОТАЕТ: Map<key, number[]> меток времени; при каждой проверке
 * выкидываем метки старше окна и считаем остаток. Память O(лимит) на ключ,
 * старые ключи подчищаются лениво при обращении (плюс кап на размер Map).
 *
 * ОГРАНИЧЕНИЕ: память процесса — при рестарте счётчики сгорают, при
 * кластере у каждого воркера свои. Для продакшена с трафиком — Redis
 * (интерфейс `checkRateLimit` при этом не меняется).
 */
import "server-only";

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

/** Страховка от раздувания Map (мусорные ключи при атаке рандомными IP) */
const MAX_KEYS = 10_000;

export function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();

  let bucket = buckets.get(key);
  if (!bucket) {
    // Чистим самые старые, если атакуют с тысяч адресов
    if (buckets.size >= MAX_KEYS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    bucket = { hits: [] };
    buckets.set(key, bucket);
  }

  // Выкидываем всё, что старше окна, — остаётся только "скользящий" счёт
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) return false; // лимит исчерпан
  bucket.hits.push(now);
  return true;
}

/**
 * P1-4: IP клиента только от доверенного прокси.
 * `TRUST_PROXY=1` (Vercel/nginx/Cloudflare) — верим `x-forwarded-for`
 * / `x-real-ip` / `cf-connecting-ip`. Без флага за прямым доступом
 * заголовок подделывается и обходит лимит — берём `x-real-ip` если есть,
 * иначе общий ключ `direct` (строже, чем `local` для всех).
 */
function trustProxy(): boolean {
  return (process.env.TRUST_PROXY ?? "") === "1";
}

export function clientIp(
  forwardedFor: string | null,
  extra?: { realIp?: string | null; cfIp?: string | null },
): string {
  const clean = (v: string | null | undefined): string => (v ?? "").split(",")[0].trim();
  if (trustProxy()) {
    return clean(extra?.cfIp) || clean(extra?.realIp) || clean(forwardedFor) || "local";
  }
  // Прямой доступ: заголовкам не верим (их шлёт сам клиент).
  return clean(extra?.realIp) || "direct";
}

/** Достать IP из Next-заголовков одним вызовом (доверенный прокси учтён). */
export function clientIpFromHeaders(h: Headers): string {
  return clientIp(h.get("x-forwarded-for"), {
    realIp: h.get("x-real-ip"),
    cfIp: h.get("cf-connecting-ip"),
  });
}

/** 429 с Retry-After (сек), чтобы честные клиенты ждали, а не долбили. */
export function rateLimitedResponse(
  json: (code: "TOO_MANY_REQUESTS", field?: string) => Response,
  windowMs: number,
): Response {
  const res = json("TOO_MANY_REQUESTS");
  const secs = Math.max(1, Math.ceil(windowMs / 1000));
  res.headers.set("Retry-After", String(secs));
  res.headers.set("Cache-Control", "private, no-store, must-revalidate");
  return res;
}
