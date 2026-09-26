/**
 * Форматирование чисел и цен.
 *
 * Оригинал показывает цены в RUB с тонкими пробелами:
 * `1 750 810 RUB`, `8 387 598 501 RUB`.
 * Здесь — то же через `Intl.NumberFormat('ru-RU')`.
 */

/** `1750810 -> "1 750 810 RUB"` */
export function formatPrice(value: number, currency = "RUB"): string {
  return `${new Intl.NumberFormat("ru-RU").format(value)} ${currency}`;
}

/**
 * Деньги коллекции с родным символом (живьё OpenSea: "0,085 ETH").
 * Без символа — старый RUB-формат (моки). Дробным — до 6 знаков.
 * USD рисуем как в оригинале: "$218.26".
 */
export function formatMoney(value: number, symbol?: string): string {
  if (symbol === "USD") {
    return `$${Math.abs(value).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (!symbol) return formatPrice(value);
  const n = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 6 }).format(value);
  return `${n} ${symbol}`;
}

/** `8387598501 -> "8 387 598 501 RUB"` (алиас для объёмов) */
export function formatVolume(value: number, currency = "RUB"): string {
  return formatPrice(value, currency);
}

/** `+2.52 / -0.32 -> "+2,52%" / "-0,32%"` */
export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  // Заменяем минус на типографский для красоты, как в макете
  const abs = Math.abs(value).toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${abs}%`;
}

/** `10200 -> "$10.2K"`, `75300000 -> "$75.3M"` — капитализация токенов (как в оригинале) */
export function formatMcapUsd(value: number): string {
  const trim = (n: number) => String(parseFloat(n.toFixed(1)));
  if (value >= 1_000_000_000) return `$${trim(value / 1_000_000_000)}B`;
  if (value >= 1_000_000) return `$${trim(value / 1_000_000)}M`;
  if (value >= 1_000) return `$${trim(value / 1_000)}K`;
  return `$${trim(value)}`;
}

/** `9888 -> "9 888"` — для supply / владельцев */
export function formatCount(value: number): string {
  return new Intl.NumberFormat("ru-RU").format(value);
}

/**
 * Деньги профиля: центы (целые) → "$12.50".
 * Формат en-US с символом $ — как в оригинале ("$0.00", моноширинные цифры
 * через font-variant-numeric в CSS). Знак сохраняется: -500 → "-$5.00".
 */
export function formatUsd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents) / 100;
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
