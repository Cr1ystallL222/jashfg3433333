/**
 * SVG-флаги языков (инлайн, без картинок и эмодзи — эмодзи-флаги
 * на Windows рисуются буквами, поэтому рисуем сами).
 *
 * Упрощённые, но узнаваемые версии 24×18:
 * - RU: бело-сине-красный триколор; UA: сине-жёлтый биколор.
 * - EN: британский Union Jack (синее поле, белый/красный крест и диагонали).
 * - KZ: бирюзовое поле, золотое солнце (круг + лучи пунктиром)
 *   и орнамент-полоса слева.
 */
import type { Lang } from "@/shared/i18n/dictionaries";

export function FlagIcon({ lang }: { lang: Lang }) {
  const common = {
    width: 24,
    height: 18,
    viewBox: "0 0 24 18",
    "aria-hidden": true,
    style: { borderRadius: 4, display: "block" },
  } as const;

  if (lang === "RU") {
    return (
      <svg {...common}>
        <rect width="24" height="6" y="0" fill="#fff" />
        <rect width="24" height="6" y="6" fill="#0039A6" />
        <rect width="24" height="6" y="12" fill="#D52B1E" />
      </svg>
    );
  }

  if (lang === "UA") {
    return (
      <svg {...common}>
        <rect width="24" height="9" y="0" fill="#005BBB" />
        <rect width="24" height="9" y="9" fill="#FFD500" />
      </svg>
    );
  }

  if (lang === "KZ") {
    return (
      <svg {...common}>
        <rect width="24" height="18" fill="#00AFCA" />
        <rect width="4" height="18" fill="#FEC50C" opacity="0.9" />
        <circle cx="14.5" cy="9" r="2.6" fill="#FEC50C" />
        <circle
          cx="14.5"
          cy="9"
          r="4.6"
          fill="none"
          stroke="#FEC50C"
          strokeWidth="1.4"
          strokeDasharray="1.3 1.5"
        />
      </svg>
    );
  }

  // EN — Union Jack
  return (
    <svg {...common}>
      <rect width="24" height="18" fill="#012169" />
      <path d="M0 0L24 18M24 0L0 18" stroke="#fff" strokeWidth="3.5" />
      <path d="M0 0L24 18M24 0L0 18" stroke="#C8102E" strokeWidth="1.2" />
      <path d="M12 0V18M0 9H24" stroke="#fff" strokeWidth="6" />
      <path d="M12 0V18M0 9H24" stroke="#C8102E" strokeWidth="3.5" />
    </svg>
  );
}
