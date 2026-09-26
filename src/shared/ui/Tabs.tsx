/**
 * Табы-переключатели (пилюли): NFTs/Tokens, таймфреймы 30d/7d/1d...
 *
 * Дженерик-компонент: работает с любым списком опций `{ value, label }`.
 */
import { cn } from "@/shared/lib/cn";
import styles from "./Tabs.module.css";

export interface TabOption<T extends string> {
  value: T;
  label: string;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.row} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={cn(styles.tab, value === o.value && styles.active)}
          onClick={() => onChange(o.value)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
