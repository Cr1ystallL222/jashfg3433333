/**
 * GET /api/admin/stats — статистика (только для админа).
 *
 * Ответ: { ok, stats: {
 *   total, day, week, month,          // регистрации (как раньше)
 *   providers: { password, google, unknown }, // способ регистрации
 *   themes: { light, dark, unknown },         // темы залогиненных
 *   countries: [{ country: "RU" | null, count }], // топ-10 + неизвестные
 * } }
 * «unknown» — честный bucket: аккаунты, созданные до введения учёта
 * (способ/страну/тему задним числом не додумываем).
 */
import "server-only";

import { db } from "@/server/db";
import { getSessionUser } from "@/server/auth/session";
import { isAdminAccount } from "@/server/auth/admin";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store, must-revalidate" } as const;

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  const full = user ? await db.accounts.findById(user.id) : undefined;
  if (!isAdminAccount(full)) {
    return new Response(null, { status: 404, headers: { ...NO_STORE } });
  }
  try {
    const all = await db.accounts.all();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const weekMs = 7 * dayMs;
    const monthMs = 30 * dayMs;

    const countSince = (ms: number) =>
      all.filter((a) => {
        const t = new Date(a.createdAt).getTime();
        return Number.isFinite(t) && now - t <= ms;
      }).length;

    const stats = {
      total: all.length,
      day: countSince(dayMs),
      week: countSince(weekMs),
      month: countSince(monthMs),
      providers: { password: 0, google: 0, unknown: 0 },
      themes: { light: 0, dark: 0, unknown: 0 },
      countries: [] as Array<{ country: string | null; count: number }>,
    };

    const countryMap = new Map<string, number>();
    let unknownCountry = 0;
    for (const a of all) {
      if (a.provider === "google") stats.providers.google++;
      else if (a.provider === "password") stats.providers.password++;
      else stats.providers.unknown++;

      if (a.theme === "light") stats.themes.light++;
      else if (a.theme === "dark") stats.themes.dark++;
      else stats.themes.unknown++;

      const cc = typeof a.country === "string" && /^[A-Z]{2}$/.test(a.country) ? a.country : null;
      if (cc) countryMap.set(cc, (countryMap.get(cc) ?? 0) + 1);
      else unknownCountry++;
    }
    stats.countries = [...countryMap.entries()]
      .map(([country, count]) => ({ country, count }))
      .sort((x, y) => y.count - x.count)
      .slice(0, 10);
    if (unknownCountry > 0) stats.countries.push({ country: null, count: unknownCountry });

    return Response.json({ ok: true, stats }, { headers: { ...NO_STORE } });
  } catch (e) {
    console.error("[admin/stats] failed:", e);
    return Response.json({ ok: false }, { status: 500, headers: { ...NO_STORE } });
  }
}
