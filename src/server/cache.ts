/**
 * SWR-кеш сервера (stale-while-revalidate) для тяжёлой витрины.
 *
 * ПРОБЛЕМА: живые данные (тренды + статистики + свечи + курсы) собираются
 * 5–15 секунд холодным стартом — каждый переход на главную ждал всё заново.
 * РЕШЕНИЕ: отдаём кеш МГНОВЕННО (даже протухший) и дотягиваем свежее в фоне.
 * Следующий заход — уже свежие цифры, текущий — без ожидания.
 *
 * - Ключи — только фиксированный набор (без query юзера — иначе раздуем Map).
 * - Параллельные заходы делят один inflight-запрос (дедупликация).
 * - Ошибка фона глотается: протухшее лучше пустого, моки — последний рубеж
 *   (их отдают сами fetcher'ы через try/catch, см. server/opensea.ts).
 * - Однопроцессный движок как и файловая БД (см. engine.ts): рестарт = пусто.
 */
import "server-only";

import * as fs from "node:fs";
import * as path from "node:path";

interface Entry<T> {
  at: number;
  data: T;
}

const cache = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function cacheFile(key: string): string {
  const safe = key.replace(/[^a-z0-9_-]/gi, "_").slice(0, 80);
  return path.join(process.cwd(), "data", "cache", `${safe}.json`);
}
function loadFromDisk<T>(key: string): Entry<T> | undefined {
  try {
    const file = cacheFile(key);
    if (!fs.existsSync(file)) return undefined;
    const raw = fs.readFileSync(file, "utf-8");
    const entry = JSON.parse(raw) as Entry<T>;
    if (!entry || typeof entry.at !== "number") return undefined;
    // дисковый кеш живёт до 2 часов даже если TTL протух — отдаём как stale
    if (Date.now() - entry.at > 2 * 60 * 60 * 1000) return undefined;
    return entry;
  } catch {
    return undefined;
  }
}
function saveToDisk<T>(key: string, entry: Entry<T>): void {
  try {
    const file = cacheFile(key);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(entry), "utf-8");
  } catch {
    /* ignore */
  }
}

/** Сколько ключей держим (защита от раздувания) */
const MAX_KEYS = 50;

export async function swr<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const now = Date.now();
  let hit = cache.get(key) as Entry<T> | undefined;
  if (!hit) {
    const disk = loadFromDisk<T>(key);
    if (disk) {
      cache.set(key, disk);
      hit = disk;
    }
  }

  // Есть хоть что-то — отдаём сразу, свежее дотянем в фоне (SWR — Петя прогрел, Вася получил мгновенно)
  if (hit) {
    if (now - hit.at < ttlMs) return hit.data;
    void refresh(key, fetcher).catch(() => {});
    return hit.data;
  }

  // Пусто — ждём по-настоящему (первый заход), но вместе, а не толпой
  return refresh(key, fetcher);
}

async function refresh<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const job = fetchAndStore();
  inflight.set(key, job);
  return job;

  // Вложенная (не стрелка в инициализаторе): обращение к job здесь
  // происходит уже после присвоения — TDZ-ошибки нет.
  async function fetchAndStore(): Promise<T> {
    try {
      const data = await fetcher();
      if (cache.size >= MAX_KEYS) cache.clear();
      const entry: Entry<T> = { at: Date.now(), data };
      cache.set(key, entry);
      saveToDisk(key, entry);
      return data;
    } finally {
      if (inflight.get(key) === job) inflight.delete(key);
    }
  }
}
