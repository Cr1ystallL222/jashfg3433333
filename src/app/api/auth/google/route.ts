/**
 * Google OAuth — как в FrostPay (authorization_code flow, без GSI-промптов).
 *
 * FrostPay: GET /auth/google → редирект на accounts.google.com → GET /auth/google/callback?code=... → сессия.
 * Здесь то же, но под Next: GET /api/auth/google → 302, GET /api/auth/google/callback → 302 на /.
 *
 * POST /api/auth/google оставлен для совместимости со старым GIS-фронтом (credential JWT).
 */
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db, toPublicUser } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { createSessionToken, setSessionCookie } from "@/server/auth/session";
import { checkRateLimit, clientIp } from "@/server/auth/rate-limit";
import { backfillCountry, countryFromHeaders, ensureAccountOrigin } from "@/server/geo";
import { logEvent } from "@/server/log";
import { authError, authOk } from "@/server/http";

const OAUTH_STATE_COOKIE = "os_oauth_state";

function redirectUrl(req: NextRequest): string {
  const env = (process.env.GOOGLE_REDIRECT_URL ?? process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URL ?? "").trim();
  if (env) return env;
  const proto = req.headers.get("x-forwarded-proto") ?? (req.nextUrl.protocol.replace(":", "") || "http");
  const host = req.headers.get("host") ?? req.nextUrl.host ?? "localhost:3000";
  return `${proto}://${host}/api/auth/google/callback`;
}

function googleAuthUrl(clientId: string, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

export async function GET(req: NextRequest): Promise<Response> {
  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) {
    // FrostPay-style: ?google=unconfigured → логин покажет баннер
    return NextResponse.redirect(new URL("/login?google=unconfigured", req.url), 302);
  }
  const state = randomBytes(16).toString("hex");
  const url = googleAuthUrl(clientId, redirectUrl(req), state);
  const res = NextResponse.redirect(url, 302);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
    secure: req.nextUrl.protocol === "https:",
  });
  return res;
}

interface GoogleBody {
  credential?: unknown;
}

interface TokenInfo {
  aud: string;
  azp?: string;
  iss: string;
  sub: string;
  email?: string;
  email_verified?: string;
  name?: string;
  picture?: string;
  exp: string;
}

function sanitizeLogin(raw: string): string {
  // Оставляем только a-zA-Z0-9_, приводим к 3-30
  let s = raw.replace(/[^a-zA-Z0-9_]/g, "_");
  s = s.replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  if (s.length < 3) s = (s + "_user").slice(0, 3);
  if (s.length > 30) s = s.slice(0, 30);
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(s)) s = `user_${Math.floor(Math.random() * 9000) + 1000}`;
  return s;
}

export async function POST(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(`google:${clientIp(req.headers.get("x-forwarded-for"))}`, 30, 60_000)) {
    return authError("TOO_MANY_REQUESTS");
  }

  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID ?? "").trim();
  if (!clientId) return authError("INTERNAL");

  let body: GoogleBody;
  try {
    body = (await req.json()) as GoogleBody;
  } catch {
    return authError("REQUIRED");
  }
  const credential = typeof body.credential === "string" ? body.credential.trim() : "";
  if (!credential) return authError("REQUIRED");

  // Verify with Google
  let info: TokenInfo;
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      // tokeninfo не требует ключа, таймаут 5s
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return authError("INVALID_CREDENTIALS");
    info = (await res.json()) as TokenInfo;
  } catch {
    return authError("INVALID_CREDENTIALS");
  }

  if (info.aud !== clientId) return authError("INVALID_CREDENTIALS");
  if (info.iss !== "https://accounts.google.com" && info.iss !== "accounts.google.com") {
    return authError("INVALID_CREDENTIALS");
  }
  const exp = Number(info.exp);
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return authError("INVALID_CREDENTIALS");
  const emailVerified = info.email_verified === "true" || info.email_verified === "1";
  if (!emailVerified) return authError("INVALID_CREDENTIALS");
  const email = (info.email ?? "").trim();
  if (!email || !email.includes("@")) return authError("INVALID_CREDENTIALS");
  const emailLower = email.toLowerCase();

  try {
    // 1. Ищем по email
    let account = await db.accounts.find((a) => a.emailLower === emailLower);

    if (!account) {
      // 2. Создаём новый — логин из почты, уникальный
      const base = sanitizeLogin(email.split("@")[0] ?? "user");
      let login = base;
      let n = 1;
      while (await db.accounts.find((a) => a.loginLower === login.toLowerCase())) {
        const suffix = String(n++);
        login = sanitizeLogin(`${base}_${suffix}`);
        if (n > 50) {
          login = `user_${Math.floor(100000 + Math.random() * 900000)}`;
          break;
        }
      }

      let clientCode = "";
      for (let attempt = 0; attempt < 20; attempt++) {
        const cand = String(Math.floor(100000 + Math.random() * 900000));
        if (!(await db.accounts.find((a) => a.clientCode === cand))) {
          clientCode = cand;
          break;
        }
      }
      if (!clientCode) clientCode = String(Math.floor(100000 + Math.random() * 900000));

      const passHash = await hashPassword(randomBytes(32).toString("hex"));

      account = await db.accounts.insert({
        login,
        loginLower: login.toLowerCase(),
        email,
        emailLower,
        passHash,
        createdAt: new Date().toISOString(),
        balanceCents: 0,
        clientCode,
        bio: "",
        url: "",
        avatarImage: info.picture ?? undefined,
        bannerImage: undefined,
        provider: "google",
        // №7: страна из заголовков сразу, lookup — фоном после ответа.
        country: countryFromHeaders(req.headers),
        // P0-2: Google подтвердил владение (email_verified проверен выше).
        emailVerified: true,
        googleSub: info.sub,
        isAdmin: false,
      });
      if (!account.country) {
        backfillCountry(account.id, req.headers, clientIp(req.headers.get("x-forwarded-for")));
      }
      try {
        await db.notifications.insert({
          accountId: account.id,
          kind: "welcome",
          createdAt: new Date().toISOString(),
        });
      } catch {
        /* best-effort */
      }
    } else {
      // P0-2: привязка Google к парольному аккаунту — только если subject
      // совпадает или его ещё не было (иначе чужой Google с той же почтой
      // уведёт аккаунт). Google с чужой почтой сюда не дойдёт: ищем по email.
      if (account.googleSub && account.googleSub !== info.sub) {
        return authError("INVALID_CREDENTIALS");
      }
      // Обновим аватар если пусто и пришёл picture (не перезатираем кастом)
      const patch: Record<string, unknown> = { emailVerified: true, googleSub: info.sub };
      if (!account.avatarImage && info.picture) patch.avatarImage = info.picture;
      // Не затираем isAdmin=true вручную выставленный флаг.
      await db.accounts.update(account.id, patch as never);
      account = (await db.accounts.findById(account.id)) ?? account;
      // Google подтвердил владение — provider известен точно, добиваем статистику
      await ensureAccountOrigin(account, "google", req.headers, clientIp(req.headers.get("x-forwarded-for")));
    }

    const token = await createSessionToken(account.id);
    await setSessionCookie(token);
    void logEvent("auth", "google ok", { id: account.id });
    return authOk({ user: toPublicUser(account) });
  } catch (e) {
    console.error("[auth/google] failed:", e);
    return authError("INTERNAL");
  }
}
