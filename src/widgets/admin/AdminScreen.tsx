/**
 * Контент /admin — видят только админы (page.tsx уже проверил email).
 * Layout как в настройках: слева разделы, справа контент.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { Modal } from "@/shared/ui/Modal";
import { Button } from "@/shared/ui/Button";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { LANGS, type Lang } from "@/shared/i18n/dictionaries";
import { NAMES as LANG_NAMES } from "@/features/language/LanguageSwitcher";
import { ACCENT_PRESETS } from "@/shared/accent/accent";
import { CURRENCIES, type Currency } from "@/shared/config/currencies";
import type { Theme } from "@/shared/theme/theme";
import { cn } from "@/shared/lib/cn";
import s from "@/widgets/settings/SettingsPage.module.css";
import styles from "./AdminScreen.module.css";
import {
  parseAdminSection,
  readStoredAdminSection,
  storeAdminSection,
  type AdminSection,
} from "./section";
import { isBlocked, requestConfirm, setGuard, setSectionDirty } from "./dirty";
import { UnsavedGuard } from "./UnsavedGuard";
import type { AdminClient } from "./clients";

type Period = "all" | "month" | "week" | "day";

const SECTIONS: { id: AdminSection; labelKey: string; icon: IconName }[] = [
  { id: "stats", labelKey: "nav.adminStats", icon: "chart" },
  { id: "clients", labelKey: "nav.adminClients", icon: "users" },
  { id: "bulk", labelKey: "nav.adminBulk", icon: "layers" },
  { id: "promo", labelKey: "nav.adminPromo", icon: "ticket" },
  { id: "settings", labelKey: "nav.adminSettings", icon: "gear" },
  { id: "customize", labelKey: "nav.adminCustomize", icon: "brush" },
];

/** Статистика с GET /api/admin/stats (расширенные блоки опциональны — старый ответ тоже съестся) */
interface StatsData {
  total: number;
  day: number;
  week: number;
  month: number;
  providers?: { password: number; google: number; unknown: number };
  themes?: { light: number; dark: number; unknown: number };
  countries?: Array<{ country: string | null; count: number }>;
}

type TFn = (key: string) => string;

/** Скачивание текстового файла (CSV/JSON): Blob + временная ссылка */
function downloadFile(fileName: string, mime: string, content: string): void {
  try {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    /* приватный режим / нет DOM — молча пропускаем */
  }
}

const stampOf = (): string => new Date().toISOString().slice(0, 10);

/**
 * CSV для Excel: разделитель `;` + BOM (иначе кириллица и числа разъедутся).
 * Блоки идут друг за другом: сводка → способы → темы → страны.
 */
function buildStatsCsv(t: TFn, stats: StatsData, periodLabel: string, newCount: number): string {
  const rows: string[][] = [
    [t("settings.adminStatsTitle"), stampOf()],
    [],
    [t("settings.adminTotalUsers"), String(stats.total)],
    [`${t("settings.adminNewUsers")} (${periodLabel})`, String(newCount)],
    [],
    [t("settings.adminByProviderT")],
    [t("settings.adminProviderGoogle"), String(stats.providers?.google ?? 0)],
    [t("settings.adminProviderPassword"), String(stats.providers?.password ?? 0)],
    [t("settings.adminUnknown"), String(stats.providers?.unknown ?? 0)],
    [],
    [t("settings.adminByThemeT")],
    [t("settings.adminThemeLight"), String(stats.themes?.light ?? 0)],
    [t("settings.adminThemeDark"), String(stats.themes?.dark ?? 0)],
    [t("settings.adminUnknown"), String(stats.themes?.unknown ?? 0)],
    [],
    [t("settings.adminByCountryT")],
    ...(stats.countries ?? []).map((r) => [r.country ?? t("settings.adminCountryUnknown"), String(r.count)]),
  ];
  const cell = (v: string) => (/[";\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  return "\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\n");
}

/** Экранирование для печатного HTML (коды стран/числа безопасны, переводы — экранируем) */
function escHtml(v: string): string {
  return v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * PDF без новых зависимостей: отдельное чистое окно с отчётом + print().
 * Вызывается строго по клику — блокировщики попапов такое пропускают.
 * Дальше юзер выбирает «Сохранить как PDF» в системном диалоге.
 */
function openStatsPrint(t: TFn, stats: StatsData, periodLabel: string, newCount: number): void {
  const pair = (k: string, v: string | number) =>
    `<tr><td>${escHtml(k)}</td><td style="text-align:right;font-weight:700">${escHtml(String(v))}</td></tr>`;
  const section = (title: string, body: string) =>
    `<h2 style="font-size:15px;margin:22px 0 8px">${escHtml(title)}</h2>` +
    `<table style="width:100%;border-collapse:collapse;font-size:13px">` +
    `<tbody>${body}</tbody></table>`;
  const html =
    `<!doctype html><html><head><meta charset="utf-8">` +
    `<title>${escHtml(t("settings.adminStatsTitle"))} — ${escHtml(stampOf())}</title>` +
    `<style>body{font-family:Arial,sans-serif;color:#000;max-width:640px;margin:24px auto;padding:0 16px}` +
    `td{border-bottom:1px solid #ddd;padding:7px 4px}</style></head><body>` +
    `<h1 style="font-size:20px;margin:0">${escHtml(t("settings.adminStatsTitle"))}</h1>` +
    `<p style="color:#555;font-size:12px">${escHtml(stampOf())}</p>` +
    section(t("settings.adminStatsTitle"), pair(t("settings.adminTotalUsers"), stats.total) + pair(`${t("settings.adminNewUsers")} (${periodLabel})`, newCount)) +
    section(
      t("settings.adminByProviderT"),
      pair(t("settings.adminProviderGoogle"), stats.providers?.google ?? 0) +
        pair(t("settings.adminProviderPassword"), stats.providers?.password ?? 0) +
        pair(t("settings.adminUnknown"), stats.providers?.unknown ?? 0),
    ) +
    section(
      t("settings.adminByThemeT"),
      pair(t("settings.adminThemeLight"), stats.themes?.light ?? 0) +
        pair(t("settings.adminThemeDark"), stats.themes?.dark ?? 0) +
        pair(t("settings.adminUnknown"), stats.themes?.unknown ?? 0),
    ) +
    section(
      t("settings.adminByCountryT"),
      (stats.countries ?? []).map((r) => pair(r.country ?? t("settings.adminCountryUnknown"), r.count)).join("") || pair("—", 0),
    ) +
    `</body></html>`;
  try {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  } catch {
    /* попап заблокирован — молча пропускаем */
  }
}

function StatsSection() {
  const { t } = useLanguage();
  const [period, setPeriod] = useState<Period>("all");
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d.ok || !d.stats) return;
        setStats(d.stats);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const periods: { id: Period; label: string }[] = [
    { id: "all", label: t("settings.adminPeriodAll") },
    { id: "month", label: t("settings.adminPeriodMonth") },
    { id: "week", label: t("settings.adminPeriodWeek") },
    { id: "day", label: t("settings.adminPeriodDay") },
  ];

  const newCount = stats
    ? period === "day"
      ? stats.day
      : period === "week"
        ? stats.week
        : period === "month"
          ? stats.month
          : stats.total
    : 0;

  return (
    <div>
      <h1>{t("settings.adminStatsTitle")}</h1>
      <p className={s.lead}>{t("settings.adminStatsDesc")}</p>

      <div className={styles.periods}>
        {periods.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={period === p.id}
            className={cn(styles.pill, period === p.id && styles.pillActive)}
            onClick={() => setPeriod(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className={styles.periods} role="group" aria-label={t("settings.adminExportT")}>
        <span className={styles.cardLabel} style={{ alignSelf: "center" }}>
          {t("settings.adminExportT")}:
        </span>
        {(["PDF", "CSV", "JSON"] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            className={styles.pill}
            disabled={loading || !stats}
            onClick={() => {
              if (!stats) return;
              const periodLabel = periods.find((p) => p.id === period)?.label ?? "";
              if (fmt === "PDF") openStatsPrint(t, stats, periodLabel, newCount);
              else if (fmt === "CSV")
                downloadFile(`opensea-stats-${stampOf()}.csv`, "text/csv", buildStatsCsv(t, stats, periodLabel, newCount));
              else
                downloadFile(
                  `opensea-stats-${stampOf()}.json`,
                  "application/json",
                  JSON.stringify({ exportedAt: new Date().toISOString(), period, stats }, null, 2),
                );
            }}
          >
            {fmt}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : (
        <>
          <div className={styles.grid}>
            <div className={styles.card}>
              <span className={styles.cardLabel}>{t("settings.adminTotalUsers")}</span>
              <span className={styles.cardValue}>{stats?.total ?? 0}</span>
            </div>
            <div className={styles.card}>
              <span className={styles.cardLabel}>{t("settings.adminNewUsers")}</span>
              <span className={styles.cardValue}>{newCount}</span>
              <span className={styles.cardHint}>{periods.find((p) => p.id === period)?.label}</span>
            </div>
          </div>

          {stats?.providers ? (
            <div className={s.block}>
              <h2 className={s.blockTitle}>{t("settings.adminByProviderT")}</h2>
              <div className={styles.grid}>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminProviderGoogle")}</span>
                  <span className={styles.cardValue}>{stats.providers.google}</span>
                </div>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminProviderPassword")}</span>
                  <span className={styles.cardValue}>{stats.providers.password}</span>
                </div>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminUnknown")}</span>
                  <span className={styles.cardValue}>{stats.providers.unknown}</span>
                </div>
              </div>
            </div>
          ) : null}

          {stats?.themes ? (
            <div className={s.block}>
              <h2 className={s.blockTitle}>{t("settings.adminByThemeT")}</h2>
              <p className={s.blockText}>{t("settings.adminThemeNote")}</p>
              <div className={styles.grid}>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminThemeLight")}</span>
                  <span className={styles.cardValue}>{stats.themes.light}</span>
                </div>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminThemeDark")}</span>
                  <span className={styles.cardValue}>{stats.themes.dark}</span>
                </div>
                <div className={styles.card}>
                  <span className={styles.cardLabel}>{t("settings.adminUnknown")}</span>
                  <span className={styles.cardValue}>{stats.themes.unknown}</span>
                </div>
              </div>
            </div>
          ) : null}

          {stats?.countries && stats.countries.length > 0 ? (
            <div className={s.block}>
              <h2 className={s.blockTitle}>{t("settings.adminByCountryT")}</h2>
              <p className={s.blockText}>{t("settings.adminCountryNote")}</p>
              <div className={styles.card} style={{ marginTop: 16 }}>
                {stats.countries.map((row) => (
                  <div key={row.country ?? "?"} className={styles.countryRow}>
                    <span className={styles.countryCode}>
                      {row.country ?? t("settings.adminCountryUnknown")}
                    </span>
                    <span className={styles.countryBar} aria-hidden="true">
                      <span
                        className={styles.countryFill}
                        style={{
                          width: `${stats.total > 0 ? Math.max(2, Math.round((row.count / stats.total) * 100)) : 0}%`,
                        }}
                      />
                    </span>
                    <span className={styles.countryCount}>{row.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * Умный поиск по логину: регистронезависимый, с опечатками и с перепутанной
 * раскладкой (набрал «куле228» на русском — найдёт «rekt228»).
 *
 * Как считается релевантность (меньше — точнее):
 * 0 — точное совпадение, 1 — начинается с запроса, 2 — содержит запрос,
 * 3+N — расстояние Левенштейна N (допуск — треть длины запроса, мин. 1).
 * Запрос прогоняется в трёх вариантах: как есть + RU→EN + EN→RU раскладки.
 * Нет совпадения ни в одном варианте — клиент скрывается.
 */

/** RU-буква → EN-клавиша (ЙЦУКЕН → QWERTY) */
const RU_TO_EN: Record<string, string> = {
  й: "q", ц: "w", у: "e", к: "r", е: "t", н: "y", г: "u", ш: "i", щ: "o", з: "p", х: "[", ъ: "]",
  ф: "a", ы: "s", в: "d", а: "f", п: "g", р: "h", о: "j", л: "k", д: "l", ж: ";", э: "'",
  я: "z", ч: "x", с: "c", м: "v", и: "b", т: "n", ь: "m", б: ",", ю: ".", ё: "`",
};

/** EN-клавиша → RU-буква (обратная таблица строится сама) */
const EN_TO_RU: Record<string, string> = Object.fromEntries(
  Object.entries(RU_TO_EN).map(([ru, en]) => [en, ru]),
);

function swapLayout(q: string, map: Record<string, string>): string {
  return [...q].map((ch) => map[ch] ?? ch).join("");
}

/** Классический Левенштейн (списки клиентов маленькие — DP хватает за глаза) */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Релевантность логина запросу (оба уже в нижнем регистре).
 * null — мимо, число — чем меньше, тем точнее (для сортировки).
 */
function matchScore(loginLower: string, query: string): number | null {
  if (!query) return 0;
  const variants = new Set([query, swapLayout(query, RU_TO_EN), swapLayout(query, EN_TO_RU)]);
  let best: number | null = null;
  for (const v of variants) {
    if (!v) continue;
    let score: number | null = null;
    if (loginLower === v) score = 0;
    else if (loginLower.startsWith(v)) score = 1;
    else if (loginLower.includes(v)) score = 2;
    else {
      const d = levenshtein(loginLower, v);
      if (d <= Math.max(1, Math.floor(v.length / 3))) score = 3 + d;
    }
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

type DatePreset = "all" | "today" | "week" | "month";
type ClientSort = "new" | "old" | "login";

function ClientsSection() {
  const { t } = useLanguage();
  const router = useRouter();
  const [clients, setClients] = useState<AdminClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [sort, setSort] = useState<ClientSort>("new");
  const [hasEmail, setHasEmail] = useState(false);
  // Закреп прямо из строки (мгновенно): id строки в полёте
  const [pinBusy, setPinBusy] = useState<string | null>(null);
  // Модалка карандаша (быстрая заметка): клиент + черновики
  const [modalClient, setModalClient] = useState<AdminClient | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [pinnedDraft, setPinnedDraft] = useState(false);
  const [savingModal, setSavingModal] = useState(false);
  const [modalSaved, setModalSaved] = useState(false);
  const [modalErr, setModalErr] = useState<string | null>(null);
  // Инфо-блок модалки свернут, раскрывается плавно по тапу
  const [showInfo, setShowInfo] = useState(false);

  /** Лимит заметки (сервер режет так же, см. PATCH /api/admin/clients) */
  const CLIENT_NOTE_MAX = 500;

  const openClient = (c: AdminClient) => {
    router.push(`/admin/client/${c.id}`);
  };

  /** Карандаш: компактная модалка сразу в режиме заметки (без страницы управления) */
  const openNoteModal = (c: AdminClient) => {
    setModalClient(c);
    setNoteDraft(c.note ?? "");
    setPinnedDraft(!!c.pinned);
    setModalSaved(false);
    setModalErr(null);
    setSavingModal(false);
    setShowInfo(false);
  };

  const onSaveModal = async () => {
    if (!modalClient || savingModal) return;
    const note = noteDraft.trim();
    if (note.length > CLIENT_NOTE_MAX) {
      setModalErr(t("settings.adminSaveErr"));
      return;
    }
    setSavingModal(true);
    setModalErr(null);
    setModalSaved(false);
    try {
      const r = await fetch("/api/admin/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: modalClient.id, note, pinned: pinnedDraft }),
      });
      const d = await r.json();
      if (d.ok && d.client) {
        const updated = d.client as AdminClient;
        setClients((prev) => prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
        setModalClient((prev) => (prev ? { ...prev, ...updated } : prev));
        setNoteDraft(updated.note ?? "");
        setPinnedDraft(!!updated.pinned);
        setModalSaved(true);
      } else {
        setModalErr(t("settings.adminSaveErr"));
      }
    } catch {
      setModalErr(t("settings.adminSaveErr"));
    } finally {
      setSavingModal(false);
    }
  };

  /** Булавка в строке: мгновенный PATCH только pinned */
  const onTogglePin = async (c: AdminClient, e: React.SyntheticEvent) => {
    e.stopPropagation();
    if (pinBusy) return;
    setPinBusy(c.id);
    try {
      const r = await fetch("/api/admin/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, pinned: !c.pinned }),
      });
      const d = await r.json();
      if (d.ok && d.client) {
        const updated = d.client as AdminClient;
        setClients((prev) => prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x)));
      }
    } catch {
      /* молча: строка на месте, повторный клик попробует снова */
    } finally {
      setPinBusy(null);
    }
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/clients", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d.ok) return;
        setClients(d.clients ?? []);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const maxAge =
      datePreset === "today" ? 24 * 3600 * 1000
      : datePreset === "week" ? 7 * 24 * 3600 * 1000
      : datePreset === "month" ? 30 * 24 * 3600 * 1000
      : Infinity;
    const scored: Array<{ c: AdminClient; score: number }> = [];
    for (const c of clients) {
      if (hasEmail && !c.email) continue;
      if (maxAge !== Infinity && now - new Date(c.createdAt).getTime() > maxAge) continue;
      // Ищем по трём полям (логин + email + код клиента), побеждает лучшее совпадение
      const fields = [c.login, c.email ?? "", c.clientCode ?? ""]
        .map((f) => f.toLowerCase())
        .filter((f) => f !== "");
      let score: number | null = q ? null : 0;
      for (const f of fields) {
        const s = matchScore(f, q);
        if (s !== null && (score === null || s < score)) score = s;
      }
      if (score === null) continue;
      scored.push({ c, score });
    }
    scored.sort((a, b) => {
      // Закреплённые — всегда самые первые, дальше релевантность/дата
      const pa = a.c.pinned ? 0 : 1;
      const pb = b.c.pinned ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (a.score !== b.score) return a.score - b.score;
      if (sort === "login") return a.c.login.localeCompare(b.c.login);
      const ta = new Date(a.c.createdAt).getTime();
      const tb = new Date(b.c.createdAt).getTime();
      return sort === "old" ? ta - tb : tb - ta;
    });
    return scored.map((s) => s.c);
  }, [clients, query, datePreset, sort, hasEmail]);

  const datePills: Array<{ id: DatePreset; labelKey: string }> = [
    { id: "all", labelKey: "settings.adminClientsDateAll" },
    { id: "today", labelKey: "settings.adminClientsDateToday" },
    { id: "week", labelKey: "settings.adminClientsDateWeek" },
    { id: "month", labelKey: "settings.adminClientsDateMonth" },
  ];
  const sortPills: Array<{ id: ClientSort; labelKey: string }> = [
    { id: "new", labelKey: "settings.adminClientsSortNew" },
    { id: "old", labelKey: "settings.adminClientsSortOld" },
    { id: "login", labelKey: "settings.adminClientsSortLogin" },
  ];

  return (
    <div>
      <h1>{t("settings.adminClientsTitle")}</h1>
      <p className={s.lead}>{t("settings.adminClientsDesc")}</p>

      <div className={styles.promoForm} role="search">
        <input
          className={styles.promoInput}
          type="search"
          placeholder={t("settings.adminClientsSearchPh")}
          aria-label={t("settings.adminClientsSearchPh")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className={styles.periods} role="group" aria-label={t("settings.adminClientsDateAll")}>
        {datePills.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={datePreset === p.id}
            className={cn(styles.pill, datePreset === p.id && styles.pillActive)}
            onClick={() => setDatePreset(p.id)}
          >
            {t(p.labelKey)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={hasEmail}
          className={cn(styles.pill, hasEmail && styles.pillActive)}
          onClick={() => setHasEmail((v) => !v)}
        >
          {t("settings.adminClientsHasEmail")}
        </button>
      </div>

      <div className={styles.periods} role="group" aria-label={t("settings.adminClientsSortNew")}>
        {sortPills.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={sort === p.id}
            className={cn(styles.pill, sort === p.id && styles.pillActive)}
            onClick={() => setSort(p.id)}
          >
            {t(p.labelKey)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : clients.length === 0 ? (
        <p className={styles.empty}>—</p>
      ) : visible.length === 0 ? (
        <p className={styles.empty}>{t("settings.adminClientsNoResults")}</p>
      ) : (
        <>
          <p className={styles.empty}>{t("settings.adminClientsFound", { count: visible.length })}</p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t("settings.adminClientsLogin")}</th>
                  <th>{t("settings.adminClientsEmail")}</th>
                  <th>{t("settings.adminClientsCode")}</th>
                  <th>{t("settings.adminClientsDate")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr
                    key={c.id}
                    className={styles.mgRow}
                    tabIndex={0}
                    onClick={() => openClient(c)}
                    onKeyDown={(e) => {
                      // Кнопки в строке обрабатывают клавиатуру сами
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openClient(c);
                      }
                    }}
                  >
                    <td>{c.login}</td>
                    <td>{c.email ?? "—"}</td>
                    <td>{c.clientCode || "—"}</td>
                    <td>{new Date(c.createdAt).toLocaleDateString("ru-RU")}</td>
                    <td>
                      <span className={styles.rowActions}>
                        <button
                          type="button"
                          aria-label={t("settings.adminClientsNotePh")}
                          title={t("settings.adminClientsNotePh")}
                          className={styles.rowIconBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            openNoteModal(c);
                          }}
                        >
                          <Icon name="pencil" size={16} />
                        </button>
                        <button
                          type="button"
                          aria-pressed={!!c.pinned}
                          aria-label={c.pinned ? t("settings.adminClientsUnpin") : t("settings.adminClientsPin")}
                          title={c.pinned ? t("settings.adminClientsUnpin") : t("settings.adminClientsPin")}
                          className={cn(styles.rowIconBtn, c.pinned && styles.rowIconBtnActive)}
                          disabled={pinBusy === c.id}
                          onClick={(e) => void onTogglePin(c, e)}
                        >
                          <Icon name="pin" size={16} />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {modalClient ? (
        <Modal onClose={() => setModalClient(null)} label="Закрыть">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h3 style={{ margin: 0, paddingRight: 44, fontSize: 18, fontWeight: 700, overflowWrap: "anywhere" }}>
              {modalClient.login}
            </h3>
          </div>
          <button
            type="button"
            aria-expanded={showInfo}
            className={cn(styles.detailsToggle, showInfo && styles.detailsToggleOpen)}
            onClick={() => setShowInfo((v) => !v)}
          >
            Подробнее
            <Icon name="chevDown" size={16} />
          </button>
          <div className={cn(styles.collapse, showInfo && styles.collapseOpen)}>
            <div className={styles.collapseInner}>
              <div className={s.rows} style={{ marginTop: 8 }}>
                <div className={s.row}>
                  <span className={s.rowLabel}>{t("settings.adminClientsId")}</span>
                  <span className={s.rowValue}>{modalClient.id}</span>
                </div>
                <div className={s.row}>
                  <span className={s.rowLabel}>{t("settings.adminClientsEmail")}</span>
                  <span className={s.rowValue}>{modalClient.email ?? "—"}</span>
                </div>
                <div className={s.row}>
                  <span className={s.rowLabel}>{t("settings.adminClientsCode")}</span>
                  <span className={s.rowValue}>{modalClient.clientCode || "—"}</span>
                </div>
                <div className={s.row}>
                  <span className={s.rowLabel}>{t("settings.adminClientsDate")}</span>
                  <span className={s.rowValue}>{new Date(modalClient.createdAt).toLocaleString("ru-RU")}</span>
                </div>
              </div>
            </div>
          </div>
          <label className={s.pfField} style={{ marginTop: 16 }}>
            <span className={s.pfLabel}>{t("settings.adminClientsNotePh")}</span>
            <textarea
              className={s.pfTextarea}
              value={noteDraft}
              onChange={(e) => {
                setNoteDraft(e.target.value);
                setModalSaved(false);
                setModalErr(null);
              }}
              placeholder={t("settings.adminClientsNotePh")}
              maxLength={CLIENT_NOTE_MAX}
              rows={3}
              autoFocus
            />
            <span className={s.pfHint}>
              {t("settings.adminClientsNoteHint")} {noteDraft.length}/{CLIENT_NOTE_MAX}
            </span>
          </label>
          {modalErr ? (
            <p className={styles.promoError} role="alert">
              {modalErr}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              aria-pressed={pinnedDraft}
              aria-label={pinnedDraft ? t("settings.adminClientsUnpin") : t("settings.adminClientsPin")}
              title={pinnedDraft ? t("settings.adminClientsUnpin") : t("settings.adminClientsPin")}
              className={cn(styles.pinBtn, pinnedDraft && styles.pinBtnActive)}
              onClick={() => {
                setPinnedDraft((v) => !v);
                setModalSaved(false);
              }}
            >
              <Icon name="pin" size={18} />
            </button>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              {modalSaved ? <span className={s.inlineOk} style={{ margin: 0 }}>{t("settings.adminSaved")}</span> : null}
            <Button variant="ghost" className={styles.modalBtn} onClick={() => setModalClient(null)}>
              Отмена
            </Button>
            <Button variant="primary" className={styles.modalBtn} onClick={onSaveModal} disabled={savingModal}>
              {t("settings.saveBtn")}
            </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

/**
 * Массовые действия: кнопки по разделам + подтверждение со счётчиком.
 * Списков и выбора тут нет специально: действие применяется сразу ко всем
 * подходящим (все закреплённые / все с заметками / все активные промокоды).
 * Разделы добавляются парой «блок + action в POST /api/admin/bulk».
 */

/** Склонение счётчика в подтверждениях: RU/UA — тройки, EN — пара, KZ — без склонений */
const BULK_NOUNS: Record<"clients" | "notes" | "promos", Record<Lang, readonly string[] | string>> = {
  clients: {
    RU: ["клиент", "клиента", "клиентов"],
    UA: ["клієнт", "клієнти", "клієнтів"],
    KZ: "клиент",
    EN: ["client", "clients"],
  },
  notes: {
    RU: ["заметка", "заметки", "заметок"],
    UA: ["нотатка", "нотатки", "нотаток"],
    KZ: "жазба",
    EN: ["note", "notes"],
  },
  promos: {
    RU: ["промокод", "промокода", "промокодов"],
    UA: ["промокод", "промокоди", "промокодів"],
    KZ: "промокод",
    EN: ["promo code", "promo codes"],
  },
};

function bulkNoun(lang: Lang, count: number, kind: keyof typeof BULK_NOUNS): string {
  const forms = BULK_NOUNS[kind][lang];
  if (typeof forms === "string") return forms;
  if (forms.length === 2) return count === 1 ? forms[0] : forms[1];
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

type BulkConfirm = {
  action: "unpin-all" | "clear-notes" | "delete-promos";
  title: string;
  desc: string;
  okLabel: string;
  danger: boolean;
};

function BulkSection() {
  const { t, lang } = useLanguage();
  const [counts, setCounts] = useState<{ pinned: number; noted: number; promos: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<BulkConfirm | null>(null);

  const load = async () => {
    try {
      const [rc, rp] = await Promise.all([
        fetch("/api/admin/clients", { cache: "no-store" }),
        fetch("/api/admin/promo", { cache: "no-store" }),
      ]);
      const dc = (await rc.json()) as { ok: boolean; clients?: AdminClient[] };
      const dp = (await rp.json()) as { ok: boolean; promos?: Array<{ deleted?: boolean }> };
      const clients = dc.ok && Array.isArray(dc.clients) ? dc.clients : [];
      const promos = dp.ok && Array.isArray(dp.promos) ? dp.promos.filter((p) => !p.deleted) : [];
      setCounts({
        pinned: clients.filter((c) => c.pinned).length,
        noted: clients.filter((c) => c.note && c.note.trim() !== "").length,
        promos: promos.length,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const ask = (preset: BulkConfirm) => {
    setDone(null);
    setErr(null);
    setConfirm(preset);
  };

  const onConfirm = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: confirm.action }),
      });
      const d = await r.json();
      if (d.ok) {
        setDone(t("settings.adminBulkApplied", { count: d.applied ?? 0 }));
        setConfirm(null);
        setLoading(true);
        await load();
      } else {
        setErr(t("settings.adminSaveErr"));
      }
    } catch {
      setErr(t("settings.adminSaveErr"));
    } finally {
      setBusy(false);
    }
  };

  const pinned = counts?.pinned ?? 0;
  const noted = counts?.noted ?? 0;
  const promos = counts?.promos ?? 0;

  return (
    <div>
      <h1>{t("settings.adminBulkTitle")}</h1>
      <p className={s.lead}>{t("settings.adminBulkDesc")}</p>

      {loading && !counts ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : (
        <>
          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminBulkClientsT")}</h2>
            <p className={s.blockText}>
              {t("settings.adminBulkPinned", { count: pinned })} · {t("settings.adminBulkNoted", { count: noted })}
            </p>
            <div className={styles.promoForm}>
              <button
                type="button"
                className={styles.promoBtn}
                disabled={busy || pinned === 0}
                onClick={() =>
                  ask({
                    action: "unpin-all",
                    title: t("settings.adminBulkUnpinAllQ", {
                      count: pinned,
                      noun: bulkNoun(lang, pinned, "clients"),
                    }),
                    desc: t("settings.adminBulkUnpinAllD"),
                    okLabel: t("settings.adminClientsUnpin"),
                    danger: false,
                  })
                }
              >
                {t("settings.adminBulkUnpinAll")}
              </button>
              <button
                type="button"
                className={styles.dangerBtn}
                disabled={busy || noted === 0}
                onClick={() =>
                  ask({
                    action: "clear-notes",
                    title: t("settings.adminBulkClearNotesQ", {
                      count: noted,
                      noun: bulkNoun(lang, noted, "notes"),
                    }),
                    desc: t("settings.adminBulkClearNotesD"),
                    okLabel: t("settings.adminPromoDelete"),
                    danger: true,
                  })
                }
              >
                {t("settings.adminBulkClearNotes")}
              </button>
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminBulkPromoT")}</h2>
            <p className={s.blockText}>{t("settings.adminBulkPromos", { count: promos })}</p>
            <div className={styles.promoForm}>
              <button
                type="button"
                className={styles.dangerBtn}
                disabled={busy || promos === 0}
                onClick={() =>
                  ask({
                    action: "delete-promos",
                    title: t("settings.adminBulkDeletePromosQ", {
                      count: promos,
                      noun: bulkNoun(lang, promos, "promos"),
                    }),
                    desc: t("settings.adminBulkDeletePromosD"),
                    okLabel: t("settings.adminPromoDelete"),
                    danger: true,
                  })
                }
              >
                {t("settings.adminBulkDeletePromos")}
              </button>
            </div>
          </div>
        </>
      )}

      {err ? (
        <p className={styles.promoError} role="alert">
          {err}
        </p>
      ) : null}
      {done ? <p className={s.inlineOk}>{done}</p> : null}

      {confirm ? (
        <Modal onClose={() => setConfirm(null)} label="Закрыть">
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{confirm.title}</h3>
          <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>{confirm.desc}</p>
          <div style={{ display: "flex", gap: 14, marginTop: 20, justifyContent: "flex-end" }}>
            <button type="button" className={styles.ghostPill} onClick={() => setConfirm(null)}>
              Отмена
            </button>
            {confirm.danger ? (
              <button type="button" className={styles.dangerBtn} onClick={() => void onConfirm()} disabled={busy}>
                {confirm.okLabel}
              </button>
            ) : (
              <Button variant="primary" onClick={() => void onConfirm()} disabled={busy}>
                {confirm.okLabel}
              </Button>
            )}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function PromoSection() {
  const { t } = useLanguage();
  const [promos, setPromos] = useState<Array<{ id: string; code: string; amountCents: number; active: boolean; deleted?: boolean; usedByAccountIds: string[] }>>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/promo", { cache: "no-store" });
      const d = await r.json();
      if (d.ok) setPromos(d.promos ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const onCreate = async () => {
    setErr(null);
    const c = code.trim().toUpperCase();
    const cents = Number(amount);
    if (!/^[A-Z0-9_-]{3,20}$/.test(c)) {
      setErr("Код 3-20 символов A-Z 0-9 _ -");
      return;
    }
    if (!Number.isFinite(cents) || cents < 100) {
      setErr(t("settings.adminPromoAmountPh"));
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/admin/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: c, amountCents: Math.floor(cents) }),
      });
      const d = await r.json();
      if (!d.ok) {
        setErr(d.code === "CODE_TAKEN" ? "Код уже существует" : d.code ?? "Ошибка");
        return;
      }
      setCode("");
      setAmount("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const [pending, setPending] = useState<{ id: string; code: string } | null>(null);

  const onDelete = async () => {
    if (!pending) return;
    await fetch("/api/admin/promo", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: pending.id }),
    });
    setPending(null);
    await load();
  };

  return (
    <div>
      <h1>{t("settings.adminPromoTitle")}</h1>
      <p className={s.lead}>{t("settings.adminPromoDesc")}</p>

      <div className={styles.promoForm}>
        <input className={styles.promoInput} placeholder={t("settings.adminPromoCodePh")} value={code} onChange={(e) => setCode(e.target.value)} />
        <input className={styles.promoInput} placeholder={t("settings.adminPromoAmountPh")} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" />
        <button type="button" className={styles.promoBtn} onClick={onCreate} disabled={busy}>
          {t("settings.adminPromoCreate")}
        </button>
      </div>
      {err ? <p className={styles.promoError}>{err}</p> : null}

      {loading ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : promos.length === 0 ? (
        <p className={styles.empty}>{t("settings.adminPromoEmpty")}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Код</th>
                <th>Сумма</th>
                <th>Статус</th>
                <th>{t("settings.adminPromoActivations")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id} style={p.deleted ? { opacity: 0.5 } : undefined}>
                  <td>{p.code}</td>
                  <td>${(p.amountCents / 100).toFixed(2)}</td>
                  <td>
                    <span className={p.deleted ? styles.badgeDel : p.active ? styles.badgeActive : styles.badgeOff}>
                      {p.deleted ? t("settings.adminPromoDeleted") : p.active ? t("settings.adminPromoActive") : "Выкл"}
                    </span>
                  </td>
                  <td>{p.usedByAccountIds.length}</td>
                  <td>
                    {!p.deleted ? (
                      <button type="button" className={styles.deleteBtn} onClick={() => setPending(p)}>
                        {t("settings.adminPromoDelete")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pending ? (
        <Modal onClose={() => setPending(null)} label="Закрыть">
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Удалить {pending.code}?</h3>
          <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>
            Промокод станет помечен как «Удалён», но останется в таблице для истории.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Отмена
            </Button>
            <Button variant="primary" onClick={onDelete}>
              Удалить
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

/** Дефолты внешнего вида — 1-в-1 с GET /api/admin/appearance */
interface AppearanceDTO {
  defaultTheme: Theme;
  autoThemeEnabled: boolean;
  dayStart: number;
  dayEnd: number;
  defaultAccent: string;
  defaultLang: Lang;
  glassHeader: boolean;
  logging: "basic" | "advanced" | "extended";
  minDepositCents: number;
  maxDepositCents: number;
  minWithdrawCents: number;
  maxWithdrawCents: number;
  defaultCurrency: Currency;
  unsavedGuard: boolean;
  notifySound: boolean;
  discordLogging: boolean;
  discordWebhook: string;
  sidebarTextWhite: boolean;
  sidebarFontWeight: 400 | 450 | 500;
}

/** Код ошибки PUT → текст (контракт: тексты только на фронте, см. server/http.ts) */
function appearanceErrorText(t: (key: string) => string, code: string): string {
  if (code === "INVALID_THEME" || code === "INVALID_AUTO" || code === "INVALID_HOURS" || code === "INVALID_ACCENT" || code === "INVALID_LANG" || code === "INVALID_GLASS" || code === "INVALID_LOGGING" || code === "INVALID_LIMITS" || code === "INVALID_CURRENCY" || code === "INVALID_GUARD" || code === "INVALID_SOUND" || code === "INVALID_DISCORD" || code === "REQUIRED") {
    return t("settings.adminCheckFields");
  }
  return t("settings.adminSaveErr");
}

/**
 * Грязь формы для сторожа: baseline — снимок при загрузке/сохранении,
 * расхождение с ним — в стор. Тумблер сторожа тоже берём из данных
 * (обе формы грузят одну строку — значение одно).
 */
function useDirtyForm(key: string, data: AppearanceDTO | null, baseline: string | null): void {
  useEffect(() => {
    setSectionDirty(key, !!data && !!baseline && JSON.stringify(data) !== baseline);
  }, [key, data, baseline]);
  useEffect(() => {
    if (data) setGuard(data.unsavedGuard);
  }, [data]);
}

function AdminCustomizeSection() {
  const { t } = useLanguage();
  const [data, setData] = useState<AppearanceDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Снимок чистого состояния для сторожа несохранённого
  const [baseline, setBaseline] = useState<string | null>(null);

  // Тост справа снизу как в профиле, авто-скрытие 3с
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/appearance", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d.ok && d.appearance) {
          setData(d.appearance as AppearanceDTO);
          setBaseline(JSON.stringify(d.appearance));
        } else setLoadErr(true);
      })
      .catch(() => alive && setLoadErr(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  useDirtyForm("customize", data, baseline);

  // Сохранять нечего — кнопка гаснет (та же проверка, что у сторожа)
  const customizeDirty = !!data && !!baseline && JSON.stringify(data) !== baseline;

  const patch = (p: Partial<AppearanceDTO>) => {
    setData((d) => (d ? { ...d, ...p } : d));
    setErr(null);
  };

  const onSave = async () => {
    if (!data || saving) return;
    // Клиентская проверка часов до запроса (сервер перепроверит строго)
    if (!Number.isInteger(data.dayStart) || !Number.isInteger(data.dayEnd) || data.dayStart < 0 || data.dayStart > 23 || data.dayEnd < 0 || data.dayEnd > 23 || data.dayStart === data.dayEnd) {
      setErr(t("settings.adminCheckFields"));
      return;
    }
    setSaving(true);
    setErr(null);
    setToast(null);
    try {
      const r = await fetch("/api/admin/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const d = await r.json();
      if (d.ok && d.appearance) {
        setData(d.appearance as AppearanceDTO);
        setBaseline(JSON.stringify(d.appearance));
        showToast(t("settings.adminSaved"));
      } else {
        setErr(appearanceErrorText(t, d.code ?? "INTERNAL"));
      }
    } catch {
      setErr(appearanceErrorText(t, "INTERNAL"));
    } finally {
      setSaving(false);
    }
  };

  const setHour = (key: "dayStart" | "dayEnd", raw: string) => {
    if (raw.trim() === "") return; // пустое поле — не трогаем, проверка поругается при сохранении
    const n = Number(raw);
    if (Number.isInteger(n)) patch({ [key]: n } as Partial<AppearanceDTO>);
  };

  const customAccent = !!data && !(ACCENT_PRESETS as readonly string[]).includes(data.defaultAccent.toLowerCase());

  return (
    <div>
      <h1>{t("settings.adminCustomizeTitle")}</h1>
      <p className={s.lead}>{t("settings.adminCustomizeDesc")}</p>

      {loading ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : loadErr || !data ? (
        <p className={styles.promoError}>{t("settings.adminSaveErr")}</p>
      ) : (
        <>
          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminDefThemeT")}</h2>
            <p className={s.blockText}>{t("settings.adminDefThemeD")}</p>
            <div className={styles.periods} role="group" aria-label={t("settings.adminDefThemeT")}>
              {(["dark", "light"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={data.defaultTheme === v}
                  className={cn(styles.pill, data.defaultTheme === v && styles.pillActive)}
                  onClick={() => patch({ defaultTheme: v })}
                >
                  {v === "dark" ? t("settings.adminThemeDark") : t("settings.adminThemeLight")}
                </button>
              ))}
            </div>
          </div>

          <div className={s.block}>
            <button
              type="button"
              role="switch"
              aria-checked={data.autoThemeEnabled}
              className={s.switch}
              onClick={() => patch({ autoThemeEnabled: !data.autoThemeEnabled })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>{t("settings.adminAutoT")}</p>
                <p className={s.switchDesc}>{t("settings.adminAutoD")}</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.autoThemeEnabled ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.autoThemeEnabled && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
            {data.autoThemeEnabled ? (
              <div className={styles.promoForm}>
                <input
                  className={styles.promoInput}
                  type="number"
                  min={0}
                  max={23}
                  step={1}
                  aria-label={t("settings.adminDayStart")}
                  placeholder={t("settings.adminDayStart")}
                  value={data.dayStart}
                  onChange={(e) => setHour("dayStart", e.target.value)}
                />
                <input
                  className={styles.promoInput}
                  type="number"
                  min={0}
                  max={23}
                  step={1}
                  aria-label={t("settings.adminDayEnd")}
                  placeholder={t("settings.adminDayEnd")}
                  value={data.dayEnd}
                  onChange={(e) => setHour("dayEnd", e.target.value)}
                />
              </div>
            ) : null}
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminDefAccentT")}</h2>
            <p className={s.blockText}>{t("settings.adminDefAccentD")}</p>
            <div className={s.accentRow} role="group" aria-label={t("settings.adminDefAccentT")}>
              {ACCENT_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-pressed={data.defaultAccent.toLowerCase() === hex}
                  aria-label={hex}
                  className={cn(s.accentDotBtn, data.defaultAccent.toLowerCase() === hex && s.accentDotActive)}
                  style={{ background: hex, color: hex }}
                  onClick={() => patch({ defaultAccent: hex })}
                />
              ))}
              <label
                className={cn(s.accentDotBtn, s.accentCustom, customAccent && s.accentDotActive)}
                style={customAccent ? { borderColor: data.defaultAccent } : undefined}
              >
                <svg className={s.accentCustomIcon} viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="7" cy="7" r="3.2" fill="#ef4444" />
                  <circle cx="17" cy="7" r="3.2" fill="#eab308" />
                  <circle cx="12" cy="12" r="3.2" fill="#22c55e" />
                  <circle cx="7" cy="17" r="3.2" fill="#3b82f6" />
                  <circle cx="17" cy="17" r="3.2" fill="#8b5cf6" />
                  <circle cx="12" cy="5" r="2" fill="#f97316" />
                  <circle cx="12" cy="19" r="2" fill="#06b6d4" />
                </svg>
                <input
                  type="color"
                  value={/^#[0-9a-f]{6}$/i.test(data.defaultAccent) ? data.defaultAccent : "#0786ff"}
                  onChange={(e) => patch({ defaultAccent: e.target.value })}
                  className={s.accentColorInput}
                  aria-label="custom"
                />
              </label>
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminDefLangT")}</h2>
            <p className={s.blockText}>{t("settings.adminDefLangD")}</p>
            <div className={s.langGrid} role="group" aria-label={t("settings.adminDefLangT")}>
              {LANGS.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={data.defaultLang === l}
                  className={cn(s.langBtn, data.defaultLang === l && s.langBtnActive)}
                  onClick={() => patch({ defaultLang: l })}
                >
                  {LANG_NAMES[l]}
                </button>
              ))}
            </div>
          </div>

          <div className={s.block}>
            <button
              type="button"
              role="switch"
              aria-checked={data.glassHeader}
              className={s.switch}
              onClick={() => patch({ glassHeader: !data.glassHeader })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>{t("settings.adminGlassT")}</p>
                <p className={s.switchDesc}>{t("settings.adminGlassD")}</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.glassHeader ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.glassHeader && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminCurrencyT")}</h2>
            <p className={s.blockText}>{t("settings.adminCurrencyD")}</p>
            <div className={s.langGrid} role="group" aria-label={t("settings.adminCurrencyT")}>
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={data.defaultCurrency === c}
                  className={cn(s.langBtn, data.defaultCurrency === c && s.langBtnActive)}
                  onClick={() => patch({ defaultCurrency: c })}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>Сайдбар</h2>
            <p className={s.blockText}>Цвет и жирность текста в левой рейке — применяется ко всем сразу, даже уже залогиненным.</p>
            <button
              type="button"
              role="switch"
              aria-checked={data.sidebarTextWhite}
              className={s.switch}
              onClick={() => patch({ sidebarTextWhite: !data.sidebarTextWhite })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>Белый текст</p>
                <p className={s.switchDesc}>Выкл — серый как раньше, вкл — белый</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.sidebarTextWhite ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.sidebarTextWhite && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
            <div className={styles.periods} role="group" aria-label="Жирность" style={{ marginTop: 12 }}>
              {([400, 450, 500] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-pressed={data.sidebarFontWeight === w}
                  className={cn(styles.pill, data.sidebarFontWeight === w && styles.pillActive)}
                  onClick={() => patch({ sidebarFontWeight: w })}
                >
                  {w === 400 ? "Тонкий 400" : w === 450 ? "Средний 450" : "Стандарт 500"}
                </button>
              ))}
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminPreviewT")}</h2>
            <p className={s.blockText}>{t("settings.adminPreviewD")}</p>
            <div className={s.rows}>
              <div className={s.row}>
                <span className={s.rowLabel}>{t("settings.adminDefThemeT")}</span>
                <span className={s.rowValue}>
                  {data.defaultTheme === "dark" ? t("settings.adminThemeDark") : t("settings.adminThemeLight")}
                  {data.autoThemeEnabled ? ` · ${data.dayStart}:00–${data.dayEnd}:00` : ""}
                </span>
              </div>
              <div className={s.row}>
                <span className={s.rowLabel}>{t("settings.adminDefAccentT")}</span>
                <span className={s.rowValue}>
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: 14,
                      height: 14,
                      borderRadius: "50%",
                      background: data.defaultAccent,
                      verticalAlign: "-2px",
                      marginRight: 8,
                    }}
                  />
                  {data.defaultAccent}
                </span>
              </div>
              <div className={s.row}>
                <span className={s.rowLabel}>{t("settings.adminDefLangT")}</span>
                <span className={s.rowValue}>{LANG_NAMES[data.defaultLang]}</span>
              </div>
              <div className={s.row}>
                <span className={s.rowLabel}>{t("settings.adminCurrencyT")}</span>
                <span className={s.rowValue}>{data.defaultCurrency}</span>
              </div>
              <div className={s.row}>
                <span className={s.rowLabel}>Сайдбар</span>
                <span className={s.rowValue}>
                  {data.sidebarTextWhite ? "Белый" : "Серый"} · {data.sidebarFontWeight}
                </span>
              </div>
            </div>
          </div>

          {err ? (
            <p className={styles.promoError} role="alert">
              {err}
            </p>
          ) : null}
          <button type="button" className={styles.promoBtn} style={{ marginTop: 16 }} onClick={onSave} disabled={saving || !customizeDirty}>
            {t("settings.saveBtn")}
          </button>
        </>
      )}
      {toast ? (
        <div className={s.toast} role="status" aria-live="polite">
          <span>{toast}</span>
          <Icon name="check" size={18} />
        </div>
      ) : null}
    </div>
  );
}

function AdminSettingsSection() {
  const { t } = useLanguage();
  const [data, setData] = useState<AppearanceDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Снимок чистого состояния для сторожа несохранённого
  const [baseline, setBaseline] = useState<string | null>(null);

  // Тост справа снизу как в профиле, авто-скрытие 3с
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/appearance", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d.ok && d.appearance) {
          setData(d.appearance as AppearanceDTO);
          setBaseline(JSON.stringify(d.appearance));
        } else setLoadErr(true);
      })
      .catch(() => alive && setLoadErr(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  useDirtyForm("settings", data, baseline);

  // Сохранять нечего — кнопка гаснет (та же проверка, что у сторожа)
  const settingsDirty = !!data && !!baseline && JSON.stringify(data) !== baseline;

  const patch = (p: Partial<AppearanceDTO>) => {
    setData((d) => (d ? { ...d, ...p } : d));
    setErr(null);
  };

  // Ввод лимита: только цифры, как набрал (пробелы и мусор режем).
  // Копейки не поддерживаем специально: лимиты — круглые суммы.
  const setLimit = (key: "minDepositCents" | "maxDepositCents" | "minWithdrawCents" | "maxWithdrawCents", raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    if (digits === "") return;
    patch({ [key]: Number(digits) * 100 } as Partial<AppearanceDTO>);
  };
  // Показ: группируем тысячи пробелами (10 000 000), парсинг выше пробелы ест
  const limitText = (cents: number) =>
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(cents / 100));

  const onSave = async () => {
    if (!data || saving) return;
    // Клиентская проверка пар мин/макс (сервер перепроверит строго)
    if (data.minDepositCents > data.maxDepositCents || data.minWithdrawCents > data.maxWithdrawCents) {
      setErr(t("settings.adminCheckFields"));
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const d = await r.json();
      if (d.ok && d.appearance) {
        setData(d.appearance as AppearanceDTO);
        setBaseline(JSON.stringify(d.appearance));
        showToast(t("settings.adminSaved"));
      } else {
        setErr(appearanceErrorText(t, d.code ?? "INTERNAL"));
      }
    } catch {
      setErr(appearanceErrorText(t, "INTERNAL"));
    } finally {
      setSaving(false);
    }
  };

  const logModes = [
    { id: "basic", labelKey: "settings.adminLogBasic" },
    { id: "advanced", labelKey: "settings.adminLogAdvanced" },
    { id: "extended", labelKey: "settings.adminLogExtended" },
  ] as const;

  return (
    <div>
      <h1>{t("settings.adminSettingsTitle")}</h1>
      <p className={s.lead}>{t("settings.adminSettingsDesc")}</p>

      {loading ? (
        <div className={s.skeleton} style={{ height: 120, marginTop: 20 }} />
      ) : loadErr || !data ? (
        <p className={styles.promoError}>{t("settings.adminSaveErr")}</p>
      ) : (
        <>
          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminLogT")}</h2>
            <p className={s.blockText}>{t("settings.adminLogD")}</p>
            <div className={styles.periods} role="group" aria-label={t("settings.adminLogT")}>
              {logModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={data.logging === m.id}
                  className={cn(styles.pill, data.logging === m.id && styles.pillActive)}
                  onClick={() => patch({ logging: m.id })}
                >
                  {t(m.labelKey)}
                </button>
              ))}
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminLimDepT")}</h2>
            <p className={s.blockText}>{t("settings.adminLimD", { currency: data.defaultCurrency })}</p>
            <div className={styles.promoForm}>
              <div className={styles.limitField}>
                <input
                  className={styles.promoInput}
                  type="text"
                  inputMode="numeric"
                  aria-label={t("settings.adminLimMinPh")}
                  placeholder={t("settings.adminLimMinPh")}
                  value={limitText(data.minDepositCents)}
                  onChange={(e) => setLimit("minDepositCents", e.target.value)}
                />
                <span className={styles.limitCode} aria-hidden="true">
                  {data.defaultCurrency}
                </span>
              </div>
              <div className={styles.limitField}>
                <input
                  className={styles.promoInput}
                  type="text"
                  inputMode="numeric"
                  aria-label={t("settings.adminLimMaxPh")}
                  placeholder={t("settings.adminLimMaxPh")}
                  value={limitText(data.maxDepositCents)}
                  onChange={(e) => setLimit("maxDepositCents", e.target.value)}
                />
                <span className={styles.limitCode} aria-hidden="true">
                  {data.defaultCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className={s.block}>
            <h2 className={s.blockTitle}>{t("settings.adminLimWdT")}</h2>
            <p className={s.blockText}>{t("settings.adminLimD", { currency: data.defaultCurrency })}</p>
            <div className={styles.promoForm}>
              <div className={styles.limitField}>
                <input
                  className={styles.promoInput}
                  type="text"
                  inputMode="numeric"
                  aria-label={t("settings.adminLimMinPh")}
                  placeholder={t("settings.adminLimMinPh")}
                  value={limitText(data.minWithdrawCents)}
                  onChange={(e) => setLimit("minWithdrawCents", e.target.value)}
                />
                <span className={styles.limitCode} aria-hidden="true">
                  {data.defaultCurrency}
                </span>
              </div>
              <div className={styles.limitField}>
                <input
                  className={styles.promoInput}
                  type="text"
                  inputMode="numeric"
                  aria-label={t("settings.adminLimMaxPh")}
                  placeholder={t("settings.adminLimMaxPh")}
                  value={limitText(data.maxWithdrawCents)}
                  onChange={(e) => setLimit("maxWithdrawCents", e.target.value)}
                />
                <span className={styles.limitCode} aria-hidden="true">
                  {data.defaultCurrency}
                </span>
              </div>
            </div>
          </div>

          <div className={s.block}>
            <button
              type="button"
              role="switch"
              aria-checked={data.notifySound}
              className={s.switch}
              onClick={() => patch({ notifySound: !data.notifySound })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>{t("settings.adminSoundT")}</p>
                <p className={s.switchDesc}>{t("settings.adminSoundD")}</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.notifySound ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.notifySound && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
          </div>

          <div className={s.block}>
            <button
              type="button"
              role="switch"
              aria-checked={data.discordLogging}
              className={s.switch}
              onClick={() => patch({ discordLogging: !data.discordLogging })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>{t("settings.adminDiscordT")}</p>
                <p className={s.switchDesc}>{t("settings.adminDiscordD")}</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.discordLogging ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.discordLogging && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
            {data.discordLogging ? (
              <div className={styles.promoForm}>
                <input
                  className={styles.promoInput}
                  type="url"
                  inputMode="url"
                  placeholder={t("settings.adminDiscordPh")}
                  aria-label={t("settings.adminDiscordPh")}
                  value={data.discordWebhook}
                  onChange={(e) => patch({ discordWebhook: e.target.value })}
                />
              </div>
            ) : null}
          </div>

          <div className={s.block}>
            <button
              type="button"
              role="switch"
              aria-checked={data.unsavedGuard}
              className={s.switch}
              onClick={() => patch({ unsavedGuard: !data.unsavedGuard })}
            >
              <span className={s.switchMeta}>
                <p className={s.switchTitle}>{t("settings.adminGuardT")}</p>
                <p className={s.switchDesc}>{t("settings.adminGuardD")}</p>
              </span>
              <span className={s.switchRight}>
                <span className={s.switchState}>{data.unsavedGuard ? t("settings.on") : t("settings.off")}</span>
                <span className={cn(s.track, data.unsavedGuard && s.trackOn)} aria-hidden="true">
                  <span className={s.knob} />
                </span>
              </span>
            </button>
          </div>

          {err ? (
            <p className={styles.promoError} role="alert">
              {err}
            </p>
          ) : null}
          <button type="button" className={styles.promoBtn} style={{ marginTop: 16 }} onClick={onSave} disabled={saving || !settingsDirty}>
            {t("settings.saveBtn")}
          </button>
        </>
      )}
      {toast ? (
        <div className={s.toast} role="status" aria-live="polite">
          <span>{toast}</span>
          <Icon name="check" size={18} />
        </div>
      ) : null}
    </div>
  );
}

export function AdminScreen({ initialSection }: { initialSection: AdminSection | null }) {
  const { t } = useLanguage();
  const router = useRouter();
  const params = useSearchParams();
  // Стартуем СРАЗУ с серверного значения (?section= прочитан в page.tsx) —
  // первый кадр уже правильный, мигания дефолтной статистики нет.
  const [section, setSection] = useState<AdminSection>(initialSection ?? "stats");
  // Голый /admin без query: сервер не знает последний раздел (он в localStorage) —
  // показываем нейтральный скелетон, пока эффект не подставит запомненное.
  // Чужой раздел при этом не подсвечивается вообще.
  const [ready, setReady] = useState(initialSection !== null);

  // Query — истина (назад/вперёд в браузере тоже), без query — запомненное.
  useEffect(() => {
    const fromQuery = parseAdminSection(params.get("section"));
    if (fromQuery) {
      setSection(fromQuery);
      storeAdminSection(fromQuery);
      setReady(true);
      return;
    }
    const stored = readStoredAdminSection();
    setSection(stored ?? "stats");
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const switchSection = (id: AdminSection) => {
    // Грязные правки в настройках/кастомизации — красивая модалка, иначе сгорят
    if (isBlocked()) {
      requestConfirm(() => switchSection(id));
      return;
    }
    setSection(id);
    storeAdminSection(id);
    // replace без скролла: URL запоминает раздел, история не засоряется
    router.replace(`/admin?section=${id}`, { scroll: false });
  };

  if (!ready) {
    return (
      <div className={cn("container", s.layout)}>
        <UnsavedGuard />
        <aside>
          <p className={s.sideTitle}>{t("nav.admin")}</p>
        </aside>
        <div className={s.content}>
          <div className={s.skeleton} style={{ height: 200 }} />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("container", s.layout)}>
      <UnsavedGuard />
      <aside>
        <p className={s.sideTitle}>{t("nav.admin")}</p>
        <nav className={s.sideNav}>
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={cn(s.sideLink, styles.sideBtn, section === sec.id && s.active)}
              onClick={() => switchSection(sec.id)}
            >
              <Icon name={sec.icon} size={19} />
              {t(sec.labelKey)}
            </button>
          ))}
        </nav>
      </aside>

      <div className={s.content}>
        {section === "stats" ? <StatsSection /> : null}
        {section === "clients" ? <ClientsSection /> : null}
        {section === "bulk" ? <BulkSection /> : null}
        {section === "promo" ? <PromoSection /> : null}
        {section === "settings" ? <AdminSettingsSection /> : null}
        {section === "customize" ? <AdminCustomizeSection /> : null}
      </div>
    </div>
  );
}
