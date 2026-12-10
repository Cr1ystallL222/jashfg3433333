/**
 * Страница настроек (`/settings?section=`): сайдбар + контент.
 *
 * Секция из query (дефолт — `security`, как на скрине оригинала).
 * Без query — последний открытый раздел (голый `/settings` из меню
 * возвращает туда, где были, а не сбрасывает). Query всегда главнее —
 * ссылки с `?section=` работают как раньше.
 * Рабочие: Profile (данные аккаунта), Notifications (тоглы в localStorage —
 * их уважают бейдж и шторка), Customize (тема + язык), Security (выход
 * на всех устройствах через POST /api/auth/logout-all). Кошельки —
 * честная заглушка «скоро», а не мёртвая кнопка.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { PixelAvatar, PixelBanner } from "@/shared/ui/PixelAvatar";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useSession } from "@/features/auth/useSession";
import { profileErrorText } from "@/features/profile/profile-errors";
import { isValidLogin } from "@/shared/lib/validators";
import { ThemeToggle } from "@/features/theme/ThemeToggle";
import { LANGS } from "@/shared/i18n/dictionaries";
import { CURRENCIES, CURRENCY_SYMBOLS } from "@/shared/config/currencies";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { NAMES as LANG_NAMES } from "@/features/language/LanguageSwitcher";
import { getPrefs, setPrefs } from "@/features/notifications/notif-prefs";
import { WalletsSection } from "./WalletsSection";
import { ACCENT_PRESETS } from "@/shared/accent/accent";
import { useAccent } from "@/shared/accent/AccentProvider";
import { cn } from "@/shared/lib/cn";
import styles from "./SettingsPage.module.css";
import { useRef } from "react";

type Section = "profile" | "wallets" | "notifications" | "customize" | "security";

const SECTIONS: { id: Section; labelKey: string; icon: IconName }[] = [
  { id: "profile", labelKey: "settings.profile", icon: "user" },
  { id: "wallets", labelKey: "settings.wallets", icon: "layers" },
  { id: "notifications", labelKey: "settings.notifications", icon: "bell" },
  { id: "customize", labelKey: "settings.customize", icon: "sun" },
  { id: "security", labelKey: "settings.security", icon: "shield" },
];

const SECTION_IDS = new Set<string>(SECTIONS.map((s) => s.id));

/** Последний открытый раздел (голый /settings без query) */
const SETTINGS_SECTION_KEY = "opensea-settings-section";

function readLastSection(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const v = window.localStorage.getItem(SETTINGS_SECTION_KEY);
    return v && SECTION_IDS.has(v) ? v : null;
  } catch {
    return null;
  }
}

function sectionFrom(value: string | null): Section {
  return value && SECTION_IDS.has(value) ? (value as Section) : "security";
}

/** Безопасность: выход на всех устройствах (рабочий, через API) */
function SecuritySection() {
  const { t } = useLanguage();
  const { logout } = useSession();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");

  const onLogoutAll = async () => {
    if (state === "busy" || state === "done") return;
    setState("busy");
    try {
      const res = await fetch("/api/auth/logout-all", { method: "POST" });
      const data = (await res.json()) as { ok: boolean };
      if (!data.ok) {
        setState("error");
        return;
      }
      setState("done");
      await logout(); // чистим cookie/стейт текущей сессии
      router.push("/login");
    } catch {
      setState("error");
    }
  };

  return (
    <div>
      <h1>{t("settings.secTitle")}</h1>
      <p className={styles.lead}>{t("settings.secSub")}</p>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>{t("settings.logoutAllT")}</h2>
        <p className={styles.blockText}>{t("settings.logoutAllD")}</p>
        <button
          type="button"
          className={styles.pillBtn}
          onClick={onLogoutAll}
          disabled={state === "busy" || state === "done"}
        >
          <Icon name="logout" size={16} />
          {state === "busy" ? t("settings.loggingOut") : t("settings.logoutAllBtn")}
        </button>
        {state === "done" ? <p className={styles.inlineOk}>{t("settings.loggedOut")}</p> : null}
        {state === "error" ? (
          <p className={styles.inlineError} role="alert">
            {t("settings.logoutErr")}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Профиль: Edit Profile как в оригинале (баннер, аватар, поля, save) */
function ProfileSection() {
  const { t } = useLanguage();
  const { refresh } = useSession();
  const [login, setLogin] = useState("");
  const [bio, setBio] = useState("");
  const [url, setUrl] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string>("");
  const [avatarImage, setAvatarImage] = useState<string | null>(null);
  const [bannerImage, setBannerImage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // Исходные значения для детекта изменений (кнопка димится, пока править нечего)
  const [initial, setInitial] = useState({ login: "", bio: "", url: "" });
  const [fieldError, setFieldError] = useState<{ field: string; text: string } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Тост справа снизу как на скрине, авто-скрытие 3с
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };
  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);

  // Предзаполнение из профиля; био/урл/картинки едут в PublicUser (см. accounts.table.ts)
  useEffect(() => {
    let alive = true;
    fetch("/api/profile/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d.ok || !d.profile) return;
        const u = d.profile.user as {
          id: string;
          login: string;
          email: string | null;
          bio: string;
          url: string;
          avatarImage: string | null;
          bannerImage: string | null;
        };
        setAccountId(u.id);
        setLogin(u.login);
        setBio(u.bio ?? "");
        setUrl(u.url ?? "");
        setInitial({ login: u.login, bio: u.bio ?? "", url: u.url ?? "" });
        setEmail(u.email);
        setAvatarImage(u.avatarImage ?? null);
        setBannerImage(u.bannerImage ?? null);
        setLoaded(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Цвет аватара детерминирован ID-аккаунта (один аккаунт = один рисунок навсегда, смена логина не меняет картинку)
  const avatarSeed = accountId || login || "?";
  const bannerSeed = accountId || login || "?";

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error("read failed"));
      r.readAsDataURL(file);
    });

  // Стейдж-картинок: undefined = без изменений, string = новая data:URL, null = сбросить к пикселю.
  // Применяются ТОЛЬКО по Save вместе с логином/био/урлом.
  const [pendingAvatar, setPendingAvatar] = useState<string | null | undefined>(undefined);
  const [pendingBanner, setPendingBanner] = useState<string | null | undefined>(undefined);

  const previewAvatar = pendingAvatar !== undefined ? pendingAvatar : avatarImage;
  const previewBanner = pendingBanner !== undefined ? pendingBanner : bannerImage;

  // Есть ли что сохранять: текст отличается или картинки в стейдже
  const dirty =
    login !== initial.login ||
    bio !== initial.bio ||
    url !== initial.url ||
    pendingAvatar !== undefined ||
    pendingBanner !== undefined;

  const stageImage = async (kind: "avatar" | "banner", file: File) => {
    if (!file.type.startsWith("image/")) {
      setBanner(profileErrorText(t, "INVALID_AMOUNT"));
      return;
    }
    const limit = kind === "avatar" ? 2 * 1024 * 1024 : 3 * 1024 * 1024;
    if (file.size > limit) {
      setBanner(profileErrorText(t, "INVALID_AMOUNT"));
      return;
    }
    setBanner(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      if (kind === "avatar") setPendingAvatar(dataUrl);
      else setPendingBanner(dataUrl);
    } catch {
      setBanner(profileErrorText(t, "INTERNAL"));
    }
  };

  const clearStaged = (kind: "avatar" | "banner") => {
    if (kind === "avatar") setPendingAvatar(null);
    else setPendingBanner(null);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setBanner(null);
    setSaved(false);
    if (!isValidLogin(login)) {
      setFieldError({ field: "login", text: profileErrorText(t, "INVALID_LOGIN") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: login.trim(), bio, url: url.trim() }),
      });
      const data = (await res.json()) as { ok: boolean; code?: string; field?: string };
      if (!data.ok) {
        if (data.field) setFieldError({ field: data.field, text: profileErrorText(t, data.code ?? "INTERNAL") });
        else setBanner(profileErrorText(t, data.code ?? "INTERNAL"));
        return;
      }
      if (pendingAvatar !== undefined) {
        const r = await fetch("/api/profile/avatar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: pendingAvatar }),
        });
        const d = (await r.json()) as { ok: boolean; code?: string; user?: { avatarImage: string | null; bannerImage: string | null } };
        if (!d.ok) {
          setBanner(profileErrorText(t, d.code ?? "INTERNAL"));
          return;
        }
        setAvatarImage(d.user?.avatarImage ?? null);
      }
      if (pendingBanner !== undefined) {
        const r = await fetch("/api/profile/banner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: pendingBanner }),
        });
        const d = (await r.json()) as { ok: boolean; code?: string; user?: { avatarImage: string | null; bannerImage: string | null } };
        if (!d.ok) {
          setBanner(profileErrorText(t, d.code ?? "INTERNAL"));
          return;
        }
        setBannerImage(d.user?.bannerImage ?? null);
      }
      const avatarWasStaged = pendingAvatar !== undefined;
      setPendingAvatar(undefined);
      setPendingBanner(undefined);
      setInitial({ login: login.trim(), bio, url: url.trim() });
      setSaved(true);
      await refresh();
      showToast(avatarWasStaged ? "Profile avatar successfully updated" : t("settings.savedOk"));
    } catch {
      setBanner(profileErrorText(t, "INTERNAL"));
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <div>
        <h1>{t("settings.editTitle")}</h1>
        <div className={styles.skeleton} style={{ height: 320, marginTop: 20 }} />
      </div>
    );
  }



  return (
    <div>
      {/* Баннер: превью стейджа или сохранённое, иначе пиксельный по ID; клик — выбрать файл (применится по Save) */}
      <button
        type="button"
        onClick={() => bannerRef.current?.click()}
        className={styles.bannerBtn}
        aria-label={t("settings.changeBanner")}
        disabled={busy}
      >
        {previewBanner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewBanner} alt="" className={styles.bannerImg} />
        ) : (
          <PixelBanner seed={bannerSeed} pencilSize={20} pencilOffsetX={0} pencilOffsetY={0} />
        )}
        <span className={styles.bannerPencil} aria-hidden="true">
          <Icon name="pencil" size={20} />
        </span>
      </button>
      <input
        ref={bannerRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void stageImage("banner", f);
        }}
      />

      <button
        type="button"
        onClick={() => avatarRef.current?.click()}
        className={styles.pfAvatar}
        aria-label={t("settings.changeAvatar")}
        disabled={busy}
      >
        {previewAvatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewAvatar} alt="" className={styles.pfAvatarImg} />
        ) : (
          <PixelAvatar seed={avatarSeed} size={76} withEdit editSize={18} editOffsetX={-2.1} editOffsetY={-1} />
        )}
      </button>
      <input
        ref={avatarRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void stageImage("avatar", f);
        }}
      />
      {(previewAvatar || previewBanner) && (
        <div className={styles.mediaActions}>
          {previewAvatar && (
            <button type="button" className={styles.linkBtn} onClick={() => clearStaged("avatar")} disabled={busy}>
              {t("settings.resetAvatar")}
            </button>
          )}
          {previewBanner && (
            <button type="button" className={styles.linkBtn} onClick={() => clearStaged("banner")} disabled={busy}>
              {t("settings.resetBanner")}
            </button>
          )}
        </div>
      )}

      <h1 className={styles.pfTitle}>{t("settings.editTitle")}</h1>

      <form onSubmit={onSave}>
        <label className={styles.pfField}>
          <span className={styles.pfLabel}>{t("settings.usernameLabel")}</span>
          <Input
            value={login}
            onChange={(e) => {
              setLogin(e.target.value);
              setFieldError(null);
            }}
            placeholder={t("settings.usernameLabel")}
            maxLength={30}
          />
          {fieldError?.field === "login" ? (
            <span className={styles.fieldError} role="alert">
              {fieldError.text}
            </span>
          ) : (
            <span className={styles.pfHint}>{t("settings.usernameHint")}</span>
          )}
        </label>

        <label className={styles.pfField}>
          <span className={styles.pfLabel}>{t("settings.bioLabel")}</span>
          <textarea
            className={styles.pfTextarea}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={t("settings.bioPh")}
            maxLength={160}
            rows={3}
          />
        </label>

        <label className={styles.pfField}>
          <span className={styles.pfLabel}>{t("settings.urlLabel")}</span>
          <Input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setFieldError(null);
            }}
            placeholder={t("settings.urlPh")}
            maxLength={120}
            inputMode="url"
          />
          {fieldError?.field === "url" ? (
            <span className={styles.fieldError} role="alert">
              {fieldError.text}
            </span>
          ) : (
            <span className={styles.pfHint}>{t("settings.urlHint")}</span>
          )}
        </label>

        <div className={styles.pfField}>
          <span className={styles.pfLabel}>{t("settings.emailLabel")}</span>
          <div className={styles.pfEmail}>{email || t("settings.noEmail")}</div>
        </div>

        {banner ? (
          <p className={styles.fieldError} role="alert">
            {banner}
          </p>
        ) : null}

        <Button type="submit" fullWidth disabled={busy || !dirty} className={styles.sendBtn}>
          {t("settings.saveBtn")}
        </Button>
      </form>
      {toast ? (
        <div className={styles.toast} role="status" aria-live="polite">
          <span>{toast}</span>
          <Icon name="check" size={18} />
        </div>
      ) : null}
    </div>
  );
}

/** Уведомления: два рабочих тумблера (бейдж и шторка их уважают) */
function NotificationsSection() {
  const { t } = useLanguage();
  const [prefs, setP] = useState(getPrefs);

  const toggle = (key: "support" | "system") => {
    const next = { ...prefs, [key]: !prefs[key] };
    setP(next);
    setPrefs(next);
  };

  const rows = [
    { key: "support" as const, title: t("settings.notifSupportT"), desc: t("settings.notifSupportD") },
    { key: "system" as const, title: t("settings.notifSystemT"), desc: t("settings.notifSystemD") },
  ];

  return (
    <div>
      <h1>{t("settings.notifications")}</h1>
      <div style={{ marginTop: 8 }}>
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            role="switch"
            aria-checked={prefs[row.key]}
            className={styles.switch}
            onClick={() => toggle(row.key)}
          >
            <span className={styles.switchMeta}>
              <p className={styles.switchTitle}>{row.title}</p>
              <p className={styles.switchDesc}>{row.desc}</p>
            </span>
            <span className={styles.switchRight}>
              <span className={styles.switchState}>
                {prefs[row.key] ? t("settings.on") : t("settings.off")}
              </span>
              <span className={cn(styles.track, prefs[row.key] && styles.trackOn)} aria-hidden="true">
                <span className={styles.knob} />
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Оформление: язык сеткой как в оригинале + валюта + тема + акцент */
function CustomizeSection() {
  const { t, lang, setLang } = useLanguage();
  const { accent, setAccent } = useAccent();
  const { currency, setCurrency } = useCurrency();
  return (
    <div>
      <h1>{t("settings.customize")}</h1>
      <p className={styles.lead}>{t("settings.customizeSub")}</p>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>{t("settings.language")}</h2>
        <p className={styles.blockText}>{t("settings.langDesc")}</p>
        <div className={styles.langGrid} role="group" aria-label={t("settings.language")}>
          {LANGS.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              className={cn(styles.langBtn, lang === l && styles.langBtnActive)}
              onClick={() => setLang(l)}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
        <p className={styles.langCurrent}>{t("settings.currentLang", { lang: LANG_NAMES[lang] })}</p>
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>{t("settings.currency")}</h2>
        <p className={styles.blockText}>{t("settings.currencyDesc")}</p>
        <div className={styles.langGrid} role="group" aria-label={t("settings.currency")}>
          {CURRENCIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={currency === c}
              className={cn(styles.langBtn, currency === c && styles.langBtnActive)}
              onClick={() => setCurrency(c)}
            >
              {CURRENCY_SYMBOLS[c]} {c}
            </button>
          ))}
        </div>
        <p className={styles.langCurrent}>{t("settings.currentCurrency", { currency })}</p>
      </div>

      <div className={styles.themeFull}>
        <ThemeToggle />
      </div>

      <div className={styles.block}>
        <h2 className={styles.blockTitle}>{t("settings.accent")}</h2>
        <p className={styles.blockText}>{t("settings.accentDesc")}</p>
        <div className={styles.accentRow} role="group" aria-label={t("settings.accent")}>
          {ACCENT_PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-pressed={accent.toLowerCase() === hex}
              className={cn(styles.accentDotBtn, accent.toLowerCase() === hex && styles.accentDotActive)}
              style={{ background: hex, color: hex }}
              onClick={() => setAccent(hex)}
              aria-label={hex}
            />
          ))}
          <label
            className={cn(
              styles.accentDotBtn,
              styles.accentCustom,
              !ACCENT_PRESETS.includes(accent.toLowerCase() as (typeof ACCENT_PRESETS)[number]) && styles.accentDotActive,
            )}
            style={!ACCENT_PRESETS.includes(accent.toLowerCase() as (typeof ACCENT_PRESETS)[number]) ? { borderColor: accent } : undefined}
          >
            <svg className={styles.accentCustomIcon} viewBox="0 0 24 24" aria-hidden="true">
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
              value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : "#0786ff"}
              onChange={(e) => setAccent(e.target.value)}
              className={styles.accentColorInput}
              aria-label="custom"
            />
          </label>
        </div>
      </div>
    </div>
  );
}

/** Честная заглушка неготовых разделов */
function SoonSection({ icon }: { icon: IconName }) {
  const { t } = useLanguage();
  return (
    <div>
      <div className={styles.soon}>
        <span className={styles.soonIcon}>
          <Icon name={icon} size={28} />
        </span>
        <p className={styles.soonTitle}>{t("settings.soonT")}</p>
        <p className={styles.soonText}>{t("settings.soonD")}</p>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t } = useLanguage();
  const { user, loading } = useSession();
  const params = useSearchParams();
  // Query главнее: явная ссылка ?section= всегда побеждает запомненное.
  // Запомненное читаем ТОЛЬКО после маунта: сервер localStorage не видит
  // и рисует дефолт — первый клиентский рендер обязан совпасть с сервером,
  // иначе гидрация падает (разные active-ссылки). Переключение на
  // запомненный раздел происходит эффектом уже после гидрации.
  const [last, setLast] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    setLast(readLastSection());
    setRestored(true);
  }, []);
  const section = sectionFrom(params.get("section") ?? (restored ? last : null));

  // Запоминаем каждый показанный раздел — повторный вход без query вернёт сюда
  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_SECTION_KEY, section);
    } catch {
      /* приватный режим — переживём без запоминания */
    }
  }, [section]);

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 40, paddingBottom: 48 }}>
        <div className={styles.skeleton} style={{ height: 320 }} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
        <div className={styles.guest}>
          <h1 className={styles.guestTitle}>{t("settings.guestTitle")}</h1>
          <p className={styles.guestText}>{t("settings.guestText")}</p>
          <div className={styles.guestRow}>
            <Link href="/login" className={styles.guestLogin}>
              {t("drawer.login")}
            </Link>
            <Link href="/register" className={styles.guestRegister}>
              {t("drawer.register")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const active = SECTIONS.find((s) => s.id === section) ?? SECTIONS[4];

  return (
    <div className={cn("container", styles.layout)}>
      <aside>
        <p className={styles.sideTitle}>{t("settings.title")}</p>
        <nav className={styles.sideNav}>
          {SECTIONS.map((s) => (
            <Link
              key={s.id}
              href={`/settings?section=${s.id}`}
              className={cn(styles.sideLink, s.id === section && styles.active)}
            >
              <Icon name={s.icon} size={19} />
              {t(s.labelKey)}
            </Link>
          ))}
        </nav>
      </aside>

      <div className={styles.content}>
        {section === "security" ? <SecuritySection /> : null}
        {section === "profile" ? <ProfileSection /> : null}
        {section === "notifications" ? <NotificationsSection /> : null}
        {section === "customize" ? <CustomizeSection /> : null}
        {section === "wallets" ? <WalletsSection userId={user.id} /> : null}
      </div>
    </div>
  );
}
