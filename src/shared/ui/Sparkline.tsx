/**
 * Спарклайн цены — ломаная SVG по точкам (как в карточках токенов оригинала).
 *
 * Как пользоваться:
 *   <Sparkline data={token.spark} positive={token.change >= 0} />
 * Цвет — зелёный вверх / красный вниз, масштаб по min-max (важна форма).
 *
 * Интерактив: hover (ПК) / тач (мобила) → точка на линии + моноширный
 * тултип (цена + дата, как в оригинале). `formatValue` — свой формат цены
 * (иначе адаптивные USD-десятки), `days` — длина окна (1 = сутки).
 */
"use client";

import { useState } from "react";
import styles from "./Sparkline.module.css";

/** Адаптивные USD-десятки: $267.50, $42.1234, $0.001372 */
function defaultFormat(v: number): string {
  if (!Number.isFinite(v)) return "—";
  const dec = Math.abs(v) >= 100 ? 2 : Math.abs(v) >= 1 ? 4 : 6;
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: dec })}`;
}

function fmtDate(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function Sparkline({
  data,
  width = 96,
  height = 32,
  positive = true,
  formatValue,
  days = 1,
}: {
  data: number[];
  width?: number;
  height?: number;
  positive?: boolean;
  /** Свой формат цены в тултипе (иначе USD по умолчанию) */
  formatValue?: (v: number) => string;
  /** Длина окна истории в днях (последняя точка = сейчас) */
  days?: number;
}) {
  const [idx, setIdx] = useState<number | null>(null);
  if (!data || data.length < 2) return null;

  const n = data.length;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pad = 3;
  const xy = (i: number) => ({
    x: (i / (n - 1)) * width,
    y: height - pad - ((data[i]! - min) / span) * (height - pad * 2),
  });
  const points = data
    .map((_, i) => {
      const { x, y } = xy(i);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const pick = (clientX: number, rect: DOMRect) => {
    const rel = ((clientX - rect.left) / rect.width) * (n - 1);
    return Math.max(0, Math.min(n - 1, Math.round(rel)));
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    setIdx(pick(e.clientX, e.currentTarget.getBoundingClientRect()));
  };

  const onTouch = (e: React.TouchEvent<SVGSVGElement>) => {
    const t = e.touches[0];
    if (!t) return;
    setIdx(pick(t.clientX, e.currentTarget.getBoundingClientRect()));
  };

  const active = idx != null && idx >= 0 && idx < n ? idx : null;
  const now = Date.now();
  const tAt = (i: number) => now - days * 86400000 * (1 - i / (n - 1));
  const dot = active != null ? xy(active) : null;
  const color = positive ? "var(--success)" : "var(--danger)";

  return (
    <span className={styles.wrap} style={{ width, height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onPointerMove={onMove}
        onPointerLeave={() => setIdx(null)}
        onPointerDown={onMove}
        onTouchStart={onTouch}
        onTouchMove={onTouch}
        role="img"
        aria-label="price chart"
      >
        {/* прозрачный хит-тест: иначе hover ловится только по самой линии */}
        <rect x={0} y={0} width={width} height={height} fill="transparent" pointerEvents="all" />
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          pointerEvents="none"
        />
        {dot ? (
          <circle
            cx={dot.x}
            cy={dot.y}
            r={3}
            fill="var(--accent)"
            stroke="#fff"
            strokeWidth={1.5}
            pointerEvents="none"
          />
        ) : null}
      </svg>
      {active != null && dot ? (
        <span
          className={styles.tip}
          style={{
            left: `${(dot.x / width) * 100}%`,
            top: `${(dot.y / height) * 100}%`,
            /* Всегда влево от точки: спарк у правого края карточки,
               справа пузырь вылезал бы на соседнюю плашку */
            transform: "translate(calc(-100% - 8px), -50%)",
          }}
        >
          <strong>{formatValue ? formatValue(data[active]!) : defaultFormat(data[active]!)}</strong>
          <em>{fmtDate(tAt(active))}</em>
        </span>
      ) : null}
    </span>
  );
}
