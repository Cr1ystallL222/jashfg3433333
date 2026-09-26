/**
 * Сущность NFT (минимальная — для витрины и страницы коллекции).
 * Детальная торговля (offers, traits) — отдельные entities позже.
 */
export interface Nft {
  id: string;
  name: string;
  collectionSlug: string;
  /** Цена в RUB */
  price: number;
  imageSeed: string;
}
