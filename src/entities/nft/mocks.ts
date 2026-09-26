/**
 * Моки NFT внутри коллекции.
 * Генерируются детерминированно — стабильны между рендерами.
 */
import type { Nft } from "./types";

/** Псевдорандом по строке, чтобы витрина не «прыгала» */
function hash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

export function mockNfts(collectionSlug: string, count = 12): Nft[] {
  return Array.from({ length: count }, (_, i) => {
    const h = hash(`${collectionSlug}:${i}`);
    return {
      id: `${collectionSlug}-${i + 1}`,
      name: `#${(h % 9000) + 1000}`,
      collectionSlug,
      price: 500 + (h % 2_000_000),
      imageSeed: `${collectionSlug}/${i}`,
    };
  });
}
