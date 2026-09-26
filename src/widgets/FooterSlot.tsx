/**
 * Слот футера: прячет его на страницах без подвала (как в оригинале).
 *
 * Сейчас без футера — `/settings` (там своя двухколоночная
 * раскладка на всю высоту, подвал лишний) и `/admin` (та же
 * двухколоночная раскладка). Остальные роуты — с футером.
 * Список — в HIDE_FOOTER_PREFIXES, добавлять префиксы по мере нужды.
 */
"use client";

import { usePathname } from "next/navigation";
import { Footer } from "./Footer";

/** Префиксы роутов, где футер не показываем */
const HIDE_FOOTER_PREFIXES = ["/settings", "/admin", "/collections"];

export function FooterSlot() {
  const pathname = usePathname();
  if (HIDE_FOOTER_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return null;
  }
  return <Footer />;
}
