/**
 * Хеширование паролей на встроенном `node:crypto` (scrypt) — без новых зависимостей.
 *
 * ПОЧЕМУ SCRYPT, А НЕ SHA/MD5:
 * - SHA считается миллиарды раз в секунду на GPU — брутфорс украденной базы
 *   займёт минуты. scrypt memory-hard: требует много памяти на попытку,
 *   массовый перебор экономически бессмысленен.
 * - Параметры N=16384, r=8, p=1, ключ 64 байта — классика OWASP для логинов
 *   (~100мс на хеш: незаметно юзеру, дорого боту).
 *
 * ФОРМАТ ХРАНЕНИЯ (одна строка, всё нужное внутри):
 *   "v1$<N>$<r>$<p>$<saltHex>$<hashHex>"
 * Параметры лежат РЯДОМ с хешем, поэтому их можно крутить вверх новыми
 * пользователями без миграции старых (verify читает параметры из строки).
 *
 * СРАВНЕНИЕ — через `timingSafeEqual`, чтобы время ответа не выдавало,
 * насколько совпал пароль (защита от timing-атак).
 */
import "server-only";

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Параметры сложности (см. комментарий выше)
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;
const SALT_LEN = 16;

/**
 * Промис-обёртка над callback-scrypt ( autocurry через promisify здесь
 * не подходит — у перегруженных типов теряется options-аргумент).
 */
function scryptAsync(
  password: string,
  salt: Buffer,
  keyLen: number,
  opts: { N: number; r: number; p: number } = { N, r: R, p: P },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLen, opts, (err, derived) => {
      if (err) reject(err);
      else resolve(derived as Buffer);
    });
  });
}

/** Соль + scrypt → строка для колонки `passHash` */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const hash = await scryptAsync(password, salt, KEY_LEN);
  return ["v1", N, R, P, salt.toString("hex"), hash.toString("hex")].join("$");
}

/**
 * Проверка пароля против хранимой строки.
 * ЛЮБАЯ аномалия (битый формат, не та длина) = false, а не исключение:
 * вход просто не состоится, сервер не упадёт.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [version, n, r, p, saltHex, hashHex] = stored.split("$");
    if (version !== "v1" || !saltHex || !hashHex) return false;

    const hash = await scryptAsync(
      password,
      Buffer.from(saltHex, "hex"),
      Buffer.from(hashHex, "hex").length,
      // Параметры читаем из самой строки — старые хеши переживут смену N/r/p
      { N: Number(n), r: Number(r), p: Number(p) },
    );

    const expected = Buffer.from(hashHex, "hex");
    // timingSafeEqual требует равной длины — иначе бросает, ловим выше
    return hash.length === expected.length && timingSafeEqual(hash, expected);
  } catch {
    return false;
  }
}
