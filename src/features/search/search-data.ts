/**
 * Демо-данные модалки глобального поиска (как в оригинале OpenSea).
 *
 * - Названия/цены повторяют витрину оригинала, деньги — в USD.
 * - Реальные коллекции проекта (`entities/collection/mocks`, RUB) сюда
 *   не тянем, чтобы не смешивать валюты: поиск по сайту живёт отдельно
 *   на `/collections?q=`, а плашка — витрина трендов + быстрый переход.
 * - Строка с известным `slug` ведёт на `/collection/[slug]`,
 *   остальные — на `/collections?q=<имя>`.
 */
import type { Chain } from "@/entities/token/types";
import { mockTokens } from "@/entities/token/mocks";
import { mockNfts } from "@/entities/nft/mocks";

/** Строка коллекции в поиске */
export interface SearchCollection {
  key: string;
  name: string;
  /** Флор в USD */
  floorUsd: number;
  /** Изменение за период, % */
  change: number;
  verified: boolean;
  chain: Chain;
  /** Куда вести по клику */
  href: string;
  /** Живая картинка (иначе буква-аватар) */
  imageUrl?: string;
}

/** Строка айтема в поиске */
export interface SearchItem {
  id: string;
  name: string;
  collectionName: string;
  /** Слаг коллекции — с него тянем живое превью NFT */
  collectionSlug: string;
  /** USD; undefined — без листинга (живой поиск) */
  priceUsd?: number;
  href: string;
  imageUrl?: string;
}

/** Строка автора в поиске */
export interface SearchPerson {
  id: string;
  name: string;
  handle: string;
  followers: string;
  verified: boolean;
  href: string;
  /** Живая аватарка (иначе буква-аватар) */
  imageUrl?: string;
}

/** Трендовые коллекции (порядок и цифры — с витрины оригинала) */
export const trendingSearchCollections: SearchCollection[] = [
  { key: "bayc", name: "Bored Ape Yacht Club", floorUsd: 16800, change: -1.5, verified: true, chain: "ethereum", href: "/collection/bored-ape-yacht-club" },
  { key: "hypurr", name: "Hypurr", floorUsd: 21400, change: 2.7, verified: true, chain: "ethereum", href: "/collection/hypurr" },
  { key: "blokyz", name: "Original Blokyz", floorUsd: 208.84, change: -13.5, verified: true, chain: "ethereum", href: "/collections?q=Original%20Blokyz" },
  { key: "pudgy", name: "Pudgy Penguins", floorUsd: 8775.03, change: -1.6, verified: true, chain: "ethereum", href: "/collection/pudgy-penguins" },
  { key: "axie", name: "Axie", floorUsd: 0.76, change: -0.7, verified: true, chain: "arbitrum", href: "/collections?q=Axie" },
  { key: "404", name: "THE 404 MACHINE", floorUsd: 282.93, change: -18.5, verified: true, chain: "base", href: "/collections?q=THE%20404%20MACHINE" },
  { key: "argonauts", name: "Argonauts", floorUsd: 2184.75, change: 19.0, verified: true, chain: "ethereum", href: "/collections?q=Argonauts" },
  { key: "agnts", name: "AGNTS by tut", floorUsd: 70.08, change: 26.8, verified: true, chain: "solana", href: "/collections?q=AGNTS%20by%20tut" },
  { key: "axie-item", name: "Axie Consumable Item", floorUsd: 0.01, change: -3.1, verified: true, chain: "arbitrum", href: "/collections?q=Axie%20Consumable%20Item" },
  { key: "goat", name: "Goat Street", floorUsd: 82.39, change: -17.8, verified: true, chain: "ethereum", href: "/collections?q=Goat%20Street" },
  { key: "courtyard", name: "Courtyard.io", floorUsd: 7.5, change: 0.0, verified: true, chain: "polygon", href: "/collection/courtyard-io" },
  { key: "rh", name: "RH MACHINES", floorUsd: 54.76, change: -4.8, verified: true, chain: "ethereum", href: "/collections?q=RH%20MACHINES" },
  { key: "crypt", name: "Collector Crypt", floorUsd: 4.33, change: -1.9, verified: true, chain: "ethereum", href: "/collections?q=Collector%20Crypt" },
  { key: "sight", name: "Sight Genesis", floorUsd: 42.2, change: 51.6, verified: true, chain: "arbitrum", href: "/collections?q=Sight%20Genesis" },
  { key: "beanz", name: "BEANZ Official", floorUsd: 112.36, change: -0.2, verified: true, chain: "ethereum", href: "/collections?q=BEANZ%20Official" },
  { key: "supducks", name: "SupDucks", floorUsd: 48.06, change: 0.0, verified: true, chain: "ethereum", href: "/collections?q=SupDucks" },
  { key: "fuego", name: "Fuego", floorUsd: 104.08, change: -0.2, verified: true, chain: "avalanche", href: "/collections?q=Fuego" },
  { key: "memeland", name: "Memeland Potatoz", floorUsd: 92.68, change: -17.6, verified: true, chain: "ethereum", href: "/collections?q=Memeland%20Potatoz" },
  { key: "wisps", name: "Spritehood Wisps", floorUsd: 12.43, change: -7.3, verified: true, chain: "base", href: "/collections?q=Spritehood%20Wisps" },
  { key: "banger", name: "Banger Bots", floorUsd: 17.81, change: -11.1, verified: true, chain: "solana", href: "/collections?q=Banger%20Bots" },
  { key: "wasteland", name: "Wasteland", floorUsd: 18.67, change: -0.9, verified: true, chain: "ethereum", href: "/collections?q=Wasteland" },
  { key: "azuki-el", name: "Azuki Elementals", floorUsd: 155.87, change: -1.3, verified: true, chain: "ethereum", href: "/collections?q=Azuki%20Elementals" },
  { key: "reserve", name: "The Reserve", floorUsd: 18.6, change: -51.1, verified: true, chain: "optimism", href: "/collections?q=The%20Reserve" },
];

/** Токены — из сущности `entities/token` (один источник правды) */
export const trendingSearchTokens = mockTokens;

/** Айтемы — детерминированные моки двух коллекций (цены RUB→USD /90, демо) */
export const searchItems: SearchItem[] = [
  ...mockNfts("pudgy-penguins", 4).map((n) => ({
    id: n.id,
    name: `Pudgy Penguin ${n.name}`,
    collectionName: "Pudgy Penguins",
    collectionSlug: "pudgy-penguins",
    priceUsd: Math.round((n.price / 90) * 100) / 100,
    href: "/collection/pudgy-penguins",
  })),
  ...mockNfts("bored-ape-yacht-club", 4).map((n) => ({
    id: n.id,
    name: `Bored Ape ${n.name}`,
    collectionName: "Bored Ape Yacht Club",
    collectionSlug: "bored-ape-yacht-club",
    priceUsd: Math.round((n.price / 90) * 100) / 100,
    href: "/collection/bored-ape-yacht-club",
  })),
];

/** Авторы (демо-список) */
export const searchPeople: SearchPerson[] = [
  { id: "tut", name: "tut", handle: "@tut", followers: "128K", verified: true, href: "/collections?q=AGNTS%20by%20tut" },
  { id: "pudgy", name: "Pudgy Penguins", handle: "@pudgypenguins", followers: "1.2M", verified: true, href: "/collection/pudgy-penguins" },
  { id: "axie", name: "Axie Infinity", handle: "@axieinfinity", followers: "890K", verified: true, href: "/collections?q=Axie" },
  { id: "memeland", name: "Memeland", handle: "@memeland", followers: "640K", verified: true, href: "/collections?q=Memeland%20Potatoz" },
  { id: "courtyard", name: "Courtyard", handle: "@courtyard", followers: "210K", verified: true, href: "/collection/courtyard-io" },
];

/** `$8,785.03` — флоры/цены как в оригинале (en-US, 2 знака) */
export function formatUsd2(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Флор коллекции как в оригинале: крупные — компактно (`$16.8K`),
 * мелкие — точно (`$208.84`, `$0.76`).
 */
export function formatFloorUsd(value: number): string {
  if (value >= 10_000) {
    const k = value / 1_000;
    const str = k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, "");
    return `$${str}K`;
  }
  return formatUsd2(value);
}

/** `$75.2M` — капитализация токенов */
export function formatMcapUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return formatUsd2(value);
}

/** `+26.8% / -2.1% / 0%` — изменение как в оригинале (1 знак) */
export function formatChangeUsd(value: number): string {
  if (value === 0) return "0%";
  const sign = value > 0 ? "+" : "-";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}
