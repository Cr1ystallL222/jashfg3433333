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
import { THEME_COOKIE, THEME_MANUAL_COOKIE, THEME_SYSTEM_COOKIE, type Theme } from "./theme";
import { deleteCookie, readCookie, writeCookie } from "@/shared/lib/cookies";

/** Режим темы: manual — светлая/тёмная выбраны руками, system — следуем за ОС */
export type ThemeMode = "manual" | "system";

interface ThemeState {
  theme: Theme;
  /** Текущий режим (для подсветки активной кнопки: солнце/луна/половинка) */
  mode: ThemeMode;
  /** Ручное переключение (тумблер/сайдбар) — ставит manual-флаг */
  toggle: () => void;
  /** Ручная установка — ставит manual-флаг */
  setTheme: (theme: Theme) => void;
  /** Системная тема — следовать за ОС (третья кнопка-половинка) */
  setSystemTheme: () => void;
  /** Назначение от автотемы — без куки и флага, ручной и системный режимы уважаем */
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

/**
 * Плавная смена темы: вешаем `theme-fade` на <html> на ~450мс —
 * CSS (см. globals.css) на это время включает transition цветов.
 * Без этого CSS-переменные меняются мгновенно и тема «щёлкает».
 */
let fadeTimer: number | null = null;

function animateSwitch(): void {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("theme-fade");
    if (fadeTimer !== null) window.clearTimeout(fadeTimer);
    fadeTimer = window.setTimeout(() => {
      document.documentElement.classList.remove("theme-fade");
      fadeTimer = null;
    }, 280);
  } catch {
    /* DOM недоступен — просто переключаем без анимации */
  }
}

/** Юзер хоть раз выбирал тему сам? (флаг-кука — единственный надёжный сигнал) */
function hasManualFlag(): boolean {
  return readCookie(THEME_MANUAL_COOKIE) === "1";
}

/** Включена ли системная тема (следовать за ОС)? */
function hasSystemFlag(): boolean {
  return readCookie(THEME_SYSTEM_COOKIE) === "1";
}

/** Тема из настроек ОС. Ошибка/SSR — тёмная. */
function osTheme(): Theme {
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } catch {
    return "dark";
  }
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
  const [mode, setModeState] = useState<ThemeMode>("manual");
  // Кеш флага (кеш, не истина: истина — в куке, её проверяет и setAutoTheme)
  const manualRef = useRef(false);

  // Маунт: системный режим — сразу тема ОС (инлайн-скрипт в layout уже
  // поставил класс до кадра, здесь ровняем state). Иначе как раньше.
  useEffect(() => {
    manualRef.current = hasManualFlag();
    if (hasSystemFlag()) {
      setModeState("system");
      const sys = osTheme();
      setThemeState(sys);
      applyClass(sys);
    } else {
      if (!manualRef.current) deleteCookie(THEME_COOKIE);
      applyClass(theme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Класс всегда повторяет state (ручные setters тоже ставят его сразу,
  // эффект — страховка от рассинхрона).
  useEffect(() => {
    applyClass(theme);
  }, [theme]);

  // Системный режим: следим за ОС наживую (смена темы в Windows/macOS —
  // сайт перекрасится сам, куки темы не пишем).
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      const next: Theme = mq.matches ? "light" : "dark";
      animateSwitch();
      setThemeState(next);
      applyClass(next);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [mode]);

  const setTheme = useCallback((next: Theme) => {
    manualRef.current = true;
    setModeState("manual");
    deleteCookie(THEME_SYSTEM_COOKIE);
    setThemeState(next);
    writeCookie(THEME_COOKIE, next);
    writeCookie(THEME_MANUAL_COOKIE, "1");
    animateSwitch();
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
    setModeState("manual");
    deleteCookie(THEME_SYSTEM_COOKIE);
    setThemeState(next);
    writeCookie(THEME_COOKIE, next);
    writeCookie(THEME_MANUAL_COOKIE, "1");
    animateSwitch();
    applyClass(next);
  }, []);

  const setSystemTheme = useCallback(() => {
    manualRef.current = false;
    setModeState("system");
    writeCookie(THEME_SYSTEM_COOKIE, "1");
    deleteCookie(THEME_COOKIE);
    deleteCookie(THEME_MANUAL_COOKIE);
    const next = osTheme();
    animateSwitch();
    setThemeState(next);
    applyClass(next);
  }, []);

  const setAutoTheme = useCallback((next: Theme) => {
    // Ручной и системный выборы священны: проверяем и кеш, и живые куки
    // (эффект AutoTheme может сработать раньше маунт-эффекта провайдера).
    if (manualRef.current || hasManualFlag() || hasSystemFlag()) return;
    setThemeState((prev) => (prev === next ? prev : next));
  }, []);

  const value = useMemo(
    () => ({ theme, mode, toggle, setTheme, setSystemTheme, setAutoTheme }),
    [theme, mode, toggle, setTheme, setSystemTheme, setAutoTheme],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
