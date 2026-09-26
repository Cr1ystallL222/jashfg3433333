/**
 * Навигация шапки, сайдбара и мобильного меню.
 *
 * - Один источник правды: все меню рендерят пункты из этих массивов.
 * - `href` соответствует роутам в `src/app/**`, `"#"` — заглушка
 *   под будущую страницу (при появлении роута заменить здесь).
 * - Иконка — строковый ключ, сам SVG лежит в `shared/ui/Icon`.
 * - Подпись НЕ хранится здесь: `labelKey` — ключ в словарях
 *   (`shared/i18n/dictionaries.ts`), текст берётся через `t(labelKey)`.
 *   Так меню переводятся вместе со всем UI.
 */
export interface NavItem {
  /** Ключ подписи в словаре, напр. "nav.home" */
  labelKey: string;
  /** Путь Next.js */
  href: string;
  /** Ключ иконки из Icon.tsx */
  icon:
    | "compass"
    | "grid"
    | "activity"
    | "user"
    | "layers"
    | "heart"
    | "gear"
    | "help"
    | "chat"
    | "file"
    | "shield"
    | "crown";
  /** Подсветка «скоро» / beta и т.п. */
  badge?: string;
}

export const adminNav: NavItem = {
  labelKey: "nav.admin",
  href: "/admin",
  icon: "crown",
};

export const mainNav: NavItem[] = [
  { labelKey: "nav.home", href: "/", icon: "compass" },
  { labelKey: "nav.collections", href: "/collections", icon: "grid" },
  { labelKey: "nav.activity", href: "/activity", icon: "activity" },
];

export const userNav: NavItem[] = [
  { labelKey: "nav.profile", href: "/profile", icon: "user" },
  { labelKey: "nav.myCollections", href: "#", icon: "layers" },
  { labelKey: "nav.favorites", href: "#", icon: "heart" },
  { labelKey: "nav.faq", href: "/help", icon: "help" },
  { labelKey: "nav.support", href: "/support", icon: "chat" },
];

/**
 * Низ десктопного сайдбара (в оригинале там шестерёнка + вопрос).
 */
export const sideBottomNav: NavItem[] = [
  { labelKey: "nav.settings", href: "/settings", icon: "gear" },
  { labelKey: "nav.help", href: "/help", icon: "help" },
];
