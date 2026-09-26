# OpenSea — демо-клон NFT-маркетплейса

Приближённый редизайн оригинала **opensea.vu**: тёмная тема, мультиязычная
витрина (RU/UA/KZ/EN), таблица коллекций, отдельные страницы входа
и регистрации (+ Google-кнопка), десктопный сайдбар с раскрытием по ховеру,
мобильное меню-шторка.

Стек: **Next.js 15 (App Router) + React 19 + TypeScript**, без UI-фреймворков —
стили на CSS Modules + CSS-переменные (дизайн-токены).

## Данные витрины: OpenSea API + моки

- Главная, `/collections` и `/collection/[slug]` показывают **живые данные**
  OpenSea: трендовые коллекции (`/collections/trending`, верифицированные),
  картинки `image_url`, баннеры `banner_image_url`, флор, объёмы, галочки,
  спарклайны токенов — из `/tokens/trending` + OHLCV-свечи за сутки.
- Ключ — в `.env` как `OPENSEA_API_KEY` (только сервер, без `NEXT_PUBLIC_!`).
  Нет ключа/сети/лимит исчерпан — витрина молча падает на моки
  (`entities/collection|token/mocks.ts`), сайт без картинок не остаётся.
- Как устроено: `src/server/opensea.ts` + `src/server/tokens.ts`
  (fetch + кеш 10–15 мин + маппинг), публичные прокси `GET /api/collections`
  и `GET /api/tokens` (клиентский поиск/табы), серверные страницы импортируют
  модули напрямую. Сортировка — по дневному объёму (настоящий тренд).
- Честные неточности: суммы — в долларах через курс CoinGecko (нет курса —
  родные единицы с символом), supply ≈ число холдеров, при пустой истории
  флоров процент = импульс объёма (иначе 0), категории топ-6/12 — витринные.
- Валюта цен: личный выбор в «Оформлении» (USD/EUR/RUB/UAH/KZT/GBP/TRY/AED/CNY,
  cookie `opensea-currency`, SSR без вспышки). Конвертируются только долларовые
  суммы (балансы, mcap, флоры живья, курс — CoinGecko); рублёвые моки не трогаем.

## Быстрый старт

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # проверка продакшн-сборки
npm start        # запуск сборки
```

> **Один сервер — одно правило.** `npm run dev` сам разруливает конфликты
> (`scripts/free-port.js`): зависший процесс на порту 3000 гасится,
> а параллельный запуск (двойной/тройной клик) прерывается с понятным
> сообщением — пользуйтесь тем терминалом, что остался. Не используйте
> `npx next dev` (обойдёт защиту), иначе два писателя в один `.next` дадут
> `Cannot find module './NNN.js'`. `hot-update.json 404` после рестарта —
> безвредно, лечится Ctrl+F5 в браузере.

## Архитектура — Feature-Sliced Design (упрощённый)

```
src/
  app/                  # РОУТЫ Next.js (тонкие серверные компоненты)
    layout.tsx          # шрифт, провайдеры, Sidebar/Header/Footer
    page.tsx            # / — Hero + Trending + Notable
    collections/page.tsx# /collections?q=
    collection/[slug]/  # /collection/bored-ape-yacht-club
    activity/page.tsx   # /activity (лента, демо-данные)
    login/page.tsx      # /login — вход (email + Google)
    register/page.tsx   # /register — регистрация (email + Google)
    not-found.tsx       # 404

  widgets/              # КРУПНЫЕ БЛОКИ страниц (Sidebar, Header, Hero...)
  features/             # ИНТЕРАКТИВ (auth, search, language, timeframe)
  entities/             # ДОМЕН (collection, nft: types + mocks + ui-карточки)
  shared/               # ОБЩЕЕ (без зависимостей вверх)
    api/                # HTTP-клиент + контракты под будущий бэкенд
    config/             # site.ts, navigation.ts (labelKey → словари)
    i18n/               # dictionaries.ts (RU/UA/KZ/EN) + LanguageProvider
    lib/                # format.ts, cn.ts, password-strength.ts
    styles/             # tokens.css (цвета), globals.css
    ui/                 # Button, Input, Modal, Tabs, Avatar, Icon, Logo...
```

### Правила зависимостей (важно для масштабирования)

- `app → widgets → features → entities → shared`. Назад — нельзя.
- `shared` никого не импортирует из верхних слоёв.
- `entities` — только типы + глупый UI, без роутера и fetch.
- Вся сеть — через `shared/api/client.ts` (`api<T>(path)`).
- Сейчас данные — моки (`entities/collection/mocks.ts`, `entities/collection/api.ts`).
  Появится бэкенд → меняете тело `listCollections/getCollection`, вызовы не трогаете.

## Мультиязычность (RU/UA/KZ/EN)

- Словари: `src/shared/i18n/dictionaries.ts` (`ru` — эталон структуры).
- Хук: `const { lang, setLang, t, dict } = useLanguage()` (только в `"use client"`).
- Источник правды — cookie `opensea-lang`: layout читает её на сервере
  и отдаёт SSR-HTML сразу на языке юзера (без вспышки RU при перезагрузке).

## Тема (dark / light)

- Токены: тёмные в `:root`, светлые в `html.light` (`shared/styles/tokens.css`).
- Состояние — `useTheme()` (`shared/theme/`): cookie `opensea-theme`,
  сервер ставит класс на `<html>` до отрисовки (без вспышки чужой темы).
- Ручной выбор помечается флагом `opensea-theme-manual=1`: кто хоть раз
  переключал тему сам — того автотема больше не трогает (аналогично
  `opensea-accent-manual=1` для акцента).
- Дефолты для новичков задаёт админ в «Кастомизации» (`data/appearance.json`,
  `server/appearance.ts`): тема, автотема по часам гостя (день/ночь, границы
  7–19 по умолчанию), акцент, язык. Сервер подставляет их в SSR, автотему
  до первого кадра докручивает инлайн-скрипт в layout + `AutoTheme`
  (пересчёт раз в минуту).
- Переключатель — `features/theme/ThemeToggle.tsx` (строка со свитчем,
  в шторке) + иконка-кнопка в сайдбаре. Компоненты используют только
  `var(--...)`; захардкоженные фоны запрещены (точечные фиксы — через
  `html.light ...` рядом с компонентом).
- Переключатель: `features/language/LanguageSwitcher.tsx`.
- Выбор хранится в localStorage, `<html lang>` обновляется сам.
- Новый текст: ключ в `ru` (+ переводы в ua/kz/en) → `t("раздел.ключ")`.
- Подстановки: `t("collections.found", { count: n })`.
- Серверные компоненты текстов не содержат — переводы живут в клиентских
  виджетах, страницы остаются серверными (SEO + metadata).

## База данных (файловая, без внешнего сервера)

```
data/                  # сами данные (gitignore, создаются сами)
  accounts.json        # аккаунты (логин/email/хеш/баланс/код клиента)
  sessions.json        # сессии входа (токены)
  ledger.json          # лента денег (append-only журнал движений)
  promo.json           # промокоды (сиды WELCOME10/START50)
  support.json         # обращения в поддержку (статусы open/answered/closed)
src/server/
  db/
    engine.ts          # движок: кеш в памяти + очередь записей + атомарный rename
    accounts.table.ts  # таблица аккаунтов (+ toPublicUser без хеша)
    sessions.table.ts  # таблица сессий
    ledger.table.ts    # леджер (суммы в центах, знаковые, append-only)
    promo.table.ts     # промокоды (+ ensurePromoSeeded)
    support.table.ts   # обращения в поддержку (POST /api/support/ticket)
   appearance.table.ts# дефолты внешнего вида + настройки сайта (кастомизация, лимиты, логирование)
    tokens.table.ts    # ЗАГОТОВКА под продуктовые токены (конец разработки)
    index.ts           # `db` — единая точка входа
  profile.ts           # бизнес-логика профиля (баланс/промо/deposit/withdraw)
  profile-money.ts     # общий хендлер deposit/withdraw
  auth/
    password.ts        # scrypt-хеш/проверка (node:crypto, без зависимостей)
    session.ts         # сессии: create/get/destroy + httpOnly-cookie
    rate-limit.ts      # лимитер 20-30/мин с IP (анти-брутфорс)
  http.ts              # контракт ответов: { ok, code, field? } (тексты — на фронте!)
```

Правила:
- **Каждая сущность — отдельный файл**: новая таблица = `*.table.ts` + строчка в `index.ts`.
- Пароли хранятся только хешем, наружу уходит `toPublicUser()` (без хеша).
- Сессии — opaque-токены в httpOnly-cookie `os_session` (SameSite=Lax).
- Ошибки API — кодами (`LOGIN_TAKEN`...), текст подбирает фронт по словарям.
- Движок однопроцессный: кластер/внешняя БД — заменить тело `engine.ts`,
  контракт `Table<T>` не трогать. Дамп БД — просто скопировать `data/`.

## Авторизация

- Страницы-сплит: `/login` («Логин или Email» + пароль) и `/register`
  (Email необязательно + Логин 3–30 + пароль + подтверждение).
  Живая валидация (`shared/lib/validators.ts`), сила пароля, Google-кнопка.
  Каркас — `features/auth/AuthLayout.tsx`, поля — `Field.tsx`.
- Точка входа — пара кнопок в шапке: «Войти» (тёмная → `/login`)
  и «Регистрация» (синяя → `/register`); на мобильных — одна «Войти»
  (обе опции есть в шторке).
- Переключатель языков — кнопка с выпадающим меню (флаги + названия,
  `features/language/`; в футере меню открывается вверх через `dropUp`).
- Google: кнопка `GoogleButton` + `features/auth/google.ts`.
  Ключ кладётся в `.env` как `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (см. `.env.example`).
  Пока ключа нет — кнопка показывает подсказку; как придёт ключ —
  дописать тело `signInWithGoogle()` (скелет с TODO внутри файла).
- Сессия на клиенте — `useSession()` (провайдер в layout): юзер в шапке
  (чип с выходом) и шторке, `refresh()` после login/register.
- Профиль `/profile`: баланс + код клиента, промокод, статы, операции,
  транзакции (`widgets/profile/`, API `POST /api/profile/*`). Гость видит
  приглашение войти. Ссылка — пункт «Профиль» в меню.
- Помощь `/help`: hero с живым поиском, FAQ по топикам (контент —
  `entities/help/faq.ts`, 16 вопросов × 4 языка), CTA-плашка.
  Поддержка `/support`: форма обращения → `data/support.json`
  (POST /api/support/ticket, только залогиненным). Ссылка — «Помощь» в меню.
- Google — позже: дописать `signInWithGoogle()` когда будут ключи.

## Дизайн

Токены в `src/shared/styles/tokens.css` (сняты с оригинала):

| Токен | Значение | Где |
|---|---|---|
| `--bg` | `#101011` | фон |
| `--surface` | `#1b1d1f` | карточки, шапка |
| `--surface-2` / `--border` | `#26272d` | hover, бордеры |
| `--muted` | `#acadae` | вторичный текст |
| `--accent` | `#0786ff` | кнопки, ссылки |
| `--sidebar-w` / `--sidebar-w-open` | `64px` / `232px` | десктопная рейка |
| шрифт | Rubik (Google Fonts) | `layout.tsx` |

Новый цвет/отступ — сначала в токены, потом в компонент. Hex напрямую в компонентах — запрещён.

## Как добавлять

- **Новая страница**: папка в `src/app/имя/page.tsx` + пункт в `shared/config/navigation.ts` (icon + labelKey + ключ в словари).
- **Новая сущность** (например, `token`): `entities/token/{types,mocks,api}.ts` + `entities/token/ui/`.
- **Новая фича** (например, `favorites`): папка `features/favorites/` с компонентом + стилем + README.
- **Новый UI-примитив**: `shared/ui/Имя.tsx` + `Имя.module.css` + комментарий «как пользоваться».
- **Новый язык**: словарь в `dictionaries.ts` + код в `LANGS` — больше ничего.

## Что дальше (бэклог)

1. `entities/token` + реальные табы Tokens.
2. Сортировка таблицы по клику на шапку.
3. Google Identity Services — дописать `signInWithGoogle()` когда будут ключи.
4. `POST /auth/*` + сессии (заменить демо-успехи в формах).
5. Web3-подключение — отдельной кнопкой рядом с «Начать».
6. KZ-переводы показать носителю.
7. Тесты: `*.test.ts` рядом с `lib/` (vitest), e2e — Playwright.
