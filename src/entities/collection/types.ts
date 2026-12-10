/**
 * Сущность «Коллекция» — ядро маркетплейса.
 *
 * Слой entities (по FSD):
 * - `types.ts` — доменные типы, одинаковые для фронта и (потом) API.
 * - `mocks.ts` — временные данные, повторяют витрину оригинала.
 * - `ui/` — глупые презентационные компоненты (карточка, строка таблицы).
 *
 * Бизнес-логика (фильтры, сортировки) — в features/widgets, НЕ здесь.
 */

/** Таймфреймы витрины оригинала: 30d 7d 1d 1h 15m 5m 1m */
export type Timeframe = "30d" | "7d" | "1d" | "1h" | "15m" | "5m" | "1m";

/** Превью одного NFT: картинка + имя + id + трейты для ховер-карточки. */
export interface NftThumb {
  url: string;
  /** Имя токена ("SATARI #2400"), пусто — подписать коллекцией */
  name: string;
  /** Токен-id в контракте */
  id: string;
  /** Трейты (первые 6): тип + значение */
  traits: Array<{ type: string; value: string }>;
}

export const TIMEFRAMES: Timeframe[] = ["30d", "7d", "1d", "1h", "15m", "5m", "1m"];

/** Коллекция NFT */
export interface Collection {
  /** URL-slug: `/collection/bored-ape-yacht-club` */
  slug: string;
  name: string;
  /** Флор в RUB */
  floor: number;
  /** Объём торгов в RUB */
  volume: number;
  /**
   * Родные символы единиц (только живьё из OpenSea: "ETH", "SOL"...).
   * Пусто = моки в RUB (форматтеры подпишут RUB как раньше).
   */
  floorSymbol?: string;
  volumeSymbol?: string;
  /** Изменение за выбранный таймфрейм, % */
  change: number;
  /** Саплай (шт.) */
  supply: number;
  /** Всего продаж (только живьё; нет — ячейка прячется) */
  sales?: number;
  /** 3 превью NFT для плашек героя (только закрепы главной) */
  thumbs?: NftThumb[];
  /** Категория витрины */
  category: "trending" | "notable" | "top" | "gaming" | "pfp" | "art" | "cards";
  /** Синяя галочка (как в оригинале) */
  verified?: boolean;
  /** Внешняя картинка (опционально, иначе Avatar сгенерирует градиент) */
  imageUrl?: string;
  /** Широкий баннер коллекции (только он годится в hero-слот) */
  bannerUrl?: string;
  /** Сеть первого контракта (для бейджа в поиске), напр. "ethereum" */
  chain?: string;
}
