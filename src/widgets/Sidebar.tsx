/**
 * Десктопный сайдбар — повторяет оригинал opensea.vu:
 *
 * - Тонкая тёмная рейка слева (только иконки ~20px, без плиток-подложек),
 *   видна только на ПК. Вход живёт в шапке, поэтому кнопки «Войти» тут нет —
 *   внизу рейки, как в оригинале, иконки настроек и помощи.
 * - По наведению курсора плавно раскрывается до `var(--sidebar-w-open)`
 *   (transition width 300ms), подписи проявляются через opacity —
 *   в оригинале это классы `hover:w-[225px]` + `group-hover:opacity-100`.
 * - Раскрытая плашка ложится ПОВЕРХ контента (z-index выше шапки),
 *   контент страницы заранее сдвинут на ширину рейки (см. `.app-shell`).
 * - Подписи берутся из словарей через `t(item.labelKey)`.
 * - На мобильных (<1024px) скрыт — там работает drawer `MobileMenu`.
 */
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/shared/ui/Logo";
import { Icon } from "@/shared/ui/Icon";
import {
  adminNav,
  mainNav,
  userNav,
  sideBottomNav,
  type NavItem,
} from "@/shared/config/navigation";
import { isAdminEmail } from "@/shared/config/admin";
import { useSession } from "@/features/auth/useSession";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { cn } from "@/shared/lib/cn";
import styles from "./Sidebar.module.css";

function SideItem({ item, active }: { item: NavItem; active: boolean }) {
  const { t } = useLanguage();
  const label = t(item.labelKey);
  return (
    <Link
      href={item.href}
      title={label} // подсказка, пока рейка свёрнута
      className={cn(styles.item, active && styles.active)}
      aria-current={active ? "page" : undefined}
    >
      <span className={styles.pic}>
        <Icon name={item.icon} size={20} />
      </span>
      <span className={styles.label}>{label}</span>
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const { theme, toggle } = useTheme();
  const { user } = useSession();
  const isAdmin = isAdminEmail(user?.email);

  return (
    <>
      <aside className={styles.sidebar} aria-label="Боковое меню">
      {/* Лого-знак; подпись — только в раскрытом виде */}
      <Link href="/" className={styles.logo} title="OpenSea — на главную">
        <span className={styles.logoMark}>
          <LogoMark size={30} />
        </span>
        <span className={styles.label}>OpenSea</span>
      </Link>

      <nav className={styles.group} aria-label="Основная">
        {isAdmin ? <SideItem item={adminNav} active={pathname === "/admin" || pathname.startsWith("/admin/")} /> : null}
        {mainNav.map((item) => (
          <SideItem key={item.labelKey} item={item} active={pathname === item.href} />
        ))}
      </nav>

      <hr className={styles.divider} />

      <nav className={styles.group} aria-label="Пользователь">
        {userNav.map((item) => (
          <SideItem key={item.labelKey} item={item} active={false} />
        ))}
      </nav>

      {/* Низ рейки: тема + настройки + помощь, как в оригинале.
          Кнопка темы — иконка (солнце/луна по текущей), подпись как у всех. */}
      <nav className={styles.bottom} aria-label="Сервис">
        <button
          type="button"
          className={cn(styles.item, styles.themeBtn)}
          onClick={toggle}
          title={t("theme.toggle")}
        >
          <span className={styles.pic}>
            <Icon name={theme === "light" ? "moon" : "sun"} size={20} />
          </span>
          <span className={styles.label}>{t("theme.light")}</span>
        </button>
        {sideBottomNav.map((item) => (
          <SideItem key={item.labelKey} item={item} active={false} />
        ))}
      </nav>
    </aside>
      {/* Затемнение страницы при раскрытой рейке (только ПК, без блюра) */}
      <div className={styles.backdrop} aria-hidden="true" />
    </>
  );
}
