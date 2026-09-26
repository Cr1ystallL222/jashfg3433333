/**
 * Провайдер темы (dark / light) + хук `useTheme()`.
 *
 * ```tsx
 * const { theme, toggle, setTheme, setAutoTheme } = useTheme();
 * ```
 *
 * ОТКУДА БЕРЁТСЯ ТЕМА (без вспышки при перезагрузке):
 * - Сервер (layout) читает cookie ДО отрисовки: класс `dark`/`light` на <html>
 *   и `initialTheme` сюда — первый рендер уже правильный. Новичкам без куки
 *   сервер подставляет дефолт админа (см. server/appearance.ts).
 * - Цвета — CSS-переменные: тёмные в `:root`, светлые в `html.light`
 *   (shared/styles/tokens.css). Компоненты используют ТОЛЬКО var(--...).
 *
 * РУЧНОЕ vs АВТО (важно для автотемы по времени):
 * - `toggle`/`setTheme` — РУЧНОЙ выбор юзера: пишет куку темы + флаг
 *   `opensea-theme-manual=1`. После этого автотема его никогда не трогает.
 * - `setAutoTheme` — назначение от автотемы: меняет только state + класс,
 *   куки НЕ пишет (следов не оставляет, каждый визит пересчитывается).
 *   Если флаг ручного выбора уже стоит — молча ничего не делает.
 * - На маунте: флага нет — чистим легаси-куку темы без флага (писалась
 *   старым провайдером при каждом маунте и только мешает), дальше рулит
 *   дефолт админа + автотема. Флаг есть — куку не трогаем.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { THEME_COOKIE, THEME_MANUAL_COOKIE, type Theme } from "./theme";
import { deleteCookie, readCookie, writeCookie } from "@/shared/lib/cookies";

interface ThemeState {
  theme: Theme;
  /** Ручное переключение (тумблер/сайдбар) — ставит manual-флаг */
  toggle: () => void;
  /** Ручная установка — ставит manual-флаг */
  setTheme: (theme: Theme) => void;
  /** Назначение от автотемы — без флага и без куки, флаг уважаем */
  setAutoTheme: (theme: Theme) => void;
}

const Ctx = createContext<ThemeState | null>(null);

function applyClass(theme: Theme): void {
  try {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme !== "light");
  } catch {
    /* DOM недоступен (SSR) — класс уже поставил сервер */
  }
}

/** Юзер хоть раз выбирал тему сам? (флаг-кука — единственный надёжный сигнал) */
function hasManualFlag(): boolean {
  return readCookie(THEME_MANUAL_COOKIE) === "1";
}

export function ThemeProvider({
  children,
  initialTheme,
}: {
  children: ReactNode;
  /** Тема, уже резолвленная сервером (кука → дефолт админа). Без неё — dark. */
  initialTheme?: Theme;
}) {
  // Стартуем СРАЗУ с серверного значения — вспышки чужой темы нет.
  const [theme, setThemeState] = useState<Theme>(initialTheme ?? "dark");
  // Кеш флага (кеш, не истина: истина — в куке, её проверяет и setAutoTheme)
  const manualRef = useRef(false);

  // Маунт: фиксируем флаг + чистим легаси-куку без флага + ровняем класс.
  useEffect(() => {
    manualRef.current = hasManualFlag();
    if (!manualRef.current) deleteCookie(THEME_COOKIE);
    applyClass(theme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Класс всегда повторяет state (ручные setters тоже ставят его сразу,
  // эффект — страховка от рассинхрона).
  useEffect(() => {
    applyClass(theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    manualRef.current = true;
    setThemeState(next);
    writeCookie(THEME_COOKIE, next);
    writeCookie(THEME_MANUAL_COOKIE, "1");
    applyClass(next);
  }, []);

  const toggle = useCallback(() => {
    // next вычисляем из DOM-класса, а не из замыкания: тумблеров два
    // (шторка + сайдбар), замыкание может отставать при быстрых кликах.
    const next: Theme =
      typeof document !== "undefined" &&
      document.documentElement.classList.contains("light")
        ? "dark"
        : "light";
    manualRef.current = true;
    setThemeState(next);
    writeCookie(THEME_COOKIE, next);
    writeCookie(THEME_MANUAL_COOKIE, "1");
    applyClass(next);
  }, []);

  const setAutoTheme = useCallback((next: Theme) => {
    // Ручной выбор священен: проверяем и кеш, и живую куку
    // (эффект AutoTheme может сработать раньше маунт-эффекта провайдера).
    if (manualRef.current || hasManualFlag()) return;
    setThemeState((prev) => (prev === next ? prev : next));
  }, []);

  const value = useMemo(
    () => ({ theme, toggle, setTheme, setAutoTheme }),
    [theme, toggle, setTheme, setAutoTheme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
