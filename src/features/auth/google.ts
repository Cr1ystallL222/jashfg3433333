/**
 * Вход через Google (Google Identity Services).
 *
 * Ключ в .env: NEXT_PUBLIC_GOOGLE_CLIENT_ID
 * Сервер проверяет id_token через https://oauth2.googleapis.com/tokeninfo
 * (см. POST /api/auth/google).
 */

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
}

export class GoogleNotConfiguredError extends Error {
  constructor() {
    super("Google client ID is missing. Add NEXT_PUBLIC_GOOGLE_CLIENT_ID to .env");
  }
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(opts: { client_id: string; callback: (r: { credential: string }) => void; auto_select?: boolean; cancel_on_tap_outside?: boolean }): void;
          prompt(cb?: (n: { isNotDisplayed(): boolean; isSkippedMoment(): boolean; getNotDisplayedReason(): string; getSkippedReason(): string }) => void): void;
          disableAutoSelect(): void;
        };
      };
    };
  }
}

let gisLoading: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("GIS load failed"));
    document.head.appendChild(s);
  });
  return gisLoading;
}

/**
 * Запускает Google One Tap / prompt, получает credential и логинит на бэке.
 * Кидает GoogleNotConfiguredError если нет ключа.
 */
export async function signInWithGoogle(): Promise<void> {
  if (!isGoogleConfigured()) throw new GoogleNotConfiguredError();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!.trim();
  await loadGisScript();

  const credential: string = await new Promise((resolve, reject) => {
    let done = false;
    const timeout = setTimeout(() => {
      if (!done) reject(new Error("Google: окно не открылось (origin не разрешён или блокировка). Проверь Authorized JavaScript origins и подожди 2-3 мин"));
    }, 8000);

    try {
      window.google!.accounts.id.initialize({
        client_id: clientId,
        callback: (res) => {
          done = true;
          clearTimeout(timeout);
          if (res?.credential) resolve(res.credential);
          else reject(new Error("No credential"));
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      window.google!.accounts.id.prompt((n) => {
        if (n?.isNotDisplayed()) {
          done = true;
          clearTimeout(timeout);
          const reason = n.getNotDisplayedReason();
          reject(new Error(`Google не показал окно: ${reason}. Проверь Authorized JavaScript origins = http://localhost:3000 и Save`));
        } else if (n?.isSkippedMoment()) {
          // юзер закрыл — не ошибка, просто отменяем
          done = true;
          clearTimeout(timeout);
          reject(new Error("Google окно закрыто"));
        }
      });
    } catch (e) {
      clearTimeout(timeout);
      reject(e);
    }
  });

  const res = await fetch("/api/auth/google", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  const data = (await res.json()) as { ok: boolean; code?: string };
  if (!data.ok) {
    throw new Error(data.code ?? "GOOGLE_FAILED");
  }
}
