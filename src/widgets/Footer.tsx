/**
 * Футер: бренд + 4 колонки ссылок + низ с языком и копирайтом.
 * Ссылки-заглушки (`#`) — под будущие страницы docs/tos.
 * Все подписи — из словарей (массивы ссылок тоже там).
 */
"use client";

import { Logo } from "@/shared/ui/Logo";
import { LanguageSwitcher } from "@/features/language/LanguageSwitcher";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./Footer.module.css";

export function Footer() {
  const { t, dict } = useLanguage();

  const cols: Array<{ title: string; links: string[] }> = [
    { title: t("footer.colMarket"), links: dict.footer.marketLinks },
    { title: t("footer.colAccount"), links: dict.footer.accountLinks },
    { title: t("footer.colResources"), links: dict.footer.resourceLinks },
    { title: t("footer.colSocial"), links: dict.footer.socialLinks },
  ];

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.top}>
          <div className={styles.brand}>
            <Logo />
            <p className={styles.desc}>{t("footer.desc")}</p>
            {/* Меню раскрывается вверх, чтобы не упираться в край экрана */}
            <LanguageSwitcher dropUp />
          </div>
          <nav className={styles.cols} aria-label="Карта сайта">
            {cols.map((c) => (
              <div key={c.title}>
                <h3 className={styles.h}>{c.title}</h3>
                <ul className={styles.ul}>
                  {c.links.map((l) => (
                    <li key={l}>
                      <a href="#">{l}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={styles.bottom}>
          <span>{t("footer.rights")}</span>
        </div>
      </div>
    </footer>
  );
}
