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
 * - Живьё однажды полученное — не теряется: провал обновления НЕ затирает
 *   старую запись (моки отдаются мимо кеша с меткой, см. server/opensea.ts),
 *   а со `staleForever` протухшее отдаётся даже после 2ч на диске.
 *   Моки — последний рубеж только если живья не было никогда.
 * - Переполнение выкидывает САМУЮ СТАРУЮ запись, а не весь кеш целиком
 *   (раньше `clear()` сносил всё живое одним новым ключом).
 * - Однопроцессный движок как и файловая БД (см. engine.ts): рестарт = пусто.
 */
import "server-only";

import * as fsSync from "node:fs";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "opensea-data", "cache")
  : path.join(process.cwd(), "data", "cache");

interface Entry<T> {
  at: number;
  data: T;
}

const cache = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function cacheFile(key: string): string {
  const safe = key.replace(/[^a-z0-9_-]/gi, "_").slice(0, 80);
  return path.join(CACHE_DIR, `${safe}.json`);
}
function loadFromDiskSync<T>(key: string, maxAgeMs = 2 * 60 * 60 * 1000): Entry<T> | undefined {
  // Холодный старт: синхронное чтение 1 файла быстрее асинхронной цепочки,
  // блокировка микрозадачи незаметна (файлы витрины <1MB). Горячий путь —
  // только память, диска нет вообще.
  try {
    const file = cacheFile(key);
    if (!fsSync.existsSync(file)) return undefined;
    const raw = fsSync.readFileSync(file, "utf-8");
    const entry = JSON.parse(raw) as Entry<T>;
    if (!entry || typeof entry.at !== "number") return undefined;
    // Диск живёт 2ч как stale; со staleForever — бессрочно (последнее живьё
    // лучше заглушек без картинок, даже вчерашнее).
    if (Date.now() - entry.at > maxAgeMs) return undefined;
    return entry;
  } catch {
    return undefined;
  }
}
function saveToDisk<T>(key: string, entry: Entry<T>): void {
  // P2-8: запись на диск — фоном, event loop не блокируем.
  // Потеря кеша при падении — терпимо (прогреется заново), витрина на моках.
  void (async () => {
    try {
      const file = cacheFile(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, JSON.stringify(entry), "utf-8");
    } catch {
      /* ignore */
    }
  })();
}

/** Сколько ключей держим (защита от раздувания) */
const MAX_KEYS = 50;

/** Выкинуть самую старую запись (Map хранит порядок вставки). */
function evictOldest(): void {
  const oldest = cache.keys().next().value;
  if (oldest !== undefined) cache.delete(oldest);
}

export interface SwrOptions {
  /**
   * Последнее живьё отдаём бессрочно (память + диск без срока), даже если
   * протухло давно. Провал обновления старую запись не трогает.
   * Для витрины: перезагрузка в 429 от биржи покажет вчерашние картинки,
   * а не заглушки без них.
   */
  staleForever?: boolean;
}

export async function swr<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  opts?: SwrOptions,
): Promise<T> {
  const now = Date.now();
  let hit = cache.get(key) as Entry<T> | undefined;
  if (!hit) {
    const disk = loadFromDiskSync<T>(key, opts?.staleForever ? Number.POSITIVE_INFINITY : undefined);
    if (disk) {
      while (cache.size >= MAX_KEYS) evictOldest();
      cache.set(key, disk);
      hit = disk;
    }
  }

  // Есть хоть что-то — отдаём сразу, свежее дотянем в фоне (SWR — Петя прогрел, Вася получил мгновенно).
  // Провал фона старую запись не затирает (fetcher с меткой бросает мимо кеша).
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
      while (cache.size >= MAX_KEYS) evictOldest();
      const entry: Entry<T> = { at: Date.now(), data };
      cache.set(key, entry);
      saveToDisk(key, entry);
      return data;
    } finally {
      if (inflight.get(key) === job) inflight.delete(key);
    }
  }
}
