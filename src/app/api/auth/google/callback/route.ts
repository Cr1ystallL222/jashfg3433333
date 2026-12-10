/**
 * GET /api/auth/google/callback — приём code от Google (FrostPay-style).
 *
 * 1. Сверяем ?state с cookie (CSRF).
 * 2. code → POST https://oauth2.googleapis.com/token → access_token.
 * 3. access_token → GET https://openidconnect.googleapis.com/v1/userinfo → profile.
 * 4. Находим/создаём аккаунт по email, ставим сессию, 302 на /.
 */
import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { db, toPublicUser } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { SESSION_COOKIE, createSessionToken } from "@/server/auth/session";
import { clientIp } from "@/server/auth/rate-limit";
import { backfillCountry, countryFromHeaders, ensureAccountOrigin } from "@/server/geo";
import { logEvent } from "@/server/log";
import { getSessionUser } from "@/server/auth/session";

const OAUTH_STATE_COOKIE = "os_oauth_state";

function redirectUrl(req: NextRequest): string {
  const env = (process.env.GOOGLE_REDIRECT_URL ?? process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URL ?? "").trim();
  if (env) return env;
  const proto = req.headers.get("x-forwarded-proto") ?? (req.nextUrl.protocol.replace(":", "") || "http");
  const host = req.headers.get("host") ?? req.nextUrl.host ?? "localhost:3000";
  return `${proto}://${host}/api/auth/google/callback`;
}

function sanitizeLogin(raw: string): string {
  let s = raw.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  if (s.length < 3) s = (s + "_user").slice(0, 3);
  if (s.length > 30) s = s.slice(0, 30);
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(s)) s = `user_${Math.floor(Math.random() * 9000) + 1000}`;
  return s;
}

export async function GET(req: NextRequest): Promise<Response> {
  const fail = async () => {
    // если сессия уже есть (POST GIS успел) — не показываем failed, уводим на /
    try {
      const already = await getSessionUser();
      if (already) return NextResponse.redirect(new URL("/", req.url), 302);
    } catch {}
    return NextResponse.redirect(new URL("/login?google=failed", req.url), 302);
  };
  const url = req.nextUrl;
  if (url.searchParams.get("error")) return fail();
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!code || !state) return fail();

  const cookieState = req.cookies.get(OAUTH_STATE_COOKIE)?.value ?? "";
  // state может ехать в cookie с path "/" (фикс выше) — проверяем строго
  if (!cookieState || cookieState !== state) {
    // если уже залогинен — не считаем это ошибкой
    try {
      const already = await getSessionUser();
      if (already) return NextResponse.redirect(new URL("/", req.url), 302);
    } catch {}
    return fail();
  }

  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) return fail();

  const redirectUri = redirectUrl(req);

  // 1. code → token
  let accessToken = "";
  try {
    const params = new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!tokenRes.ok) return fail();
    const out = (await tokenRes.json()) as { access_token?: string };
    accessToken = out.access_token ?? "";
    if (!accessToken) return fail();
  } catch {
    return fail();
  }

  // 2. token → profile
  let profile: { sub: string; email: string; email_verified: boolean; name?: string; picture?: string };
  try {
    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) return fail();
    profile = (await userRes.json()) as typeof profile;
    if (!profile.sub || !profile.email) return fail();
    if (!profile.email_verified) return fail();
  } catch {
    return fail();
  }

  const email = profile.email.trim();
  const emailLower = email.toLowerCase();

  try {
    let account = await db.accounts.find((a) => a.emailLower === emailLower);
    if (!account) {
      const base = sanitizeLogin(email.split("@")[0] ?? "user");
      let login = base;
      let n = 1;
      while (await db.accounts.find((a) => a.loginLower === login.toLowerCase())) {
        login = sanitizeLogin(`${base}_${n++}`);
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
        avatarImage: profile.picture ?? undefined,
        bannerImage: undefined,
        provider: "google",
        // №7: страна из заголовков сразу, lookup — фоном после ответа.
        country: countryFromHeaders(req.headers),
        emailVerified: true,
        googleSub: profile.sub,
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
      // P0-2: чужой Google subject к чужому email не привязываем.
      if (account.googleSub && account.googleSub !== profile.sub) {
        return fail();
      }
      const patch: Record<string, unknown> = { emailVerified: true, googleSub: profile.sub };
      if (!account.avatarImage && profile.picture) patch.avatarImage = profile.picture;
      await db.accounts.update(account.id, patch as never);
      account = (await db.accounts.findById(account.id)) ?? account;
    }
    // Google подтвердил владение — добиваем provider/country, если их не было
    await ensureAccountOrigin(account, "google", req.headers, clientIp(req.headers.get("x-forwarded-for")));

    const token = await createSessionToken(account.id);
    void logEvent("auth", "google ok", { id: account.id });
    const res = NextResponse.redirect(new URL("/", req.url), 302);
    // P0-1: ответ с Set-Cookie — никогда в общий кеш.
    res.headers.set("Cache-Control", "private, no-store, must-revalidate");
    // ставим сессию прямо на редирект-ответ (надёжнее чем cookies() store)
    const isHttps = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    // чистим одноразовый state (ставили с path "/")
    res.cookies.set(OAUTH_STATE_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: -1 });
    res.cookies.set(OAUTH_STATE_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/api/auth/google", maxAge: -1 });
    return res;
  } catch (e) {
    console.error("[auth/google/callback] failed:", e);
    return fail();
  }
}
