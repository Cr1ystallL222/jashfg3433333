/**
 * HTTP-клиент для будущего бэкенда.
 *
 * Сейчас все данные — моки (см. entities/collection/mocks.ts), но ВСЕ запросы
 * должны идти через этот клиент, чтобы потом заменить baseURL
 * и не переписывать фичи.
 *
 * Контракт:
 * - GET → `api<T>(path)` возвращает распарсенный JSON.
 * - Ошибки бросают `ApiError` с `status` — их ловит UI (try/catch).
 */

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });

  if (!res.ok) {
    throw new ApiError(res.status, `API ${res.status}: ${path}`);
  }
  return (await res.json()) as T;
}
