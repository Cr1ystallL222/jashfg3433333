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

/** IP клиента за прокси (Vercel/nginx) или fallback для локали */
export function clientIp(forwardedFor: string | null): string {
  if (!forwardedFor) return "local";
  // X-Forwarded-For: "client, proxy1, proxy2" — клиент всегда первый
  return forwardedFor.split(",")[0].trim() || "local";
}
