/**
 * Мок-данные коллекций.
 *
 * Источник названий/порядков — сохранённые страницы оригинала
 * (opensea.vu): Courtyard.io, BAYC, CryptoPunks, Pudgy Penguins,
 * Azuki, Doodles, Milady, Cool Cats, Moonbirds и др.
 * Цифры — приближённые, в RUB, для вёрстки витрины.
 *
 * Категории пилюль главной: gaming / art / pfp / cards (+ all).
 * `verified` — синяя галочка оригинала.
 *
 * Как заменить на API:
 * 1. Реализуйте `GET /collections?timeframe=7d` на бэке.
 * 2. В `shared/api/collections.ts` вызовите его через `api()`.
 * 3. Удалите этот файл, типы (`types.ts`) НЕ трогайте.
 */
import type { Collection } from "./types";

export const mockCollections: Collection[] = [
  { slug: "courtyard-io", name: "Courtyard.io", floor: 489, volume: 313389, supply: 12400, change: 1.2, category: "trending", verified: true },
  { slug: "bored-ape-yacht-club", name: "Bored Ape Yacht Club", floor: 1750810, volume: 374465481499, supply: 9998, change: 3.0, category: "top", verified: true },
  { slug: "hypurr", name: "Hypurr", floor: 2112338, volume: 26292720007, supply: 4600, change: 4.0, category: "trending", verified: true },
  { slug: "cryptopunks", name: "CryptoPunks", floor: 6164225, volume: 376528090837, supply: 9994, change: 11.0, category: "top", verified: true },
  { slug: "pudgy-penguins", name: "Pudgy Penguins", floor: 855188, volume: 141523872731, supply: 8888, change: -0.8, category: "top", verified: true },
  { slug: "slonks", name: "Slonks", floor: 5310, volume: 9823400, supply: 5555, change: 0.0, category: "notable" },
  { slug: "mutant-ape-yacht-club", name: "Mutant Ape Yacht Club", floor: 265801, volume: 41200881100, supply: 19400, change: -0.32, category: "top", verified: true },
  { slug: "ten-thousand-tokens", name: "Ten Thousand Tokens", floor: 4124, volume: 1876500, supply: 10000, change: 0.4, category: "cards" },
  { slug: "normies", name: "NORMIES", floor: 101065, volume: 54002300, supply: 10000, change: 2.52, category: "trending" },
  { slug: "lil-pudgys", name: "Lil Pudgys", floor: 96821, volume: 22100400, supply: 22222, change: -0.19, category: "notable", verified: true },
  { slug: "azuki", name: "Azuki", floor: 161280, volume: 18200445500, supply: 10000, change: -0.4, category: "pfp", verified: true },
  { slug: "doodles", name: "Doodles", floor: 98741, volume: 9102330000, supply: 10000, change: -0.28, category: "pfp", verified: true },
  { slug: "milady-maker", name: "Milady Maker", floor: 272472, volume: 12300988300, supply: 10000, change: 0.05, category: "pfp", verified: true },
  { slug: "cool-cats", name: "Cool Cats", floor: 36162, volume: 3102880000, supply: 9999, change: -0.19, category: "pfp", verified: true },
  { slug: "moonbirds", name: "Moonbirds", floor: 253729, volume: 15088234000, supply: 10000, change: 0.12, category: "pfp", verified: true },
  { slug: "clonex", name: "CLONE X - X TAKASHI MURAKAMI", floor: 75092, volume: 22100340000, supply: 19398, change: 0.16, category: "art", verified: true },
  { slug: "otherdeed", name: "Otherdeed for Otherside", floor: 18979, volume: 5102880000, supply: 100000, change: -0.36, category: "gaming", verified: true },
  { slug: "sandbox-lands", name: "The Sandbox LANDs", floor: 5861, volume: 1200880000, supply: 166464, change: -0.45, category: "gaming", verified: true },
  { slug: "hytopia-worlds", name: "HYTOPIA Worlds", floor: 4661, volume: 880400000, supply: 5000, change: -0.15, category: "gaming" },
  { slug: "parallel-alpha", name: "Parallel Alpha", floor: 20, volume: 40220000, supply: 30000, change: -0.0, category: "cards" },
  { slug: "non-playable-character", name: "Non Playable Character", floor: 2613510, volume: 5439535000, supply: 800, change: 0.05, category: "art" },
  { slug: "beeple-2020", name: "BEEPLE: EVERYDAYS - THE 2020 COLLECTION", floor: 1412295, volume: 980400000, supply: 50, change: -0.0, category: "art", verified: true },
  { slug: "wrapped-cryptopunks", name: "Wrapped Cryptopunks", floor: 8489460, volume: 2100880000, supply: 1200, change: 0.11, category: "top", verified: true },
  { slug: "meebits", name: "Meebits", floor: 80853, volume: 4300880000, supply: 20000, change: -0.02, category: "pfp", verified: true },
];

/** Быстрый поиск коллекции по slug (для `/collection/[slug]`). */
export function getMockCollection(slug: string) {
  return mockCollections.find((c) => c.slug === slug);
}
