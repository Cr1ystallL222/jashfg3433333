/**
 * Бейдж изменения цены: зелёный `+2,52%`, красный `−0,32%`.
 *
 * Цвет определяется знаком числа. Ноль — нейтральный серый.
 */
import { formatPercent } from "@/shared/lib/format";
import { cn } from "@/shared/lib/cn";
import styles from "./ChangeBadge.module.css";

export function ChangeBadge({ value }: { value: number }) {
  const kind = value > 0 ? "up" : value < 0 ? "down" : "flat";
  return <span className={cn(styles.badge, styles[kind])}>{formatPercent(value)}</span>;
}
