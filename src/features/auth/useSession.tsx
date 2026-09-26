/**
 * Клиентская сессия: кто залогинен + выход.
 *
 * - `AuthSessionProvider` вешается в layout ОДИН раз; дальше любой
 *   компонент берёт `useSession()` без пропс-дриллинга.
 * - Стартовый юзер отдаёт СЕРВЕР (layout уже проверил cookie через
 *   getSessionUser): шапка/сайдбар рисуют правильное состояние первым
 *   кадром — пункт «Админ-панель» не мигает после перезагрузки.
 * - Без серверного юзера при монтировании тянем `/api/auth/me` сами
 *   (cookie уходит сама). С серверным — молча перепроверяем фоном.
 * - `refresh()` — перепроверить сессию (зовём после login/register).
 * - `logout()` — POST /api/auth/logout + сброс юзера в null.
 * - `loading` true только при первой загрузке без серверного юзера.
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

export interface SessionUser {
  id: string;
  login: string;
  email: string | null;
  avatarImage: string | null;
  bannerImage: string | null;
  banned: boolean;
}

interface SessionState {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  /** Мгновенно помечает юзера забаненным (без перезагрузки — для полосы бана) */
  markBanned: () => void;
}

const Ctx = createContext<SessionState | null>(null);

async function fetchMe(): Promise<SessionUser | null> {
  try {
    const res = await fetch("/api/auth/me", { cache: "no-store" });
    const data = (await res.json()) as { ok: boolean; user: SessionUser | null };
    return data.ok ? data.user : null;
  } catch {
    // Сеть легла — считаем гостем, не роняем приложение
    return null;
  }
}

export function AuthSessionProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  /** Юзер, уже проверенный сервером в layout. Без него — null (гость). */
  initialUser?: SessionUser | null;
}) {
  // Стартуем СРАЗУ с серверного значения — первого кадра с «гостем» у
  // залогиненного нет, админ-ссылка в меню не мигает после перезагрузки.
  const [user, setUser] = useState<SessionUser | null>(initialUser ?? null);
  const [loading, setLoading] = useState(!initialUser);

  const refresh = useCallback(async () => {
    setUser(await fetchMe());
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* даже при сетевой ошибке выходим локально */
    }
    setUser(null);
  }, []);

  const markBanned = useCallback(() => {
    setUser((prev) => (prev && !prev.banned ? { ...prev, banned: true } : prev));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ user, loading, refresh, logout, markBanned }),
    [user, loading, refresh, logout, markBanned],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession must be used inside <AuthSessionProvider>");
  return ctx;
}
