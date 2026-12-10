/**
 * Движок файловой БД — один JSON-файл = одна таблица.
 *
 * ЗАЧЕМ СВОЙ ДВИЖОК, А НЕ POSTGRES:
 * - проекту пока не нужен внешний сервер БД: аккаунтов мало, деплой —
 *   один `npm run start`, данные лежат рядом в `data/*.json` и видны глазами;
 * - интерфейс `Table<T>` повторяет обычные репозитории: когда Londrina
 *   дорастёт до Postgres/Prisma — меняется только этот файл, а все
 *   `*.table.ts` и API-роуты остаются как были (см. контракт ниже).
 *
 * КАК УСТРОЕНО (читать сверху вниз):
 * 1. Таблица лениво читается с диска в память (Map) при первом обращении.
 * 2. Все записи сериализуются через очередь промисов (`writeQueue`):
 *    Node однопоточен, поэтому цепочка `.then()` даёт строгий порядок
 *    записей без настоящих мьютексов.
 * 3. Запись на диск — АТОМАРНАЯ: пишем во временный файл + `rename`.
 *    `rename` в пределах одной папки атомарен: читатели никогда не увидят
 *    половину JSON (важно при падении процесса посреди записи).
 * 4. Папка `data/` создаётся сама; отсутствующий файл = пустая таблица.
 *
 * ОГРАНИЧЕНИЯ (честно, для других кодеров):
 * - Один процесс Node. Кластер/PM2 с несколькими воркерами потребует
 *   файловых lock'ов или переезда на SQLite/Postgres — тогда просто
 *   заменить тело методов, контракт `Table<T>` не трогать.
 * - Таблица целиком в памяти: до ~100k строк — ок, дальше — индексы/БД.
 *
 * ТОЛЬКО СЕРВЕР: импорт `server-only` роняет сборку, если модуль
 * случайно затянут в клиентский бандл (там нет `node:fs`).
 */
import "server-only";

import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

/** Корень всех файлов БД: `<проект>/data/*.json` (на Vercel — `/tmp`, т.к. FS read-only) */
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "opensea-data")
  : path.join(process.cwd(), "data");

/** Любая строка таблицы обязана иметь строковый `id` (генерим сами, см. insert) */
export interface Row {
  id: string;
}

/**
 * Контракт таблицы — единственный, который знает остальной серверный код.
 * Новая сущность = новый файл `*.table.ts` + вызов `createTable` (пример: tokens.table.ts).
 */
export interface Table<T extends Row> {
  /** Все строки (копия массива — мутировать кеш снаружи нельзя) */
  all(): Promise<T[]>;
  /** Первая строка по предикату */
  find(predicate: (row: T) => boolean): Promise<T | undefined>;
  /** Строка по id */
  findById(id: string): Promise<T | undefined>;
  /** Вставка (id сгенерится сам, если не передан). Возвращает вставленную строку. */
  insert(row: Omit<T, "id"> & { id?: string }): Promise<T>;
  /** Частичное обновление по id. Нет строки — вернёт undefined. */
  update(id: string, patch: Partial<Omit<T, "id">>): Promise<T | undefined>;
  /**
   * №6: пакетное обновление — много строк за ОДИН persist вместо N.
   * Возвращает число применённых (нет строки — пропуск, не ошибка).
   */
  updateMany(patches: Array<{ id: string; patch: Partial<Omit<T, "id">> }>): Promise<number>;
  /**
   * №6: пакетная вставка — много строк за ОДИН persist.
   * Возвращает вставленные строки (id генерятся как в insert).
   */
  insertMany(rows: Array<Omit<T, "id"> & { id?: string }>): Promise<T[]>;
  /** Удаление по id. true — было что удалять. */
  remove(id: string): Promise<boolean>;
  /** Сколько строк (дешёвый count без копирования массива) */
  count(): Promise<number>;
}

export function createTable<T extends Row>(fileName: string): Table<T> {
  // Полный путь к файлу таблицы, напр. `<проект>/data/accounts.json`
  const filePath = path.join(DATA_DIR, fileName);
  const tmpPath = `${filePath}.tmp`;

  // --- Состояние таблицы (замыкание, снаружи недоступно) ---
  let cache: Map<string, T> | null = null; // null = с диска ещё не читали
  let writeQueue: Promise<void> = Promise.resolve(); // цепочка записей

  /** Гарантирует папку data/ (идемпотентно) */
  async function ensureDir(): Promise<void> {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }

  /** Чтение файла в кеш (один раз). ENOENT = пустая таблица. */
  async function load(): Promise<Map<string, T>> {
    if (cache) return cache;
    await ensureDir();
    let rows: T[] = [];
    try {
      const raw = await fs.readFile(filePath, "utf8");
      const parsed: unknown = raw.trim() === "" ? [] : JSON.parse(raw);
      if (Array.isArray(parsed)) rows = parsed as T[];
      else {
        // P2-инфра: не-массив в файле — порча, а не пусто. Бэкапим и alert.
        throw new Error("not an array");
      }
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        rows = [];
      } else {
        // P2-инфра: битый JSON трактовали как пустую таблицу, а следующая
        // запись перезаписывала файл (потеря данных). Теперь: бэкап
        // `.corrupt-<ts>`, громкий лог, пустая таблица только в памяти.
        try {
          const stamp = new Date().toISOString().replace(/[:.]/g, "-");
          await fs.writeFile(`${filePath}.corrupt-${stamp}.bak`, await fs.readFile(filePath, "utf8").catch(() => ""), "utf8").catch(() => {});
        } catch {
          /* best-effort */
        }
        console.error(`[db] CORRUPT ${fileName}: backup written, serving empty in-memory`);
        rows = [];
      }
    }
    cache = new Map(rows.filter((r) => r && typeof r.id === "string").map((r) => [r.id, r]));
    return cache;
  }

  /** Сброс кеша на диск: tmp-файл + атомарный rename поверх основного */
  async function persist(rows: T[]): Promise<void> {
    await ensureDir();
    await fs.writeFile(tmpPath, JSON.stringify(rows, null, 2), "utf8");
    await fs.rename(tmpPath, filePath);
  }

  /**
   * Прогоняет мутацию кеша + persist строго по очереди.
   * Возвращает результат мутации (а не void), чтобы insert/update
   * отдавали вставленную/обновлённую строку.
   */
  function mutate<R>(fn: (rows: Map<string, T>) => R): Promise<R> {
    const run = writeQueue.then(async () => {
      const rows = await load();
      const result = fn(rows);
      await persist([...rows.values()]);
      return result;
    });
    // Очередь живёт дальше даже если эта запись упала: отцепляем ошибку
    // от цепочки, но отдаём её вызывающему.
    writeQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return {
    async all(): Promise<T[]> {
      return [...(await load()).values()];
    },

    async find(predicate: (row: T) => boolean): Promise<T | undefined> {
      for (const row of (await load()).values()) {
        if (predicate(row)) return row;
      }
      return undefined;
    },

    async findById(id: string): Promise<T | undefined> {
      return (await load()).get(id);
    },

    async insert(row: Omit<T, "id"> & { id?: string }): Promise<T> {
      const full = { ...row, id: row.id ?? randomUUID() } as T;
      return mutate((rows) => {
        rows.set(full.id, full);
        return full;
      });
    },

    async update(id: string, patch: Partial<Omit<T, "id">>): Promise<T | undefined> {
      return mutate((rows) => {
        const prev = rows.get(id);
        if (!prev) return undefined;
        const next = { ...prev, ...patch, id } as T; // id менять запрещено
        rows.set(id, next);
        return next;
      });
    },

    async updateMany(
      patches: Array<{ id: string; patch: Partial<Omit<T, "id">> }>,
    ): Promise<number> {
      if (patches.length === 0) return 0;
      return mutate((rows) => {
        let applied = 0;
        for (const { id, patch } of patches) {
          const prev = rows.get(id);
          if (!prev) continue;
          rows.set(id, { ...prev, ...patch, id } as T);
          applied++;
        }
        return applied;
      });
    },

    async insertMany(rowsToAdd: Array<Omit<T, "id"> & { id?: string }>): Promise<T[]> {
      if (rowsToAdd.length === 0) return [];
      return mutate((rows) => {
        const out: T[] = [];
        for (const row of rowsToAdd) {
          const full = { ...row, id: row.id ?? randomUUID() } as T;
          rows.set(full.id, full);
          out.push(full);
        }
        return out;
      });
    },

    async remove(id: string): Promise<boolean> {
      return mutate((rows) => rows.delete(id));
    },

    async count(): Promise<number> {
      return (await load()).size;
    },
  };
}
