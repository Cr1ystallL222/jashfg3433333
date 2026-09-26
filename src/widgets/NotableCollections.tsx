/**
 * Сетка «Заметные коллекции» — карточки с баннером.
 * Данные — проп, загрузка — на странице (серверный компонент).
 */
"use client";

import Link from "next/link";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { CollectionCard } from "@/entities/collection/ui/CollectionCard";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection } from "@/entities/collection/types";
import styles from "./NotableCollections.module.css";

export function NotableCollections({ items }: { items: Collection[] }) {
  const { t } = useLanguage();
  if (items.length === 0) return null;
  return (
    <section aria-label={t("notable.title")} className={styles.section}>
      <SectionHeader
        title={t("notable.title")}
        subtitle={t("notable.sub")}
        action={
          <Link href="/collections" className={styles.more}>
            {t("notable.all")}
          </Link>
        }
      />
      <div className={styles.grid}>
        {items.slice(0, 8).map((c) => (
          <CollectionCard key={c.slug} item={c} />
        ))}
      </div>
    </section>
  );
}
