/**
 * Шапка сайта (sticky).
 *
 * Структура:
 * - Мобайл: [burger] [logo] ... [Войти] (навигация — в drawer `MobileMenu`).
 * - Десктоп (топбар как в оригинале): [search] [флаги] [Войти] [Регистрация]
 *   (лого и навигация живут в `Sidebar`, в шапке не дублируются).
 *
 * - Поиск — кнопка "Search OpenSea": открывает плашку `SearchModal`
 *   (тренды коллекций/токенов, табы, пилюли сетей). Клавиша `/` — тоже.
 * - «Войти» (тёмная) → /login, «Регистрация» (синяя) → /register.
 *   Стили кнопок — классы из `shared/ui/Button.module.css`.
 */
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Logo } from "@/shared/ui/Logo";
import { Icon } from "@/shared/ui/Icon";
import { cn } from "@/shared/lib/cn";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useSession } from "@/features/auth/useSession";
import { UserAvatar } from "@/features/auth/UserAvatar";
import { LanguageSwitcher } from "@/features/language/LanguageSwitcher";
import { BanBanner } from "@/features/notifications/BanBanner";
import { useUnreadCount } from "@/features/notifications/useUnreadCount";
import btn from "@/shared/ui/Button.module.css";
import styles from "./Header.module.css";

/**
 * №10: тяжёлые шторки едут не в стартовом чанке, а по первому открытию.
 * Скелетон-заглушка — только у поиска (остальные открываются сразу как
 * докачались, без промежуточного экрана).
 */
function SearchFallback(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "var(--overlay)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "12vh",
      }}
    >
      <div
        style={{
          width: "min(560px, 92vw)",
          height: 64,
          borderRadius: 16,
          background:
            "linear-gradient(90deg, var(--surface) 25%, var(--surface-2) 50%, var(--surface) 75%)",
          backgroundSize: "200% 100%",
          animation: "avatarShimmer 0.9s infinite",
        }}
      />
    </div>
  );
}

const SearchModal = dynamic(
  () => import("@/features/search/SearchModal").then((m) => m.SearchModal),
  { ssr: false, loading: () => <SearchFallback /> },
);
const NotificationsPanel = dynamic(
  () => import("@/features/notifications/NotificationsPanel").then((m) => m.NotificationsPanel),
  { ssr: false },
);
const MoneyModal = dynamic(
  () => import("@/features/profile/MoneyModal").then((m) => m.MoneyModal),
  { ssr: false },
);
const MobileMenu = dynamic(() => import("./MobileMenu").then((m) => m.MobileMenu), {
  ssr: false,
});

/** true только на ПК (≥1024px). SSR — false, гидрация не расходится. */
function subscribeViewport(onChange: () => void): () => void {
  const mq = window.matchMedia("(min-width: 1024px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribeViewport,
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => false,
  );
}

export function Header() {
  const { t } = useLanguage();
  const { user, loading, logout } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  // Выпадашка аватара: категории как на скрине (rekt229...).
  // Одна на ПК и мобайл — CSS сам прячет неактивную через desktopUser/mobileUser.
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [moneyMode, setMoneyMode] = useState<"deposit" | "withdraw" | null>(null);
  // Бейдж непрочитанных на колоколе (метка чтения — в localStorage)
  const { count: unread, refresh: refreshUnread, markSeen } = useUnreadCount(user?.id);
  // Десктопный колокол возле поиска: на мобайле его нет ВООБЩЕ в DOM
  // (а не просто скрыт CSS — так надёжнее против рассинхрона стилей)
  const isDesktop = useIsDesktop();

  // Шорткат как в оригинале: клавиша `/` в любом месте — открыть поиск
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing =
        !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") setUserMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Клик мимо аватара — закрыть выпадашку
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [userMenuOpen]);

  return (
    <>
      <header className={styles.header}>
        <div className={cn("container", styles.inner)}>
          {/* Бургер — только мобайл */}
          <button
            className={styles.burger}
            aria-label={t("header.burgerAria")}
            onClick={() => setMenuOpen(true)}
            type="button"
          >
            <Icon name="burger" />
          </button>

          <Link href="/" aria-label={t("header.homeAria")} className={styles.brand}>
            <Logo />
          </Link>

          {/* Поиск — плашка как в оригинале (тренды, табы, сети) */}
          <button
            type="button"
            className={styles.search}
            onClick={() => setSearchOpen(true)}
            aria-label={t("header.searchAria")}
          >
            <span className={styles.searchIcon}>
              <Icon name="search" size={13.5} />
            </span>
            <span className={styles.searchText}>{t("header.searchPh")}</span>
            {/* Подсказка шортката: `/` — открыть поиск */}
            <kbd className={styles.kbd} title="Нажмите / для поиска">
              /
            </kbd>
          </button>

          {/* ПК: колокол возле поиска (на мобайле свой, в mobileUser) */}
          {!loading && user && isDesktop ? (
            <button
              type="button"
              className={cn(styles.iconBtn, styles.desktopBell)}
              onClick={() => {
                markSeen();
                setNotifOpen(true);
              }}
              aria-label={t("notifications.title")}
              title={t("notifications.title")}
            >
              <Icon name="bell" size={20} />
              {unread > 0 ? (
                <span className={styles.badge} aria-hidden="true">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </button>
          ) : null}

          <div className={styles.right}>
            {/* Мобайл: иконка поиска (открывает ту же плашку) */}
            <button
              type="button"
              className={styles.mobileSearch}
              onClick={() => setSearchOpen(true)}
              aria-label={t("header.searchAria")}
            >
              <Icon name="loupe" size={20} strokeWidth={1.5} />
            </button>
            <span className={styles.lang}>
              <LanguageSwitcher />
            </span>
            {/* Залогинен: чип с логином + выход. Гость: кнопки входа.
                Во время первой загрузки сессии (loading) — пусто, без прыжков. */}
            {/* Залогинен: десктоп — чип с логином, мобайл — компактные
                иконки (уведомления/кошелёк/аватар). Выход — в шторке и чипе. */}
            {!loading && user ? (
              <div ref={userMenuRef} className={styles.userWrap}>
                <span className={styles.desktopUser}>
                  {/* Аватар как в Settings/Profile + стрелка: открывает меню */}
                  <button
                    type="button"
                    className={styles.avatarBtn}
                    onClick={() => setUserMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={userMenuOpen}
                    title={user.login}
                  >
                    <UserAvatar user={user} size={28} />
                    <span className={cn(styles.chev, userMenuOpen && styles.chevOpen)}>
                      <Icon name="chevDown" size={14} />
                    </span>
                  </button>
                </span>
                <span className={styles.mobileUser}>
                  {/* Колокол открывает шторку уведомлений, а не /activity */}
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => {
                      markSeen();
                      setNotifOpen(true);
                    }}
                    aria-label={t("notifications.title")}
                    title={t("notifications.title")}
                  >
                    <Icon name="bell" size={20} />
                    {unread > 0 ? (
                      <span className={styles.badge} aria-hidden="true">
                        {unread > 9 ? "9+" : unread}
                      </span>
                    ) : null}
                  </button>
                  {/* Мобайл: аватар — сразу на профиль, без плашки */}
                  <Link
                    href="/profile"
                    className={styles.avatarBtn}
                    title={user.login}
                    aria-label={t("nav.profile")}
                  >
                    <UserAvatar user={user} size={28} />
                  </Link>
                </span>
                {userMenuOpen ? (
                  <div className={styles.avatarMenu} role="menu">
                    {/* Шапка как была — стиль не трогаем, только текст */}
                    <Link
                      href="/profile"
                      className={styles.menuHead}
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <UserAvatar user={user} size={40} />
                      <span className={styles.menuHeadMeta}>
                        <span className={styles.menuName}>{user.login}</span>
                        <span className={styles.menuSub}>{user.email ?? `ID ${user.id.slice(0, 8)}`}</span>
                      </span>
                      <span className={styles.menuHeadChev}>
                        <Icon name="arrowRight" size={16} />
                      </span>
                    </Link>

                    <hr className={styles.menuDivider} />

                    <Link
                      href="/profile"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="grid" size={20} />
                      </span>
                      {t("userMenu.profile")}
                    </Link>
                    <Link
                      href="/profile"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="image" size={20} />
                      </span>
                      {t("userMenu.myNft")}
                    </Link>
                    <button
                      type="button"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setMoneyMode("deposit");
                      }}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="download" size={20} />
                      </span>
                      {t("userMenu.deposit")}
                    </button>
                    <button
                      type="button"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setMoneyMode("withdraw");
                      }}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="upload" size={20} />
                      </span>
                      {t("userMenu.withdraw")}
                    </button>
                    <Link
                      href="/profile"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="history" size={20} />
                      </span>
                      {t("userMenu.history")}
                    </Link>
                    <button
                      type="button"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        markSeen();
                        setNotifOpen(true);
                      }}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="bell" size={20} />
                      </span>
                      {t("userMenu.notifications")}
                    </button>
                    <Link
                      href="/support"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="chat" size={20} />
                      </span>
                      {t("userMenu.dialogs")}
                    </Link>
                    <Link
                      href="/support"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="chat" size={20} />
                      </span>
                      {t("userMenu.support")}
                    </Link>
                    <Link
                      href="/settings"
                      className={styles.avatarMenuItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.menuIcon}>
                        <Icon name="gear" size={20} />
                      </span>
                      {t("userMenu.settings")}
                    </Link>
                    <button
                      type="button"
                      className={`${styles.avatarMenuItem} ${styles.danger}`}
                      role="menuitem"
                      onClick={() => {
                        setUserMenuOpen(false);
                        void logout();
                      }}
                    >
                      <span className={`${styles.menuIcon} ${styles.menuIconFix}`}>
                        <Icon name="logout" size={20} />
                      </span>
                      {t("userMenu.logout")}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : !loading ? (
              <>
                {/* Мобайл: одна компактная кнопка (обе опции — в шторке) */}
                <span className={styles.mobileAuth}>
                  <Link href="/login" className={cn(btn.btn, btn.ghost, styles.authLink)}>
                    {t("drawer.login")}
                  </Link>
                </span>
                {/* Десктоп: пара «Войти» / «Регистрация» как в оригинале */}
                <span className={styles.desktopAuth}>
                  <Link href="/login" className={cn(btn.btn, btn.ghost, styles.authLink)}>
                    {t("drawer.login")}
                  </Link>
                  <Link href="/register" className={cn(btn.btn, btn.primary, styles.authLink)}>
                    {t("drawer.register")}
                  </Link>
                </span>
              </>
            ) : null}
          </div>
        </div>
      </header>
      <BanBanner />

      {menuOpen ? <MobileMenu onClose={() => setMenuOpen(false)} /> : null}
      {searchOpen ? <SearchModal onClose={() => setSearchOpen(false)} /> : null}
      {notifOpen ? (
        <NotificationsPanel
          onClose={() => {
            setNotifOpen(false);
            // Пока шторка была открыта, мог прилететь ответ — пересчитать бейдж
            refreshUnread();
          }}
        />
      ) : null}
      {moneyMode ? <MoneyModal mode={moneyMode} onClose={() => setMoneyMode(null)} onDone={() => {}} /> : null}
    </>
  );
}
