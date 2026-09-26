/**
 * Провайдер языка + хук `useLanguage()`.
 *
 * Как пользоваться в любом клиентском компоненте:
 * ```tsx
 * const { lang, setLang, t, dict } = useLanguage();
 * t("hero.find");                    // "Найти" / "Знайти" / ...
 * t("collections.found", { count }); // "Найдено: 12"
 * dict.footer.marketLinks;            // массивы — напрямую из словаря
 * ```
 *
 * ОТКУДА БЕРЁТСЯ ЯЗЫК (важно: тут фикс вспышки RU при перезагрузке):
 * - Единственный источник правды — cookie `opensea-lang`.
 * - Сервер (layout) читает её ДО отрисовки и отдаёт `initialLang` сюда:
 *   и SSR-HTML, и первый клиентский рендер — сразу на языке юзера.
 *   Никакого "сначала RU, потом перерисовка" больше нет.
 * - `setLang` пишет ту же cookie (год жизни) — следующая перезагрузка
 *   и все серверные рендеры увидят выбор. localStorage не используем,
 *   чтобы не плодить два расходящихся источника.
 * - Тег `<html lang>` сервер ставит сразу правильный, клиент обновляет при смене.
 *
 * - Нет ключа в текущем языке → fallback на RU → сам ключ (UI не падает).
 * - Серверные компоненты переводов не имеют: текст живёт в клиентских
 *   виджетах/фичах, страницы остаются серверными (SEO + metadata).
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  dictionaries,
  LANG_COOKIE,
  ru,
  type Dictionary,
  type Lang,
} from "./dictionaries";

type Vars = Record<string, string | number>;

/** Достаёт строку из словаря по пути "a.b.c" (или undefined) */
function lookup(dict: Dictionary, key: string): string | undefined {
  let cur: unknown = dict;
  for (const part of key.split(".")) {
    if (cur !== null && typeof cur === "object" && part in cur) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

interface LanguageState {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Перевод по ключу с подстановками `{name}` */
  t: (key: string, vars?: Vars) => string;
  /** Весь словарь текущего языка (для массивов и сложных мест) */
  dict: Dictionary;
}

const Ctx = createContext<LanguageState | null>(null);

export function LanguageProvider({
  children,
  initialLang,
}: {
  children: ReactNode;
  /** Язык из cookie, прочитанный сервером (defaultLayout). Без него — RU. */
  initialLang?: Lang;
}) {
  // Стартуем СРАЗУ с серверного значения — первый рендер уже правильный,
  // вспышки русского при перезагрузке нет.
  const [lang, setLangState] = useState<Lang>(initialLang ?? "RU");

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      // Cookie на год: переживает перезагрузки, видна и серверу, и клиенту
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      /* cookie недоступны — язык просто не сохранится */
    }
  }, []);

  // Держим <html lang> в актуальном состоянии при переключении
  // (начальное значение сервер уже поставил в layout).
  useEffect(() => {
    document.documentElement.lang = lang.toLowerCase();
  }, [lang]);

  const t = useCallback(
    (key: string, vars?: Vars): string => {
      const hit = lookup(dictionaries[lang], key) ?? lookup(ru, key) ?? key;
      if (!vars) return hit;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
        hit,
      );
    },
    [lang],
  );

  const value = useMemo<LanguageState>(
    () => ({ lang, setLang, t, dict: dictionaries[lang] }),
    [lang, setLang, t],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLanguage(): LanguageState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useLanguage must be used inside <LanguageProvider>");
  return ctx;
}
