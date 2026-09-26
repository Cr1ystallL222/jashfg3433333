/**
 * Акцент — ЧИСТЫЙ модуль без "use client" (как theme.ts).
 *
 * Сервер читает ACCENT_COOKIE до отрисовки — без вспышки.
 * Хранится hex "#rrggbb" (пресеты + кастом). Старые "blue"/"purple"/"green" мигрируются.
 */

export const ACCENT_COOKIE = "opensea-accent";

/**
 * Маркер ручного выбора акцента. Есть `=1` — юзер ставил себе цвет сам,
 * дефолт админа на него не влияет. Нет — цвет берётся из дефолта.
 */
export const ACCENT_MANUAL_COOKIE = "opensea-accent-manual";

/** Заводской акцент (был зашит до админских дефолтов) — для миграции легаси-кук, см. FACTORY_THEME. */
export const FACTORY_ACCENT = "#0786ff";

/** Пресеты как на скрине (слева направо) */
export const ACCENT_PRESETS = [
  "#14b8a6", // teal
  "#3b82f6", // blue
  "#22c55e", // green
  "#ec4899", // pink
  "#f97316", // orange
  "#8b5cf6", // purple
  "#ef4444", // red (selected on screenshot)
  "#64748b", // grey
  "#eab308", // yellow
] as const;

export type Accent = string; // "#rrggbb"

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const LEGACY: Record<string, string> = {
  blue: "#0786ff",
  purple: "#8b5cf6",
  green: "#10b981",
};

function normalize(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (LEGACY[v]) return LEGACY[v];
  if (HEX_RE.test(v)) return v.toLowerCase();
  return null;
}

export function isAccent(value: unknown): value is Accent {
  return normalize(value) !== null;
}

export function coerceAccent(value: unknown, fallback = "#0786ff"): Accent {
  return normalize(value) ?? fallback.toLowerCase();
}

function hexToRgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function accentVars(hex: string): { accent: string; hover: string; soft: string } {
  const [r, g, b] = hexToRgb(hex);
  // hover — на ~14% светлее (как у blue: #0786ff -> #2092ff)
  const hover = rgbToHex(Math.min(255, r + 28), Math.min(255, g + 22), Math.min(255, b + 18));
  return { accent: hex.toLowerCase(), hover, soft: `rgba(${r},${g},${b},0.14)` };
}
