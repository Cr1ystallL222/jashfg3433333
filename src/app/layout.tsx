/**
 * Корневой layout (App Router).
 *
 * - Подключает Rubik + globals.css ОДИН раз.
 * - Язык читается из cookie ДО отрисовки и отдаётся в `LanguageProvider`:
 *   сервер сразу рендерит на языке юзера — вспышки RU при перезагрузке нет.
 * - Header сверху, Footer снизу, `<main>` — контент страниц.
 * - Авторизация живёт на отдельных страницах `/login` и `/register`
 *   (модалки больше нет), десктопный сайдбар — `Sidebar`.
 * - `metadata` — SEO-заголовки (название/описание из siteConfig).
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LanguageProvider } from "@/shared/i18n/LanguageProvider";
import { ThemeProvider } from "@/shared/theme/ThemeProvider";
// LANG_COOKIE / THEME_COOKIE — из чистых модулей без "use client" ( НЕ из
// провайдеров: сервер видит из "use client"-модулей только прокси, не значения).
import { LANG_COOKIE } from "@/shared/i18n/dictionaries";
import { THEME_COOKIE, THEME_MANUAL_COOKIE, THEME_SYSTEM_COOKIE } from "@/shared/theme/theme";
import { accentVars, ACCENT_COOKIE, ACCENT_MANUAL_COOKIE } from "@/shared/accent/accent";
import { CURRENCY_COOKIE, isCurrency } from "@/shared/config/currencies";
import { CurrencyProvider } from "@/shared/currency/CurrencyProvider";
import { AccentProvider } from "@/shared/accent/AccentProvider";
import { AutoTheme } from "@/features/theme/AutoTheme";
import { ThemeReporter } from "@/features/theme/ThemeReporter";
import { getSiteAppearance, resolveAccent, resolveLang, resolveTheme } from "@/server/appearance";
import { NotificationWatcher } from "@/features/notifications/NotificationWatcher";
import { getSessionUser } from "@/server/auth/session";
import { AuthSessionProvider } from "@/features/auth/useSession";
import { PageTransition } from "@/shared/ui/PageTransition";
import { Header } from "@/widgets/Header";
import { Sidebar } from "@/widgets/Sidebar";
import { FooterSlot } from "@/widgets/FooterSlot";
import { StatusBar } from "@/widgets/StatusBar";
import { siteConfig } from "@/shared/config/site";
import "@/shared/styles/globals.css";

export const metadata: Metadata = {
  title: siteConfig.name,
  description: siteConfig.description,
  applicationName: siteConfig.name,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Язык юзера из cookie — ДО первого рендера: и html lang, и весь SSR-HTML
  // сразу на нужном языке (без вспышки RU). Нет cookie/мусор — дефолт админа.
  const cookieStore = await cookies();
  // Дефолты внешнего вида от админа (раздел «Кастомизация»): новички без
  // своих кук видят их сразу. Файла может не быть — тогда заводские.
  const appearance = await getSiteAppearance();
  const initialLang = resolveLang({
    langCookie: cookieStore.get(LANG_COOKIE)?.value,
    siteDefault: appearance.defaultLang,
  });
  // Тема из cookie — ДО первого рендера: класс на <html> и стартовое
  // состояние провайдера, вспышки чужой темы нет. Нет ручного выбора —
  // дефолт админа (автотему по часам докрутит клиент + инлайн-скрипт ниже).
  const initialTheme = resolveTheme({
    themeCookie: cookieStore.get(THEME_COOKIE)?.value,
    manual: cookieStore.get(THEME_MANUAL_COOKIE)?.value === "1",
    siteDefault: appearance.defaultTheme,
  });
  const initialAccent = resolveAccent({
    accentCookie: cookieStore.get(ACCENT_COOKIE)?.value,
    manual: cookieStore.get(ACCENT_MANUAL_COOKIE)?.value === "1",
    siteDefault: appearance.defaultAccent,
  });
  // Валюта цен из cookie — ДО первого рендера (без вспышки доллара).
  // Нет cookie/мусор — дефолт админа из кастомизации (как язык).
  const savedCurrency = cookieStore.get(CURRENCY_COOKIE)?.value;
  const initialCurrency = isCurrency(savedCurrency) ? savedCurrency : appearance.defaultCurrency;
  // Сессия уже проверена сервером: юзер первым кадром (шапка/сайдбар
  // не мигают «гостем», пункт «Админ-панель» на месте сразу).
  // Только публичные поля (без хеша — он и так срезан в getSessionUser).
  const sessionUser = await getSessionUser();
  const initialSessionUser = sessionUser
    ? {
        id: sessionUser.id,
        login: sessionUser.login,
        email: sessionUser.email,
        avatarImage: sessionUser.avatarImage,
        bannerImage: sessionUser.bannerImage,
        banned: sessionUser.banned,
      }
    : null;
  const av = accentVars(initialAccent);
  // Инлайн-скрипт автотемы: срабатывает ДО первого рендера — гость без
  // ручного выбора сразу получает дневную/ночную тему без вспышки дефолта.
  // Расчёт дублирует isLightHour (shared/theme/theme.ts) намеренно: скрипт
  // работает до React. Встройки — только валидированные примитивы из БД.
  const autoInit =
    `(function(){try{var m=document.cookie.split('; ').some(function(p){return p==='${THEME_MANUAL_COOKIE}=1'});` +
    `if(m)return;` +
    // Системный режим — тема ОС до первого кадра (без вспышки дефолта)
    `var s=document.cookie.split('; ').some(function(p){return p==='${THEME_SYSTEM_COOKIE}=1'});` +
    `if(s){var sys=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches;` +
    `document.documentElement.classList.toggle('light',!!sys);` +
    `document.documentElement.classList.toggle('dark',!sys);return;}` +
    `var c=${JSON.stringify({ auto: appearance.autoThemeEnabled, ds: appearance.dayStart, de: appearance.dayEnd })};` +
    `if(!c.auto||c.ds===c.de)return;var h=new Date().getHours();` +
    `var l=c.ds<c.de?(h>=c.ds&&h<c.de):(h>=c.ds||h<c.de);` +
    `document.documentElement.classList.toggle('light',l);` +
    `document.documentElement.classList.toggle('dark',!l);}catch(e){}})();`;

  return (
    <html
      lang={initialLang.toLowerCase()}
      className={initialTheme === "light" ? "light" : "dark"}
      // Liquid Glass шапки (рубильник админа): CSS читает data-glass,
      // применяется ко всем сразу — личные куки значения не имеют.
      data-glass={appearance.glassHeader ? "on" : "off"}
      style={
        {
          ["--accent" as string]: av.accent,
          ["--accent-hover" as string]: av.hover,
          ["--accent-soft" as string]: av.soft,
          ["--sidebar-text" as string]: appearance.sidebarTextWhite ? "var(--text)" : "var(--muted)",
          ["--sidebar-weight" as string]: String(appearance.sidebarFontWeight),
        } as React.CSSProperties
      }
      suppressHydrationWarning
    >
      <head>
        {/* Rubik — шрифт оригинала */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Rubik:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* Автотема до первого кадра (подробности — в комментарии к autoInit выше) */}
        <script dangerouslySetInnerHTML={{ __html: autoInit }} />
      </head>
      <body>
        <LanguageProvider initialLang={initialLang}>
          <ThemeProvider initialTheme={initialTheme}>
          {/* Живой пересчёт автотемы (раз в минуту) — внутри провайдера, сам невидим */}
          <AutoTheme
            enabled={appearance.autoThemeEnabled}
            dayStart={appearance.dayStart}
            dayEnd={appearance.dayEnd}
          />
          <AccentProvider initialAccent={initialAccent}>
          <CurrencyProvider initialCurrency={initialCurrency}>
          <AuthSessionProvider initialUser={initialSessionUser}>
          {/* Докладывает тему залогиненного для статистики (невидим) */}
          <ThemeReporter />
          {/* Сторож критичных уведомлений: звук + попап (невидим) */}
          <NotificationWatcher />
          {/* Десктопный сайдбар — fixed, на мобильных скрыт (там MobileMenu).
              `.app-shell` сдвигает контент на ширину свёрнутой плашки. */}
          <Sidebar />
          <div className="app-shell" style={{ display: "flex", flexDirection: "column", minHeight: "100dvh" }}>
            <Header />
            {/* Плавное появление контента при переходах между страницами */}
            <main style={{ flex: 1 }}>
              <PageTransition>{children}</PageTransition>
            </main>
            <FooterSlot />
            {/* Нижняя статус-строка (только ПК, fixed) */}
            <StatusBar />
          </div>
          </AuthSessionProvider>
          </CurrencyProvider>
          </AccentProvider>
          </ThemeProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
