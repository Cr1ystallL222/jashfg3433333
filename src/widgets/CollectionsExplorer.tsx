/**
 * Проводник коллекций (клиентский): поиск + фильтр категории + таблица.
 * Используется страницей `/collections`.
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchBar } from "@/features/search/SearchBar";
import { Tabs } from "@/shared/ui/Tabs";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { CollectionTable } from "@/widgets/CollectionTable";
import { listCollections } from "@/entities/collection/api";
import type { Collection } from "@/entities/collection/types";

type Cat = "all" | Collection["category"];

export function CollectionsExplorer({ initialQuery = "" }: { initialQuery?: string }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState(initialQuery);
  const [cat, setCat] = useState<Cat>("all");
  const [items, setItems] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  const cats: Array<{ value: Cat; label: string }> = [
    { value: "all", label: t("collections.catAll") },
    { value: "trending", label: t("collections.catTrending") },
    { value: "notable", label: t("collections.catNotable") },
    { value: "top", label: t("collections.catTop") },
    { value: "pfp", label: t("collections.catPfp") },
    { value: "gaming", label: t("collections.catGaming") },
    { value: "art", label: t("collections.catArt") },
    { value: "cards", label: t("collections.catCards") },
  ];

  // Дебаунс поиска 250мс, чтобы не дёргать API на каждую букву
  const debounced = useMemo(() => query, [query]);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(debounced), 250);
    return () => clearTimeout(timer);
  }, [debounced]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listCollections({ query: debouncedQuery, category: cat, limit: 50 })
      .then((res) => alive && setItems(res))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [debouncedQuery, cat]);

  return (
    <div>
      <SectionHeader
        title={t("collections.title")}
        subtitle={t("collections.found", { count: items.length })}
      />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ flex: "1 1 260px" }}>
          <SearchBar value={query} onChange={setQuery} />
        </div>
        <Tabs value={cat} onChange={setCat} options={cats} />
      </div>
      {loading ? (
        <p style={{ color: "var(--muted)" }}>{t("collections.loading")}</p>
      ) : (
        <CollectionTable items={items} />
      )}
    </div>
  );
}
