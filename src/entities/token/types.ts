/**
 * Сущность «Токен» — взаимозаменяемые активы витрины (пара NFT-табам Trending).
 *
 * Слой entities (по FSD):
 * - `types.ts` — доменные типы, одинаковые для фронта и (потом) API.
 * - `mocks.ts` — временные демо-данные для поиска и будущих табов Tokens.
 * - `ui/` — появится, когда будут отдельные карточки токенов.
 *
 * Деньги здесь — в USD (как в оригинале), в отличие от коллекций (RUB-мок).
 * `spark` — точки спарклайна (цена за период, масштаб не важен, важна форма).
 */

 /** Цепочка токена (пилюли-фильтры в поиске) */
export type Chain =
  | "ethereum"
  | "solana"
  | "base"
  | "polygon"
  | "arbitrum"
  | "optimism"
  | "avalanche"
  | "bnb";

export const CHAINS: Chain[] = [
  "ethereum",
  "solana",
  "base",
  "polygon",
  "arbitrum",
  "optimism",
  "avalanche",
  "bnb",
];

/** Токен витрины */
export interface Token {
  /** URL-slug */
  slug: string;
  name: string;
  /** Тикер */
  symbol: string;
  /** Капитализация/объём в USD (напр. 75_200_000 → "$75.2M") */
  mcapUsd: number;
  /** Изменение за период, % — алиас 1D */
  change: number;
  /** Точки спарклайна */
  spark: number[];
  chain: Chain;
  verified: boolean;
  /** Иконка токена с CDN (иначе буква в TokensGrid) */
  imageUrl?: string;
  // --- Расширенные поля для таблицы 1-в-1 (скрин) ---
  /** Цена в USD */
  priceUsd?: number;
  /** Изменения по окнам */
  change1h?: number;
  change1d?: number;
  change30d?: number;
  /** Объём 1D в USD */
  vol1d?: number;
  /** FDV в USD (обычно = mcapUsd) */
  fdvUsd?: number;
}
