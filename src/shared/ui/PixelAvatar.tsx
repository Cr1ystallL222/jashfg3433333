/**
 * Пиксельный аватар + баннер (identicon в стиле Minecraft-кубиков).
 *
 * Один seed (логин/ID) → детерминированные цвета и пиксельный узор:
 * - аватар: квадрат 8×8 кубиков (SVG), 2–3 цвета из палитры, палитра
 *   выбирается хешем — падают комбинации типа зелёный+синий, синий+чёрный и т.д.;
 * - баннер: тот же seed → те же цвета, но в виде размытых пятен
 *   (радиальные градиенты + блюр) — как в оригинале OpenSea.
 *
 * Детерминированность: один юзер всегда видит один аватар/баннер
 * (кеша нет — рендерим SVG/CSS на лету, дёшево).
 */
"use client";

/** Простой хеш строки (FNV-лайт) → 32-битное число */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Seeded RNG (mulberry32) — детерминированные «случайные» числа 0..1 */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Палитры градиентов (пары/тройки близких к оригиналу) */
const PALETTES: Array<[string, string, string?]> = [
  ["#2ecc6a", "#0ea5e9"], // зелёный + синий (как на скрине)
  ["#0ea5e9", "#0f172a"], // синий + тёмный
  ["#22d3ee", "#3b82f6"],
  ["#a78bfa", "#22d3ee"],
  ["#34d399", "#0ea5e9"],
  ["#f59e0b", "#ef4444"],
  ["#8b5cf6", "#ec4899"],
  ["#10b981", "#1e3a8a"],
  ["#06b6d4", "#0f766e"],
  ["#eab308", "#16a34a"],
  ["#3b82f6", "#111827"],
  ["#14b8a6", "#2563eb"],
];

/** Цвета для seed: палитра + детерминированный сдвиг оттенка */
export function paletteFor(seed: string): { c1: string; c2: string; c3: string } {
  const h = hashStr(seed || "?");
  const pal = PALETTES[h % PALETTES.length];
  // Лёгкий сдвиг яркости по хешу, чтобы палитра не была 1-в-1 у всех
  const shift = (h >>> 16) % 20;
  // Третий цвет — микс/осветление первых двух или из палитры
  const c1 = pal[0];
  const c2 = pal[1];
  const c3 = pal[2] ?? (shift > 10 ? "#1d4ed8" : "#059669");
  return { c1, c2, c3 };
}

/** Пиксельный аватар: SVG 8×8 кубиков, круглый контейнер */
export function PixelAvatar({
  seed,
  size = 76,
  withEdit = false,
  /** Ручка на аватаре: подгони сам — цифры в пикселях */
  editSize = 18, // размер иконки
  editOffsetX = 0, // + вправо, - влево
  editOffsetY = 0, // + вниз, - вверх
}: {
  seed: string;
  size?: number;
  /** Показать карандаш поверх аватара */
  withEdit?: boolean;
  editSize?: number;
  editOffsetX?: number;
  editOffsetY?: number;
}) {
  const h = hashStr(seed || "?");
  const rng = mulberry32(h);
  const { c1, c2, c3 } = paletteFor(seed);
  const colors = [c1, c2, c3];

  // 8×8 = 64 кубика; цвета выбираем рнд, но с лёгкой кластеризацией 2×2
  // (выглядит естественнее, чем шахматка из одиночек).
  const grid = 8;
  const cells: Array<{ x: number; y: number; color: string }> = [];
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      // Кластер 2×2: соседние клетки с 35% шансом наследуют цвет соседа
      const left = x > 0 ? cells[cells.length - 1]?.color : null;
      const top = y > 0 ? cells[(y - 1) * grid + x]?.color : null;
      let color: string;
      if (left && rng() < 0.32) color = left;
      else if (top && rng() < 0.28) color = top;
      else color = colors[Math.floor(rng() * colors.length)];
      // 8% — более тёмный оттенок (глубина, как в Minecraft)
      if (rng() < 0.08) color = shade(color, -18);
      cells.push({ x, y, color });
    }
  }

  return (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${grid} ${grid}`}
        shapeRendering="crispEdges"
        style={{ display: "block" }}
        aria-hidden="true"
      >
        {cells.map((c, i) => (
          <rect key={i} x={c.x} y={c.y} width={1} height={1} fill={c.color} />
        ))}
      </svg>
      {withEdit ? (
        <span
          aria-hidden="true"
          className="pixelAvatarPencil"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            background: "rgba(0,0,0,0.32)",
            borderRadius: "50%",
            color: "#fff",
            opacity: 0,
            transition: "opacity 0.15s ease",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              transform: `translate(${editOffsetX}px, ${editOffsetY}px)`,
              filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.7))",
              lineHeight: 0,
            }}
          >
            <PencilIcon size={editSize} />
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** Баннер: размытые пятна теми же цветами + тёмная подложка */
export function PixelBanner({
  seed,
  /** Ручка на баннере: подгони сам — больше не рисуем внутри, ручка в SettingsPage */
  pencilSize: _pencilSize = 20,
  pencilOffsetX: _pencilOffsetX = 0,
  pencilOffsetY: _pencilOffsetY = 0,
}: {
  seed: string;
  pencilSize?: number;
  pencilOffsetX?: number;
  pencilOffsetY?: number;
}) {
  const { c1, c2, c3 } = paletteFor(seed);
  return (
    <div
      aria-hidden="true"
      style={{
        height: 182,
        borderRadius: 16,
        overflow: "hidden",
        position: "relative",
        background: "#0a0a0a",
      }}
    >
      {/* Три размытых пятна — как на скрине (зелёный/синий) */}
      <span
        style={{
          position: "absolute",
          left: "-10%",
          top: "-14%",
          width: "66%",
          height: "84%",
          background: `radial-gradient(ellipse 80% 70% at 50% 50%, ${c1} 0%, transparent 62%)`,
          filter: "blur(18px)",
          opacity: 0.95,
        }}
      />
      <span
        style={{
          position: "absolute",
          left: "18%",
          top: "-6%",
          width: "72%",
          height: "78%",
          background: `radial-gradient(ellipse 75% 65% at 50% 50%, ${c2} 0%, transparent 60%)`,
          filter: "blur(22px)",
          opacity: 0.9,
        }}
      />
      <span
        style={{
          position: "absolute",
          right: "-8%",
          top: "-8%",
          width: "58%",
          height: "80%",
          background: `radial-gradient(ellipse 70% 60% at 50% 50%, ${c3} 0%, transparent 58%)`,
          filter: "blur(20px)",
          opacity: 0.85,
        }}
      />
      {/* Ручка баннера теперь рисуется кнопкой-обёрткой в SettingsPage */}
      <span
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 56,
          background: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.42) 100%)",
        }}
      />
    </div>
  );
}

function PencilIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function shade(hex: string, percent: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const f = 1 + percent / 100;
  return rgbToHex(rgb[0] * f, rgb[1] * f, rgb[2] * f);
}
