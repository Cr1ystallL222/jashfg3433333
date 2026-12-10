/**
 * Таблица АККАУНТОВ → файл `data/accounts.json`.
 *
 * СТРОКА:
 * - `login` — как ввёл пользователь (для показа), `loginLower` — для
 *   поиска/уникальности (логины case-insensitive: "Mike" == "mike").
 * - `email` — null, если не указывали (вход тогда только по логину);
 *   `emailLower` — аналогично для уникальности (только для не-null).
 * - `passHash` — НЕ пароль, а его scrypt-хеш (см. server/auth/password.ts).
 *   Сырых паролей в БД нет и быть не должно.
 * - `createdAt` — ISO-дата регистрации (сортировки/аудит).
 *
 * ДОСТУП: только через методы движка (find/insert/...) — SQL-подобных
 * запросов тут нет, предикаты пишутся кодом в репозиторных местах
 * (API-роуты), индексы не нужны до ~100k строк.
 */
import "server-only";

import { createTable, type Table } from "./engine";

export interface AccountRow {
  id: string;
  login: string;
  loginLower: string;
  email: string | null;
  emailLower: string | null;
  passHash: string;
  createdAt: string;
  /**
   * Как создан аккаунт (для статистики админки: Google vs логин+пароль).
   * Опционально: у аккаунтов до введения поля — undefined («Неизвестно»),
   * додумывать нельзя (у гугловых лежит случайный хеш — неотличимы).
   * Добивается при следующем входе соответствующим способом.
   */
  provider?: AuthProvider;
  /**
   * Страна по IP (ISO 3166-1 alpha-2 в верхнем регистре, напр. "RU").
   * Пишется при регистрации, добивается при входе, если пусто.
   * null/undefined — определить не удалось (локалка, VPN без заголовков).
   */
  country?: string | null;
  /**
   * Последняя тема, о которой доложил клиент (PUT /api/profile/theme).
   * null/undefined — юзер ещё не заходил после введения учёта (гости
   * вообще не считаются — им некуда писать).
   */
  theme?: "dark" | "light" | null;
  /**
   * Приватная заметка админа о клиенте (напоминалка себе, до 500 символов).
   * ВАЖНО: наружу отдаём ТОЛЬКО в admin/clients — в toPublicUser её нет
   * (клиент свою заметку видеть не должен, /api/auth/me её не возвращает).
   */
  note?: string;
  /** Закреплён в админском списке (всегда первый). */
  pinned?: boolean;
  /**
   * Заблокирован админом: вход запрещён (login/google отвечают BANNED),
   * при бане все сессии режутся (см. PATCH /api/admin/clients).
   */
  banned?: boolean;
  /**
   * Личные лимиты клиента в ЦЕНТАХ (админка → управление → Мин. деп/выв).
   * 0/undefined — без лимита. Проверяются в depositFunds/withdrawFunds:
   * операция меньше лимита отклоняется как INVALID_AMOUNT.
   */
  minDepositCents?: number;
  minWithdrawCents?: number;
  /**
   * Баланс в ЦЕНТАХ (целое число — копейки не уплывают, см. ledger.table.ts).
   * Опционально: аккаунты, созданные до введения баланса, добирают
   * значение лениво через ensureAccountExtras() в server/profile.ts.
   */
  balanceCents?: number;
  /**
   * Код клиента (6 цифр, как "460122" в оригинале) — для поддержки.
   * Генерируется лениво там же, уникальность проверяется по таблице.
   */
  clientCode?: string;
  /**
   * Профиль (редактируется в Settings → Profile, PATCH /api/profile).
   * Опциональны: старые аккаунты живут без них, фронт показывает пустоту.
   */
  bio?: string;
  url?: string;
  /**
   * Кастомные картинки профиля (Settings → Profile, POST /api/profile/avatar|banner).
   * Храним как data:URL base64 (поддерживает png/jpg/gif/webp, лимит ~2MB).
   * Если пусто — фронт генерит пиксельный аватар/баннер по ID (детерминированно,
   * один аккаунт = один рисунок навсегда, смена логина не меняет картинку).
   */
  avatarImage?: string;
  bannerImage?: string;
  /**
   * P0-2: роль админа — ЯВНЫЙ флаг, а не совпадение email.
   * Регистрация с произвольной почтой без подтверждения НЕ даёт прав:
   * новый аккаунт всегда `isAdmin=false`. Промот — только вручную
   * (скрипт/админка по уже проверенной личности) или через
   * подтверждённый Google-вход владельца (см. server/auth/admin.ts).
   */
  isAdmin?: boolean;
  /**
   * Подтверждено ли владение почтой (только Google с email_verified).
   * Парольная регистрация ставит false — строка из формы не доказательство.
   */
  emailVerified?: boolean;
  /** Google subject для привязки (защита от подмены почты). */
  googleSub?: string;
}

/** Синглтон таблицы: один файл — один инстанс на весь процесс */
export const accountsTable: Table<AccountRow> = createTable<AccountRow>("accounts.json");

/** Способ создания аккаунта (статистика админки) */
export type AuthProvider = "password" | "google";

/** Публичный вид аккаунта (без хеша!) — то, что отдаём клиенту */
export interface PublicUser {
  id: string;
  login: string;
  email: string | null;
  /** Профиль: пустые строки, если юзер ещё ничего не заполнял */
  bio: string;
  url: string;
  /** Кастомные картинки: data:URL или пусто (тогда пиксельный identicon по ID) */
  avatarImage: string | null;
  bannerImage: string | null;
  /** Свой флаг бана юзер вправе знать (баннер в шапке) */
  banned: boolean;
}

/** Срезает секретные поля перед отправкой наружу. Вызывать ВСЕГДА. */
export function toPublicUser(row: AccountRow): PublicUser {
  return {
    id: row.id,
    login: row.login,
    email: row.email,
    bio: row.bio ?? "",
    url: row.url ?? "",
    avatarImage: row.avatarImage ?? null,
    bannerImage: row.bannerImage ?? null,
    banned: row.banned === true,
  };
}
