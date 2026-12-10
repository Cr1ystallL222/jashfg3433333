/**
 * Внешний вид «для новичков»: дефолты от админа + кто их видит.
 *
 * ПРАВИЛА (что просил админ):
 * 1. Дефолтная тема — новички без своей куки темы видят её сразу (SSR).
 * 2. Автотема по времени — только тем, кто НИ РАЗУ не переключал тему сам
 *    (нет куки `opensea-theme-manual=1`). Час берётся из `new Date()`
 *    на клиенте — т.е. автоматически в часовом поясе гостя.
 * 3. Дефолтный акцент — новичкам без своей куки акцента; кто ставил свой —
 *    остаётся при своём (маркер `opensea-accent-manual=1`).
 * 4. Дефолтный язык — новички без своей куки языка.
 *
 * МИГРАЦИЯ ЛЕГАСИ-КУК (важно, читать перед правками):
 * - Раньше провайдеры писали куку темы/акцента при КАЖДОМ маунте, даже если
 *   юзер ничего не трогал. Поэтому «кука есть» ≠ «юзер выбирал».
 * - Считаем ручным выбором: флаг `...-manual=1` ИЛИ кука со значением,
 *   отличным от заводского (FACTORY_*). Кука с заводским значением без флага —
 *   это нетронутый дефолт, её игнорируем (сервер) и чистим (клиент).
 * - Разовый краевой случай: кто до переезда переключал тему туда-обратно
 *   и остался на заводской — посчитается «не трогавшим». Приемлемо:
 *   он всё равно видит заводскую, а дальше любой его клик ставит флаг.
 */
import "server-only";

import {
  appearanceTable,
  APPEARANCE_ID,
  type AppearanceRow,
} from "./db/appearance.table";
import { FACTORY_ACCENT } from "@/shared/accent/accent";
import { FACTORY_THEME, isTheme, type Theme } from "@/shared/theme/theme";
import { isLang, type Lang } from "@/shared/i18n/dictionaries";
import { isCurrency, type Currency } from "@/shared/config/currencies";

/** Абсолютный потолок денежной операции в центах (источник истины — здесь, profile.ts импортирует) */
export const MAX_MONEY_CENTS = 1_000_000_000;

/** Режимы логирования сервера (админка → Настройки) */
export type LogMode = "basic" | "advanced" | "extended";

function isLogMode(value: unknown): value is LogMode {
  return value === "basic" || value === "advanced" || value === "extended";
}

/** Дефолты внешнего вида — то, что видят новички «из коробки» */
export interface SiteAppearance {
  defaultTheme: Theme;
  autoThemeEnabled: boolean;
  dayStart: number;
  dayEnd: number;
  defaultAccent: string;
  defaultLang: Lang;
  /** Liquid Glass шапки. Глобально для всех, не только новичков. */
  glassHeader: boolean;
  /** Сколько пишет серверный лог (см. server/log.ts) */
  logging: LogMode;
  /** Глобальные лимиты одной операции в центах (0 мин = нет, 0 макс = потолок) */
  minDepositCents: number;
  maxDepositCents: number;
  minWithdrawCents: number;
  maxWithdrawCents: number;
  /** Валюта подписей сумм в админке */
  defaultCurrency: Currency;
  /** Сторож несохранённого (админка → Настройки) */
  unsavedGuard: boolean;
  /** Звук уведомлений для всех */
  notifySound: boolean;
  /** Дублирование лога в Discord */
  discordLogging: boolean;
  discordWebhook: string;
  /** Сайдбар: белый текст */
  sidebarTextWhite: boolean;
  /** Сайдбар: вес шрифта */
  sidebarFontWeight: 400 | 450 | 500;
}

export function defaultAppearance(): SiteAppearance {
  return {
    defaultTheme: "dark",
    autoThemeEnabled: false,
    dayStart: 7,
    dayEnd: 19,
    defaultAccent: FACTORY_ACCENT,
    defaultLang: "RU",
    glassHeader: true,
    logging: "basic",
    minDepositCents: 0,
    maxDepositCents: MAX_MONEY_CENTS,
    minWithdrawCents: 0,
    maxWithdrawCents: MAX_MONEY_CENTS,
    defaultCurrency: "RUB",
    unsavedGuard: true,
    notifySound: true,
    discordLogging: false,
    discordWebhook: "",
    sidebarTextWhite: true,
    sidebarFontWeight: 450,
  };
}

/** Строгий hex "#rrggbb" (имена вроде "blue" не принимаем — только цвет) */
function asHex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(v) ? v : undefined;
}

function asHour(value: unknown): number | undefined {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 23 ? n : undefined;
}

/** Центы лимита: целое ≥ 0 (за испорченным JSON не падаем) */
function asLimitCents(value: unknown, fallback: number): number {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0) return fallback;
  return n;
}

/** Webhook Discord-канала (пусто — не настроен) */
function asWebhook(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (v === "") return "";
  return /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\S+$/.test(v) ? v : undefined;
}

/**
 * Чинит сырую строку из JSON: битые/отсутствующие поля заменяет дефолтами.
 * Рукописная правка `data/appearance.json` сайт не роняет.
 */
export function normalizeAppearance(raw: unknown): SiteAppearance {
  const base = defaultAppearance();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<AppearanceRow>;
  const dayStart = asHour(r.dayStart) ?? base.dayStart;
  let dayEnd = asHour(r.dayEnd) ?? base.dayEnd;
  if (dayEnd === dayStart) dayEnd = base.dayEnd; // вырожденный интервал — чиним молча
  // Лимиты: 0 макс = потолок системы; мин выше макса — прижимаем молча
  const maxDepositCents = asLimitCents(r.maxDepositCents, base.maxDepositCents) || MAX_MONEY_CENTS;
  const maxWithdrawCents = asLimitCents(r.maxWithdrawCents, base.maxWithdrawCents) || MAX_MONEY_CENTS;
  return {
    defaultTheme: isTheme(r.defaultTheme) ? r.defaultTheme : base.defaultTheme,
    autoThemeEnabled: typeof r.autoThemeEnabled === "boolean" ? r.autoThemeEnabled : base.autoThemeEnabled,
    dayStart,
    dayEnd,
    defaultAccent: asHex(r.defaultAccent) ?? base.defaultAccent,
    defaultLang: isLang(r.defaultLang) ? r.defaultLang : base.defaultLang,
    glassHeader: typeof r.glassHeader === "boolean" ? r.glassHeader : base.glassHeader,
    logging: isLogMode(r.logging) ? r.logging : base.logging,
    minDepositCents: Math.min(asLimitCents(r.minDepositCents, base.minDepositCents), maxDepositCents),
    maxDepositCents,
    minWithdrawCents: Math.min(asLimitCents(r.minWithdrawCents, base.minWithdrawCents), maxWithdrawCents),
    maxWithdrawCents,
    defaultCurrency: isCurrency(r.defaultCurrency) ? r.defaultCurrency : base.defaultCurrency,
    unsavedGuard: typeof r.unsavedGuard === "boolean" ? r.unsavedGuard : base.unsavedGuard,
    notifySound: typeof r.notifySound === "boolean" ? r.notifySound : base.notifySound,
    discordLogging: typeof r.discordLogging === "boolean" ? r.discordLogging : base.discordLogging,
    discordWebhook: asWebhook(r.discordWebhook) ?? base.discordWebhook,
    sidebarTextWhite: typeof r.sidebarTextWhite === "boolean" ? r.sidebarTextWhite : base.sidebarTextWhite,
    sidebarFontWeight: r.sidebarFontWeight === 400 || r.sidebarFontWeight === 450 || r.sidebarFontWeight === 500 ? r.sidebarFontWeight : base.sidebarFontWeight,
  };
}

/**
 * Дефолты для SSR: файл может отсутствовать — тогда заводские.
 * P2-8: таблица уже в памяти engine (дискового чтения нет), но частые
 * вызовы за один запрос (layout+роуты+лог) мемоизируем на 5с, чтобы не
 * дёргать normalize. Смена темы админом видна максимум через 5с — ок.
 * Личный HTML при этом НЕ кешируем (layout персонализирован cookie/сессией).
 */
let appearanceMemo: { at: number; value: SiteAppearance } | null = null;
const APPEARANCE_MEMO_MS = 5_000;

export async function getSiteAppearance(): Promise<SiteAppearance> {
  const now = Date.now();
  if (appearanceMemo && now - appearanceMemo.at < APPEARANCE_MEMO_MS) return appearanceMemo.value;
  try {
    const value = normalizeAppearance(await appearanceTable.findById(APPEARANCE_ID));
    appearanceMemo = { at: now, value };
    return value;
  } catch {
    return defaultAppearance();
  }
}

/** Инвалидация мемоизации после PUT (админка видит сразу). */
export function invalidateAppearanceMemo(): void {
  appearanceMemo = null;
}

/** Какую тему рисовать на сервере (куки уже прочитаны в layout) */
export function resolveTheme(opts: {
  themeCookie?: string;
  manual: boolean;
  siteDefault: Theme;
}): Theme {
  const { themeCookie, manual, siteDefault } = opts;
  const cookieValid = isTheme(themeCookie) ? themeCookie : undefined;
  // Ручной выбор: флаг ИЛИ не-заводское значение из эпохи до флагов
  const wasManual = manual || (cookieValid !== undefined && cookieValid !== FACTORY_THEME);
  if (wasManual && cookieValid) return cookieValid;
  return isTheme(siteDefault) ? siteDefault : FACTORY_THEME;
}

/** Какой акцент рисовать на сервере */
export function resolveAccent(opts: {
  accentCookie?: string;
  manual: boolean;
  siteDefault: string;
}): string {
  const { accentCookie, manual, siteDefault } = opts;
  const cookieHex = asHex(accentCookie);
  const fallback = asHex(siteDefault) ?? FACTORY_ACCENT;
  const wasManual = manual || (cookieHex !== undefined && cookieHex !== FACTORY_ACCENT);
  if (wasManual && cookieHex) return cookieHex;
  return fallback;
}

/** Какой язык рисовать на сервере (без флагов: кука есть — значит выбор) */
export function resolveLang(opts: { langCookie?: string; siteDefault: Lang }): Lang {
  const { langCookie, siteDefault } = opts;
  if (isLang(langCookie)) return langCookie;
  return isLang(siteDefault) ? siteDefault : "RU";
}

/** Коды ошибок PUT (фронт маппит в словарь, тексты на сервере запрещены) */
export type AppearanceErrorCode =
  | "REQUIRED"
  | "INVALID_THEME"
  | "INVALID_AUTO"
  | "INVALID_HOURS"
  | "INVALID_ACCENT"
  | "INVALID_LANG"
  | "INVALID_GLASS"
  | "INVALID_LOGGING"
  | "INVALID_LIMITS"
  | "INVALID_CURRENCY"
  | "INVALID_GUARD"
  | "INVALID_SOUND"
  | "INVALID_DISCORD"
  | "INVALID_SIDEBAR"
  | "INTERNAL";

/** Строгая проверка тела PUT: либо чистые настройки, либо код ошибки */
export function validateAppearanceInput(
  body: unknown,
): { ok: true; value: SiteAppearance } | { ok: false; code: AppearanceErrorCode } {
  if (!body || typeof body !== "object") return { ok: false, code: "REQUIRED" };
  const b = body as Record<string, unknown>;
  if (!isTheme(b.defaultTheme)) return { ok: false, code: "INVALID_THEME" };
  if (typeof b.autoThemeEnabled !== "boolean") return { ok: false, code: "INVALID_AUTO" };
  const dayStart = asHour(b.dayStart);
  const dayEnd = asHour(b.dayEnd);
  if (dayStart === undefined || dayEnd === undefined || dayStart === dayEnd) {
    return { ok: false, code: "INVALID_HOURS" };
  }
  const defaultAccent = asHex(b.defaultAccent);
  if (!defaultAccent) return { ok: false, code: "INVALID_ACCENT" };
  if (!isLang(b.defaultLang)) return { ok: false, code: "INVALID_LANG" };
  if (typeof b.glassHeader !== "boolean") return { ok: false, code: "INVALID_GLASS" };
  if (!isLogMode(b.logging)) return { ok: false, code: "INVALID_LOGGING" };
  if (!isCurrency(b.defaultCurrency)) return { ok: false, code: "INVALID_CURRENCY" };
  if (typeof b.unsavedGuard !== "boolean") return { ok: false, code: "INVALID_GUARD" };
  if (typeof b.notifySound !== "boolean") return { ok: false, code: "INVALID_SOUND" };
  if (typeof b.discordLogging !== "boolean") return { ok: false, code: "INVALID_DISCORD" };
  if (asWebhook(b.discordWebhook) === undefined) return { ok: false, code: "INVALID_DISCORD" };
  if (typeof b.sidebarTextWhite !== "boolean") return { ok: false, code: "INVALID_SIDEBAR" };
  if (b.sidebarFontWeight !== 400 && b.sidebarFontWeight !== 450 && b.sidebarFontWeight !== 500) return { ok: false, code: "INVALID_SIDEBAR" };
  // Лимиты парами мин/макс: целые ≥ 0, мин не выше макса (0 макс = потолок)
  const limits = (
    minRaw: unknown,
    maxRaw: unknown,
  ): { ok: true; min: number; max: number } | { ok: false; code: AppearanceErrorCode } => {
    const min = asLimitCents(minRaw, -1);
    let max = asLimitCents(maxRaw, -1);
    if (min < 0 || max < 0) return { ok: false, code: "INVALID_LIMITS" };
    if (max === 0) max = MAX_MONEY_CENTS;
    if (max > MAX_MONEY_CENTS || min > max) return { ok: false, code: "INVALID_LIMITS" };
    return { ok: true, min, max };
  };
  const dep = limits(b.minDepositCents, b.maxDepositCents);
  if (!dep.ok) return dep;
  const wd = limits(b.minWithdrawCents, b.maxWithdrawCents);
  if (!wd.ok) return wd;
  return {
    ok: true,
    value: {
      defaultTheme: b.defaultTheme,
      autoThemeEnabled: b.autoThemeEnabled,
      dayStart,
      dayEnd,
      defaultAccent,
      defaultLang: b.defaultLang,
      glassHeader: b.glassHeader,
      logging: b.logging,
      minDepositCents: dep.min,
      maxDepositCents: dep.max,
      minWithdrawCents: wd.min,
      maxWithdrawCents: wd.max,
      defaultCurrency: b.defaultCurrency,
      unsavedGuard: b.unsavedGuard,
      notifySound: b.notifySound,
      discordLogging: b.discordLogging,
      discordWebhook: (b.discordWebhook as string).trim(),
      sidebarTextWhite: b.sidebarTextWhite as boolean,
      sidebarFontWeight: b.sidebarFontWeight as 400 | 450 | 500,
    },
  };
}
