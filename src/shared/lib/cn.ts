/**
 * Утилита `cn` — склейка className.
 *
 * Зачем: в компонентах часто нужно условно добавлять классы
 * (`active`, `disabled`...). Писать тернарники в JSX шумно,
 * поэтому все пользуются этим хелпером.
 *
 * @example
 * cn(styles.btn, isActive && styles.active, className)
 */
export function cn(
  ...parts: Array<string | false | null | undefined>
): string {
  return parts.filter(Boolean).join(" ");
}
