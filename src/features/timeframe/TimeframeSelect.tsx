/**
 * Компактный селект таймфрейма (как в оригинале): кнопка `1d` + выпавшее
 * тёмное меню (30d/7d/1d/1h/15m/5m/1m). Живёт в шапке правой панели главной.
 *
 * - Открытие/закрытие: клик, Escape, клик мимо (pointerdown).
 * - `role="listbox/option"` + `aria-selected` для доступности.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { TIMEFRAMES, type Timeframe } from "@/entities/collection/types";
import { cn } from "@/shared/lib/cn";
import styles from "./TimeframeSelect.module.css";

export function TimeframeSelect({
  value,
  onChange,
}: {
  value: Timeframe;
  onChange: (v: Timeframe) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        type="button"
        className={styles.btn}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="timeframe"
        onClick={() => setOpen((v) => !v)}
      >
        {value}
        <span className={cn(styles.chev, open && styles.chevOpen)} aria-hidden="true">
          <Icon name="chevDown" size={12} />
        </span>
      </button>
      {open ? (
        <ul className={styles.menu} role="listbox" aria-label="timeframe">
          {TIMEFRAMES.map((tf) => (
            <li key={tf} role="option" aria-selected={tf === value}>
              <button
                type="button"
                className={cn(styles.opt, tf === value && styles.optActive)}
                onClick={() => {
                  onChange(tf);
                  setOpen(false);
                }}
              >
                {tf}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
