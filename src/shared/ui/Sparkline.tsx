/**
 * Спарклайн цены — ломаная SVG по точкам (как в карточках токенов оригинала).
 *
 * Как пользоваться:
 *   <Sparkline data={token.spark} positive={token.change >= 0} />
 * Цвет — зелёный вверх / красный вниз, масштаб по min-max (важна форма).
 */
export function Sparkline({
  data,
  width = 96,
  height = 32,
  positive = true,
}: {
  data: number[];
  width?: number;
  height?: number;
  positive?: boolean;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const stepX = width / (data.length - 1);
  const pad = 3;
  const points = data
    .map(
      (v, i) =>
        `${(i * stepX).toFixed(1)},${(height - pad - ((v - min) / range) * (height - pad * 2)).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      style={{ display: "block", overflow: "visible" }}
    >
      <polyline
        points={points}
        fill="none"
        stroke={positive ? "var(--success)" : "var(--danger)"}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
