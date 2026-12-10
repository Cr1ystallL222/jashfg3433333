/**
 * Мок-данные токенов.
 *
 * Названия/порядки повторяют витрину оригинала (Catecoin, STONK, Bonk...).
 * Цифры — приближённые, в USD, для вёрстки поиска и будущих табов Tokens.
 *
 * Как заменить на API:
 * 1. Реализуйте `GET /tokens?timeframe=1d` на бэке.
 * 2. Вызовите его через `api()` из `shared/api/client.ts`.
 * 3. Удалите этот файл, типы (`types.ts`) НЕ трогайте.
 */
import type { Token } from "./types";

/**
 * Заглушка-картинка мока: без неё главная фильтрует моки без imageUrl
 * и секция пустеет при бане биржи. picsum уже разрешён в next.config.
 */
const mockImg = (slug: string) => `https://picsum.photos/seed/opensea-token-${slug}/96/96`;

export const mockTokens: Token[] = [
  {
    slug: "catecoin",
    name: "Catecoin",
    symbol: "CATE",
    mcapUsd: 75_200_000,
    change: 35.7,
    spark: [12, 14, 11, 15, 13, 18, 17, 22, 21, 26],
    chain: "ethereum",
    verified: true,
    imageUrl: mockImg("catecoin"),
  },
  {
    slug: "stonk",
    name: "STONK",
    symbol: "STONK",
    mcapUsd: 204_200_000,
    change: -26.2,
    spark: [26, 24, 25, 21, 22, 18, 19, 15, 16, 13],
    chain: "solana",
    verified: false,
    imageUrl: mockImg("stonk"),
  },
  {
    slug: "bonk",
    name: "Bonk",
    symbol: "BONK",
    mcapUsd: 240_800_000,
    change: -0.5,
    spark: [18, 22, 16, 20, 14, 19, 15, 21, 13, 17],
    chain: "solana",
    verified: true,
    imageUrl: mockImg("bonk"),
  },
  {
    slug: "pons",
    name: "Pons",
    symbol: "PONS",
    mcapUsd: 571_600_000,
    change: 3.6,
    spark: [10, 12, 11, 14, 13, 15, 14, 17, 19, 22],
    chain: "base",
    verified: true,
    imageUrl: mockImg("pons"),
  },
  {
    slug: "collector-crypt",
    name: "Collector Crypt",
    symbol: "CRYPT",
    mcapUsd: 4_200_000,
    change: 399.9,
    spark: [5, 6, 6, 8, 9, 12, 14, 18, 24, 30],
    chain: "ethereum",
    verified: false,
    imageUrl: mockImg("collector-crypt"),
  },
  {
    slug: "bike-tyson",
    name: "BIKE TYSON",
    symbol: "BIKE",
    mcapUsd: 6_100_000,
    change: -8.0,
    spark: [20, 22, 18, 19, 15, 16, 12, 14, 11, 12],
    chain: "polygon",
    verified: false,
    imageUrl: mockImg("bike-tyson"),
  },
  {
    slug: "fuego",
    name: "Fuego",
    symbol: "FUEGO",
    mcapUsd: 104_080_000,
    change: -0.2,
    spark: [16, 17, 15, 16, 14, 15, 14, 13, 14, 13],
    chain: "avalanche",
    verified: true,
    imageUrl: mockImg("fuego"),
  },
  {
    slug: "sight-genesis",
    name: "Sight Genesis",
    symbol: "SIGHT",
    mcapUsd: 42_200_000,
    change: 51.6,
    spark: [8, 9, 11, 10, 13, 15, 14, 18, 20, 24],
    chain: "arbitrum",
    verified: true,
    imageUrl: mockImg("sight-genesis"),
  },
];

/** Быстрый поиск токена по slug. */
export function getMockToken(slug: string) {
  return mockTokens.find((t) => t.slug === slug);
}
