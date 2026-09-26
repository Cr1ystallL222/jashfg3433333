/**
 * Синяя галочка верификации (как в оригинале у имён коллекций).
 *
 * Как пользоваться:
 *   {c.verified ? <Verified size={16} /> : null}
 */
export function Verified({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="verified" role="img">
      <circle cx="12" cy="12" r="10" fill="var(--accent)" />
      <path
        d="m8 12.5 2.5 2.5L16 9.5"
        stroke="#fff"
        strokeWidth={2.2}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
