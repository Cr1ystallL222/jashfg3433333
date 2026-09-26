/**
 * Полоса блокировки под шапкой: видна всегда, пока юзер забанен.
 *
 * - Тонкая красная плашка на всю ширину: щит + «Аккаунт заблокирован» +
 *   ссылка в поддержку. Не закрывается — снять может только админ.
 * - Sticky сразу под шапкой (top = высота шапки), на всех страницах.
 * - Гостям и чистым аккаунтам не рендерится вообще (флаг banned из сессии).
 */
"use client";

import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useSession } from "@/features/auth/useSession";
import styles from "./BanBanner.module.css";

export function BanBanner() {
  const { t } = useLanguage();
  const { user } = useSession();
  if (!user?.banned) return null;
  return (
    <div className={styles.bar} role="alert">
      <div className={`container ${styles.inner}`}>
        <Icon name="shield" size={16} />
        <span className={styles.text}>
          {t("notifications.bannedTitle")} — {t("notifications.bannedText")}
        </span>
        <Link href="/support" className={styles.link}>
          {t("nav.support")}
        </Link>
      </div>
    </div>
  );
}
