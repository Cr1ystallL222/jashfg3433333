/**
 * Модалка глобального поиска — плашка как в оригинале OpenSea.
 *
 * Открывается кликом по полю "Search OpenSea" в шапке (и по клавише `/`).
 * Слева табы All/Collections/Tokens/Items, сверху пилюли сетей,
 * дальше секции трендовых коллекций и токенов (со спарклайнами).
 * Пустой запрос — витрина трендов, ввод — живой фильтр, Enter — на
 * страницу `/collections?q=`. Esc/клик по фону — закрыть.
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "@/shared/ui/Avatar";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { CHAINS, type Chain, type Token } from "@/entities/token/types";
import { listCollections } from "@/entities/collection/api";
import type { Collection } from "@/entities/collection/types";
import {
  formatChangeUsd,
  searchItems,
  trendingSearchCollections,
  trendingSearchTokens,
  type SearchCollection,
  type SearchItem,
} from "./search-data";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import styles from "./SearchModal.module.css";

type Tab = "all" | "collections" | "tokens" | "items";

/** Подписи и цвета сетей для круглых пилюль */
const CHAIN_META: Record<Chain, { label: string; abbr: string; color: string }> = {
  ethereum: { label: "Ethereum", abbr: "ETH", color: "#627eea" },
  solana: { label: "Solana", abbr: "SOL", color: "#9945ff" },
  base: { label: "Base", abbr: "BASE", color: "#0052ff" },
  polygon: { label: "Polygon", abbr: "POL", color: "#8247e5" },
  arbitrum: { label: "Arbitrum", abbr: "ARB", color: "#28a0f0" },
  optimism: { label: "Optimism", abbr: "OP", color: "#ff0420" },
  avalanche: { label: "Avalanche", abbr: "AVAX", color: "#e84142" },
  bnb: { label: "BNB Chain", abbr: "BNB", color: "#f0b90b" },
};

/** Доп. сети — показываются в ряду при клике на More (иконками, не текстом) */
const EXTRA_CHAINS: { key: string; label: string }[] = [
  { key: "monad", label: "Monad" },
  { key: "ink", label: "Ink" },
  { key: "apechain", label: "ApeChain" },
  { key: "megaeth", label: "MegaETH" },
  { key: "soneium", label: "Soneium" },
  { key: "somnia", label: "Somnia" },
  { key: "animechain", label: "AnimeChain" },
  { key: "b3", label: "B3" },
  { key: "berachain", label: "Berachain" },
  { key: "blast", label: "Blast" },
  { key: "flow", label: "Flow" },
  { key: "ronin", label: "Ronin" },
  { key: "sei", label: "Sei" },
  { key: "unichain", label: "Unichain" },
  { key: "zora", label: "Zora" },
  { key: "abstract", label: "Abstract" },
  { key: "hyperevm", label: "HyperEVM" },
  { key: "hyperliquid", label: "Hyperliquid" },
];

const EXTRA_LABELS: Record<string, string> = Object.fromEntries(
  EXTRA_CHAINS.map((c) => [c.key, c.label]),
);

/** Название сети для aria/тултипа: основная 8 + доп. список */
function chainLabel(c: string): string {
  return CHAIN_META[c as Chain]?.label ?? EXTRA_LABELS[c] ?? c;
}

/** Синяя галочка верификации как в оригинале */
function VerifiedBadge() {
  return (
    <span className={styles.verified} aria-label="Verified">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2 14.5 4.5 18 4.6 18.6 8.1 21.5 10.2 20.2 13.4 21.5 16.6 18.6 18.7 18 22.2 14.5 22.3 12 24.8 9.5 22.3 6 22.2 5.4 18.7 2.5 16.6 3.8 13.4 2.5 10.2 5.4 8.1 6 4.6 9.5 4.5Z" transform="scale(0.92) translate(1,0.4)" />
        <path
          d="m9.2 12.3 2 2 3.6-4"
          stroke="#101011"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/** Сеть живья → наши 8 пилюль (неизвестная — ethereum, бейдж не врёт сильно) */
function mapSearchChain(raw: string | undefined): Chain {
  const c = (raw ?? "").toLowerCase();
  return (CHAINS as string[]).includes(c) ? (c as Chain) : "ethereum";
}

/** Живая коллекция → строка поиска (флор уже в USD, см. server/opensea.ts) */
function toSearchCollection(c: Collection): SearchCollection {
  return {
    key: c.slug,
    name: c.name,
    floorUsd: c.floor,
    change: c.change,
    verified: !!c.verified,
    chain: mapSearchChain(c.chain),
    href: `/collection/${c.slug}`,
    imageUrl: c.imageUrl,
  };
}

/** Цвет изменения: +зелёный / −красный / 0 серый */
function changeClass(value: number): string {
  if (value > 0) return styles.up;
  if (value < 0) return styles.down;
  return styles.flat;
}

/** Мини-график токена: ломаная по точкам, зелёная/красная по знаку */
function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  const points = useMemo(() => {
    const w = 84;
    const h = 34;
    const pad = 2;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    return data
      .map((v, i) => {
        const x = pad + (i / (data.length - 1)) * (w - pad * 2);
        const y = h - pad - ((v - min) / span) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [data]);
  return (
    <svg
      className={styles.spark}
      width="84"
      height="34"
      viewBox="0 0 84 34"
      fill="none"
      aria-hidden="true"
    >
      <polyline
        points={points}
        stroke={positive ? "var(--success)" : "var(--danger)"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Иконка сети: картинка; пока грузится (или упала) — скелет-кружок, без буквы */
function ChainIcon({
  chain,
  size = 22,
  className,
}: {
  chain: string;
  size?: number;
  className?: string;
}) {
  const [ok, setOk] = useState<boolean | null>(null);
  const url = `https://icons.llamao.fi/icons/chains/rsz_${chain}.jpg`;

  useEffect(() => {
    setOk(null);
    const img = new window.Image();
    img.decoding = "async";
    img.src = url;
    img.onload = () => setOk(true);
    img.onerror = () => setOk(false);
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [url]);

  const cls = `${styles.chainIcon} ${className ?? ""}`;
  const style = { width: size, height: size };

  if (ok === true) {
    return <img src={url} alt="" className={cls} style={style} />;
  }
  return (
    <span
      className={`${cls} ${styles.chainIconSkel}`}
      style={style}
      aria-label={chainLabel(chain)}
    />
  );
}

/** Аватар с мини-бейджем сети в углу (как в оригинале) */
function SearchAvatar({ name, chain, imageUrl }: { name: string; chain: Chain; imageUrl?: string }) {
  return (
    <span className={styles.avatarWrap}>
      <Avatar name={name} size={40} imageUrl={imageUrl} />
      <ChainIcon chain={chain} size={16} className={styles.chainBadge} />
    </span>
  );
}

function CollectionRow({
  item,
  onNavigate,
}: {
  item: SearchCollection;
  onNavigate: () => void;
}) {
  const { fmtUsd } = useCurrency();
  return (
    <Link href={item.href} className={styles.card} onClick={onNavigate}>
      <SearchAvatar name={item.name} chain={item.chain} imageUrl={item.imageUrl} />
      <span className={styles.cardMeta}>
        <span className={styles.cardName}>
          {item.name} {item.verified ? <VerifiedBadge /> : null}
        </span>
        <span className={styles.cardSub}>
          <span className={styles.price}>{fmtUsd(item.floorUsd)}</span>
          <span className={changeClass(item.change)}>{formatChangeUsd(item.change)}</span>
        </span>
      </span>
    </Link>
  );
}

function TokenRow({ item, onNavigate }: { item: Token; onNavigate: () => void }) {
  const { fmtMcap } = useCurrency();
  return (
    <Link
      href={`/collections?q=${encodeURIComponent(item.name)}`}
      className={styles.card}
      onClick={onNavigate}
    >
      <SearchAvatar name={item.name} chain={item.chain} imageUrl={item.imageUrl} />
      <span className={styles.cardMeta}>
        <span className={styles.cardName}>
          {item.name} {item.verified ? <VerifiedBadge /> : null}
        </span>
        <span className={styles.cardSub}>
          <span className={styles.price}>{fmtMcap(item.mcapUsd)}</span>
          <span className={changeClass(item.change)}>{formatChangeUsd(item.change)}</span>
        </span>
      </span>
      <Sparkline data={item.spark} positive={item.change >= 0} />
    </Link>
  );
}

export function SearchModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { t } = useLanguage();
  const { fmtUsd, fmtMcap } = useCurrency();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [chain, setChain] = useState<string>("all");
  const [moreOpen, setMoreOpen] = useState(false);

  // Esc — закрыть, фон под модалкой не скроллится (лочим html, а не body)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevHtml = document.documentElement.style.overflow;
    const prevBody = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prevHtml;
      document.body.style.overflow = prevBody;
    };
  }, [onClose]);

  const query = q.trim().toLowerCase();
  const matchChain = (c: Chain) => chain === "all" || c === chain;

  // Живьё (прокси без ключа): коллекции + токены, молча мимо при ошибке.
  // Пусто/ошибка — остаёмся на статике из search-data (фолбэк ниже).
  const [liveCollections, setLiveCollections] = useState<SearchCollection[] | null>(null);
  const [liveTokens, setLiveTokens] = useState<Token[] | null>(null);
  const [itemThumbs, setItemThumbs] = useState<Record<string, string[]>>({});
  const [liveItems, setLiveItems] = useState<{ q: string; items: SearchItem[] } | null>(null);
  const liveItemsQueryRef = useRef("");

  useEffect(() => {
    let alive = true;
    listCollections({ limit: 30 })
      .then((res) => alive && setLiveCollections(res.map(toSearchCollection)))
      .catch(() => {});
    fetch("/api/tokens?limit=12", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (alive && d.ok && Array.isArray(d.tokens)) setLiveTokens(d.tokens as Token[]);
      })
      .catch(() => {});
    // Живые превью предметов (seadn CDN, как у коллекций) — вместо picsum
    const slugs = [...new Set(searchItems.map((i) => i.collectionSlug))];
    slugs.forEach((slug) => {
      fetch(`/api/collections/${encodeURIComponent(slug)}/thumbs?limit=8`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (alive && d.ok && Array.isArray(d.thumbs) && d.thumbs.length > 0) {
            const urls = (d.thumbs as Array<string | { url?: unknown }>)
              .map((t) => (typeof t === "string" ? t : typeof t?.url === "string" ? t.url : ""))
              .filter((u) => u !== "");
            if (urls.length > 0) setItemThumbs((prev) => ({ ...prev, [slug]: urls }));
          }
        })
        .catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, []);

  // Живой NFT-поиск: набор текста → /api/search/items (debounce 350ms)
  useEffect(() => {
    const qq = q.trim();
    if (!qq) {
      liveItemsQueryRef.current = "";
      setLiveItems(null);
      return;
    }
    const timer = window.setTimeout(() => {
      liveItemsQueryRef.current = qq.toLowerCase();
      fetch(`/api/search/items?query=${encodeURIComponent(qq)}&limit=8`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok && Array.isArray(d.items) && liveItemsQueryRef.current === qq.toLowerCase()) {
            setLiveItems({ q: qq.toLowerCase(), items: d.items as SearchItem[] });
          }
        })
        .catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [q]);

  const collections = useMemo(
    () =>
      (liveCollections ?? trendingSearchCollections).filter(
        (c) => (!query || c.name.toLowerCase().includes(query)) && matchChain(c.chain),
        // eslint-disable-next-line react-hooks/exhaustive-deps
      ),
    [query, chain, liveCollections],
  );
  const tokens = useMemo(
    () =>
      (liveTokens ?? trendingSearchTokens).filter(
        (tk) =>
          (!query ||
            tk.name.toLowerCase().includes(query) ||
            tk.symbol.toLowerCase().includes(query)) &&
          matchChain(tk.chain),
        // eslint-disable-next-line react-hooks/exhaustive-deps
      ),
    [query, chain, liveTokens],
  );
  const isQueryLive = !!liveItems && query !== "" && liveItems.q === query;
  const items = useMemo(() => {
    // Живой поиск по запросу — приоритет над статикой
    if (isQueryLive && liveItems && liveItems.items.length > 0) return liveItems.items;
    const perSlugIndex: Record<string, number> = {};
    return searchItems
      .filter(
        (i) =>
          !query ||
          i.name.toLowerCase().includes(query) ||
          i.collectionName.toLowerCase().includes(query),
      )
      .map((i) => {
        const thumbs = itemThumbs[i.collectionSlug];
        if (!thumbs || thumbs.length === 0) return i;
        const idx = (perSlugIndex[i.collectionSlug] = (perSlugIndex[i.collectionSlug] ?? 0));
        perSlugIndex[i.collectionSlug] = idx + 1;
        return { ...i, imageUrl: thumbs[idx % thumbs.length] };
      });
  }, [query, itemThumbs, liveItems, isQueryLive]);
  const isSearching = query.length > 0;
  const showCollections = tab === "all" || tab === "collections";
  const showTokens = tab === "all" || tab === "tokens";
  const showItems = tab === "all" || tab === "items";
  // Витрина трендов — по 6 карточек, выдача поиска — до 8
  const limit = isSearching || tab !== "all" ? 8 : 6;

  const tabs: { id: Tab; label: string; icon: "compass" | "grid" | "tokens" | "image" }[] = [
    { id: "all", label: t("searchModal.all"), icon: "compass" },
    { id: "collections", label: t("searchModal.collections"), icon: "grid" },
    { id: "tokens", label: t("searchModal.tokens"), icon: "tokens" },
    { id: "items", label: t("searchModal.items"), icon: "image" },
  ];

  const goToResults = () => {
    router.push(`/collections${query ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
    onClose();
  };

  const nothingFound =
    isSearching &&
    (!showCollections || collections.length === 0) &&
    (!showTokens || tokens.length === 0) &&
    (!showItems || items.length === 0);

  return (
    <div className={styles.overlay}>
      <div
        className={styles.backdrop}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      />
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label={t("searchModal.title")}>
        <div className={styles.head}>
          <input
            className={styles.title}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") goToResults();
            }}
            placeholder={t("searchModal.title")}
            aria-label={t("searchModal.searchAria")}
            type="search"
            autoFocus
          />
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label={t("searchModal.closeAria")}
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className={styles.body}>
          <nav className={styles.side} aria-label={t("searchModal.title")}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.sideBtn} ${tab === item.id ? styles.active : ""}`}
                onClick={() => setTab(item.id)}
              >
                <Icon name={item.icon} size={19} />
                {item.label}
              </button>
            ))}
          </nav>

          <div className={styles.content}>
            <div className={styles.chains}>
              <button
                type="button"
                className={`${styles.pill} ${chain === "all" ? styles.active : ""}`}
                onClick={() => setChain("all")}
              >
                {t("searchModal.all")}
              </button>
              {CHAINS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={CHAIN_META[c].label}
                  className={`${styles.chainBtn} ${chain === c ? styles.active : ""}`}
                  onClick={() => setChain(chain === c ? "all" : c)}
                >
                  <ChainIcon chain={c} size={18} />
                </button>
              ))}
              <button
                type="button"
                className={`${styles.pill} ${styles.moreBtn} ${moreOpen ? styles.active : ""}`}
                onClick={() => setMoreOpen((v) => !v)}
                aria-expanded={moreOpen}
              >
                {t("searchModal.more")}{" "}
                <span
                  className={styles.moreChev}
                  style={{ transform: moreOpen ? "rotate(180deg)" : undefined }}
                >
                  <Icon name="chevDown" size={14} />
                </span>
              </button>
              {moreOpen
                ? EXTRA_CHAINS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      aria-label={c.label}
                      className={`${styles.chainBtn} ${chain === c.key ? styles.active : ""}`}
                      onClick={() => setChain(chain === c.key ? "all" : c.key)}
                    >
                      <ChainIcon chain={c.key} size={18} />
                    </button>
                  ))
                : null}
            </div>

            {nothingFound ? (
              <div className={styles.empty}>
                <span className={styles.emptyIcon}>
                  <Icon name="close" size={26} />
                </span>
                <div className={styles.emptyTitle}>{t("searchModal.empty")}</div>
                <div className={styles.emptyHint}>{t("searchModal.emptyHint")}</div>
              </div>
            ) : (
              <>
                {showCollections && collections.length > 0 ? (
                  <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                      {isSearching || tab !== "all"
                        ? t("searchModal.results")
                        : t("searchModal.trendingCollections")}
                    </h2>
                    <div className={styles.grid}>
                      {collections
                        .slice(0, limit)
                        .map((c) => (
                          <CollectionRow key={c.key} item={c} onNavigate={onClose} />
                        ))}
                    </div>
                  </section>
                ) : null}

                {showTokens && tokens.length > 0 ? (
                  <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>
                      {isSearching || tab !== "all"
                        ? t("searchModal.results")
                        : t("searchModal.trendingTokens")}
                    </h2>
                    <div className={styles.grid}>
                      {tokens.slice(0, limit).map((tk) => (
                        <TokenRow key={tk.slug} item={tk} onNavigate={onClose} />
                      ))}
                    </div>
                  </section>
                ) : null}

                {showItems && items.length > 0 && (isSearching || tab === "items") ? (
                  <section className={styles.section}>
                    <h2 className={styles.sectionTitle}>{t("searchModal.results")}</h2>
                    <div className={styles.grid}>
                      {items.slice(0, limit).map((i) => (
                        <Link key={i.id} href={i.href} className={styles.card} onClick={onClose}>
                          <Avatar name={i.name} size={40} imageUrl={i.imageUrl} />
                          <span className={styles.cardMeta}>
                            <span className={styles.cardName}>{i.name}</span>
                            <span className={styles.cardSub}>
                              <span>{i.collectionName}</span>
                              <span className={styles.price}>
                                {i.priceUsd != null ? fmtUsd(i.priceUsd) : null}
                              </span>
                            </span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                ) : null}

                {null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
