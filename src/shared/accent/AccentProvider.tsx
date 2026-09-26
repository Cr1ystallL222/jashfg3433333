/**
 * Провайдер акцента + хук `useAccent()`.
 *
 * ```tsx
 * const { accent, setAccent } = useAccent(); // "#rrggbb"
 * ```
 *
 * ОТКУДА БЕРЁТСЯ АКЦЕНТ:
 * - Сервер (layout) резолвит стартовый цвет ДО отрисовки: кука юзера
 *   (если он ставил свой) → иначе дефолт админа (см. server/appearance.ts).
 *   CSS-переменные --accent / --hover / --soft сервер ставит на <html> сразу.
 *
 * РУЧНОЕ vs ДЕФОЛТ:
 * - `setAccent` — ручной выбор: пишет куку цвета + флаг `opensea-accent-manual=1`.
 *   После этого смена дефолта админом на юзера не влияет.
 * - Кука БЕЗ флага и с заводским значением — легаси старого провайдера
 *   (писал куку при каждом маунте): чистим на маунте, дальше рулит дефолт.
 * - Кука БЕЗ флага и с НЕзаводским значением — кастом, поставленный до
 *   переезда на флаги: усыновляем (ставим флаг), выбор не теряется.
 * - Эффект `[accent]` только красит vars — куку НЕ пишет (иначе каждый
 *   рендер превращал бы дефолт в «ручной выбор» и ломал пункт 3 ТЗ).
 */
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ACCENT_COOKIE, ACCENT_MANUAL_COOKIE, FACTORY_ACCENT, accentVars, coerceAccent, type Accent } from "./accent";
import { deleteCookie, readCookie, writeCookie } from "@/shared/lib/cookies";

interface AccentState {
  accent: Accent;
  /** Ручной выбор цвета — ставит manual-флаг (дефолт админа больше не влияет) */
  setAccent: (a: Accent) => void;
}

const Ctx = createContext<AccentState | null>(null);

function applyVars(hex: string): void {
  try {
    const v = accentVars(hex);
    const s = document.documentElement.style;
    s.setProperty("--accent", v.accent);
    s.setProperty("--accent-hover", v.hover);
    s.setProperty("--accent-soft", v.soft);
  } catch {
    /* DOM недоступен (SSR) — vars уже поставил сервер */
  }
}

export function AccentProvider({ children, initialAccent }: { children: ReactNode; initialAccent?: Accent }) {
  const [accent, setAccentState] = useState<Accent>(coerceAccent(initialAccent));
  const manualRef = useRef(false);

  // Маунт-миграция легаси-кук (см. шапку). Vars ровняем в любом случае.
  useEffect(() => {
    const manual = readCookie(ACCENT_MANUAL_COOKIE) === "1";
    manualRef.current = manual;
    if (!manual) {
      const cur = (readCookie(ACCENT_COOKIE) ?? "").toLowerCase();
      if (cur && cur !== FACTORY_ACCENT) {
        // До-флаговый кастом — усыновляем как ручной выбор
        writeCookie(ACCENT_MANUAL_COOKIE, "1");
        manualRef.current = true;
      } else {
        // Заводской/мусор — чистим, дальше рулит дефолт админа
        deleteCookie(ACCENT_COOKIE);
      }
    }
    applyVars(accent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applyVars(accent);
  }, [accent]);

  const setAccent = useCallback((a: Accent) => {
    const v = coerceAccent(a);
    manualRef.current = true;
    setAccentState(v);
    writeCookie(ACCENT_COOKIE, v);
    writeCookie(ACCENT_MANUAL_COOKIE, "1");
    applyVars(v);
  }, []);

  const value = useMemo(() => ({ accent, setAccent }), [accent, setAccent]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccent(): AccentState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAccent must be used inside <AccentProvider>");
  return ctx;
}
