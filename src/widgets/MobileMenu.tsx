/**
 * Мобильное меню — боковая шторка слева НА ВСЮ ШИРИНУ экрана.
 *
 * Поведение:
 * - Выезжает слева за 500ms и перекрывает страницу целиком (без полосок),
 *   закрытие — обратно влево, откуда вылезла. Чистый слайд без фейда панели.
 * - Фон — простое затемнение БЕЗ блюра.
 * - Закрытие: крестик, клик по фону, Escape и СВАЙП ВЛЕВО по шторке
 *   (вертикальный скролл жестом не ломается — см. порог в хендлерах).
 * - Размонтирование родителем — после анимации выхода
 *   (startClose + таймер EXIT_MS).
 *
 * Начинка: лого + карточка профиля сверху (залогиненным), две группы
 * с КРУГЛЫМИ иконками, язык, внизу гостям — «Войти» / «Регистрация». Пункты при открытии
 * идут лёгким каскадом.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Logo } from "@/shared/ui/Logo";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { UserAvatar } from "@/features/auth/UserAvatar";
import { adminNav, mainNav, userNav } from "@/shared/config/navigation";
import { isAdminEmail } from "@/shared/config/admin";
import { useSession } from "@/features/auth/useSession";
import { ThemeToggle } from "@/features/theme/ThemeToggle";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import styles from "./MobileMenu.module.css";

/** Дистанция свайпа влево, после которой шторка закрывается */
const SWIPE_CLOSE_PX = 90;
/** Длительность анимации выхода — должна совпадать с transition в CSS */
const EXIT_MS = 500;
/** Шаг каскада пунктов при открытии (лёгкий, чтобы не дёргало) */
const STAGGER_MS = 25;

function Item({
  href,
  icon,
  label,
  index,
  shown,
  onNavigate,
}: {
  href: string;
  icon: IconName;
  label: string;
  /** Порядковый номер для каскадной задержки */
  index: number;
  /** Шторка полностью открыта — запускаем каскад */
  shown: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      className={cn(styles.item, shown && styles.itemShown)}
      style={{ transitionDelay: shown ? `${Math.min(index * STAGGER_MS, 200)}ms` : "0ms" }}
      onClick={onNavigate}
    >
      <span className={styles.tile}>
        <Icon name={icon} size={20} />
      </span>
      <span>{label}</span>
    </Link>
  );
}

export function MobileMenu({ onClose }: { onClose: () => void }) {
  const { t } = useLanguage();
  const { user, loading, logout } = useSession();

  // `entered` — конец анимации входа, `leaving` — идёт анимация выхода
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const drawerRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  // Флаг выхода в ref — нужен внутри нативных touch-хендлеров без переподписок
  const leavingRef = useRef(false);
  const exitTimer = useRef<number | null>(null);

  /** Плавно уехать влево и только потом размонтироваться */
  const startClose = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    setEntered(false);
    exitTimer.current = window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  const startCloseRef = useRef(startClose);
  startCloseRef.current = startClose;

  // Анимация входа: два rAF, чтобы браузер успел применить начальный transform
  useEffect(() => {
    const raf1 = requestAnimationFrame(() =>
      requestAnimationFrame(() => setEntered(true)),
    );
    return () => cancelAnimationFrame(raf1);
  }, []);

  // Блокировка скролла фона + закрытие по Escape + чистка таймера
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") startCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      if (exitTimer.current !== null) window.clearTimeout(exitTimer.current);
    };
  }, []);

  // Свайп влево для закрытия (нативные слушатели: нужен non-passive move,
  // чтобы гасить конкурирующий скролл только на горизонтальном жесте)
  useEffect(() => {
    const el = drawerRef.current;
    if (!el) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;
    let isHorizontal = false;

    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
      isHorizontal = false;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking || leavingRef.current) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      // Ждём выраженный жест, чтобы не мешать тапам и скроллу
      if (!isHorizontal) {
        if (Math.abs(dx) < 12) return;
        isHorizontal = true;
        // Вертикальный жест — это скролл меню, шторку не трогаем
        if (Math.abs(dy) > Math.abs(dx)) {
          tracking = false;
          return;
        }
      }
      // Шторка слева: вправо её тянуть некуда, реагируем только на движение влево
      if (dx > 0) return;

      e.preventDefault(); // гасим скролл, пока идёт горизонтальный свайп
      el.style.transition = "none"; // шторка следует за пальцем 1-в-1
      el.style.transform = `translateX(${dx}px)`;
      // Затемнение гаснет пропорционально уходу шторки
      if (backdropRef.current) {
        backdropRef.current.style.opacity = String(Math.max(0, 1 + dx / 320));
      }
    };

    const onEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      // Возвращаем управление CSS-переходам
      el.style.transition = "";
      el.style.transform = "";
      if (backdropRef.current) backdropRef.current.style.opacity = "";
      // Недотянули — шторка пружинит обратно, дотянули — закрываем
      if (dx <= -SWIPE_CLOSE_PX) startCloseRef.current();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
    };
  }, []);

  const shown = entered && !leaving;

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Меню">
      {/* Затемнение страницы БЕЗ блюра. Клик — закрыть. */}
      <div
        ref={backdropRef}
        className={cn(styles.backdrop, shown && styles.backdropShow)}
        onClick={startClose}
      />
      {/* Сама шторка: выезжает слева, свайп влево — закрыть */}
      <div
        ref={drawerRef}
        className={cn(styles.drawer, shown && styles.drawerOpen, leaving && styles.leaving)}
      >
        <div className={styles.top}>
          <Logo />
          <button className={styles.close} onClick={startClose} aria-label={t("drawer.closeAria")} type="button">
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Карточка профиля (как кошелёк в оригинале): аватар + логин,
            справа кнопка «Профиль». Только залогиненным. */}
        {!loading && user ? (
          <Link href="/profile" className={styles.profileCard} onClick={startClose}>
            <UserAvatar user={user} size={40} />
            <span className={styles.profileMeta}>
              <strong>{user.login}</strong>
              <small>{user.email ?? `ID ${user.id.slice(0, 8)}`}</small>
            </span>
            <span className={styles.profileBtn}>{t("nav.profile")}</span>
          </Link>
        ) : null}

        <nav className={styles.group} aria-label={t("drawer.main")}>
          {isAdminEmail(user?.email)
            ? (() => {
                const label = t(adminNav.labelKey);
                return (
                  <Item
                    href={adminNav.href}
                    icon={adminNav.icon}
                    label={label}
                    index={0}
                    shown={shown}
                    onNavigate={startClose}
                  />
                );
              })()
            : null}
          {mainNav.map((i, idx) => {
            const offset = isAdminEmail(user?.email) ? 1 : 0;
            return (
              <Item
                key={i.labelKey}
                href={i.href}
                icon={i.icon}
                label={t(i.labelKey)}
                index={idx + offset}
                shown={shown}
                onNavigate={startClose}
              />
            );
          })}
        </nav>

        <hr className={styles.divider} />

        <nav className={styles.group} aria-label={t("drawer.user")}>
          {userNav.map((i, idx) => (
            <Item
              key={i.labelKey}
              href={i.href}
              icon={i.icon}
              label={t(i.labelKey)}
              index={mainNav.length + idx}
              shown={shown}
              onNavigate={startClose}
            />
          ))}
        </nav>

        <hr className={styles.divider} />

        {/* Тема: солнце + свитч, как в топбаре оригинала */}
        <div className={styles.themeRow}>
          <ThemeToggle />
        </div>

        {/* Низ шторки: залогинен — красная строка выхода,
            гость — Войти/Регистрация. Профиль — карточкой сверху. */}
        <div className={styles.bottom}>
          {!loading && user ? (
            <button
              type="button"
              /* Те же классы, что у пунктов (.item): геометрия совпадает
                 пиксель в пиксель по построению, а не случайно */
              className={cn(styles.item, styles.logoutRow, shown && styles.itemShown)}
              style={{ transitionDelay: shown ? "200ms" : "0ms" }}
              onClick={() => {
                void logout();
                startClose();
              }}
            >
              <span className={styles.tile}>
                <Icon name="logout" size={18} />
              </span>
              <span>{t("auth.logout")}</span>
            </button>
          ) : !loading ? (
            <div className={styles.authRow}>
              <Link href="/login" className={styles.loginBtn} onClick={startClose}>
                {t("drawer.login")}
              </Link>
              <Link href="/register" className={styles.registerBtn} onClick={startClose}>
                {t("drawer.register")}
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
