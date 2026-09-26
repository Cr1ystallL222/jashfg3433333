/**
 * Конфиг сайта — единое место для названия, описания, ссылок.
 * Используется в layout (metadata), Header, Footer.
 *
 * Чтобы сменить бренд — правите только этот файл.
 */
export const siteConfig = {
  name: "OpenSea",
  description:
    "Покупайте, продавайте и открывайте NFT — крупнейший маркетплейс цифровых коллекций.",
  locale: "ru",
  currency: "RUB",
  links: {
    twitter: "#",
    discord: "#",
    telegram: "#",
  },
} as const;

export type SiteConfig = typeof siteConfig;
