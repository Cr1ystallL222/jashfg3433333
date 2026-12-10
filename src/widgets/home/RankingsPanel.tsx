/**
 * Правая панель главной (как в оригинале): COLLECTION / FLOOR / CHANGE.
 *
 * Режимы: NFTs — топ коллекций по объёму, Tokens — топ токенов по mcap.
 * Строки-коллекции ведут на `/collection/[slug]`, токены — никуда
 * (страниц токенов пока нет, поэтому div, а не ссылка).
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Avatar } from "@/shared/ui/Avatar";
import { Icon } from "@/shared/ui/Icon";
import { Verified } from "@/shared/ui/Verified";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { formatMcapUsd } from "@/shared/lib/format";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Collection, Timeframe } from "@/entities/collection/types";
import { TimeframeSelect } from "@/features/timeframe/TimeframeSelect";
import type { Token } from "@/entities/token/types";
import type { AssetTab } from "./HomeToolbar";
import { cn } from "@/shared/lib/cn";
import styles from "./RankingsPanel.module.css";

/** true на мобиле (≤700px). SSR — false, гидрация не расходится. */
function subscribeMobile(onChange: () => void): () => void {
  const mq = window.matchMedia("(max-width: 700px)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia("(max-width: 700px)").matches,
    () => false,
  );
}

/** Склейка догрузки без дублей (сравнение по slug) */
function mergeBySlug<T extends { slug: string }>(base: T[], fresh: T[]): T[] {
  if (base.length === 0) return [...fresh];
  if (fresh.length === 0) return [...base];
  const seen = new Set(base.map((x) => x.slug));
  const out = [...base];
  for (const item of fresh) {
    if (!seen.has(item.slug)) {
      seen.add(item.slug);
      out.push(item);
    }
  }
  return out;
}

/**
 * Иконка токена — КРУГЛАЯ (в отличие от квадратных аватарок NFT-коллекций).
 * Радиус = половина размера, чтобы и картинка, и скелетон были кругом.
 */
function TokenIcon({
  token,
  eager = false,
  size = 24,
}: {
  token: Token;
  eager?: boolean;
  size?: number;
}) {
  const r = size / 2;
  return (
    <span
      className={styles.tokenIcon}
      aria-hidden="true"
      style={{ overflow: "hidden", borderRadius: r }}
    >
      <Avatar
        name={token.symbol || token.name}
        size={size}
        radius={r}
        imageUrl={token.imageUrl}
        eager={eager}
      />
    </span>
  );
}

/** Режим строк панели: обычные или компактные */
export type PanelView = "list" | "compact";

/**
 * Верхняя строка правой колонки (уровень тулбара сетей): пилюли
 * NFTs/Tokens + таймфрейм + вид + разворот. Живёт в HomeScreen
 * над таблицей, чтобы быть на одной линии с пилюлями сетей слева.
 */
export function RankingsTopbar({
  asset,
  timeframe = "1d",
  onAsset,
  onTimeframe,
  view,
  onView,
  wide,
  onWide,
}: {
  asset: AssetTab;
  timeframe?: Timeframe;
  onAsset: (a: AssetTab) => void;
  onTimeframe: (t: Timeframe) => void;
  view: PanelView;
  onView: (v: PanelView) => void;
  wide: boolean;
  onWide: (w: boolean) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className={styles.topbar}>
      <div className={styles.pills} role="group" aria-label="assets">
        <button
          type="button"
          aria-pressed={asset === "nfts"}
          className={cn(styles.pill, asset === "nfts" && styles.pillActive)}
          onClick={() => onAsset("nfts")}
        >
          <Icon name="grid" size={14} />
          {t("home.nfts")}
        </button>
        <button
          type="button"
          aria-pressed={asset === "tokens"}
          className={cn(styles.pill, asset === "tokens" && styles.pillActive)}
          onClick={() => onAsset("tokens")}
        >
          <Icon name="tokens" size={14} />
          {t("home.tokens")}
        </button>
      </div>
      <Link href="/collections" className={styles.browseBtn}>
        Browse
      </Link>
      <div className={styles.tools}>
        {asset === "nfts" ? <TimeframeSelect value={timeframe} onChange={onTimeframe} /> : null}
        <span className={styles.viewBtns} role="group" aria-label="view">
          <button
            type="button"
            className={cn(styles.viewBtn, view === "list" && styles.viewActive)}
            onClick={() => onView("list")}
            aria-pressed={view === "list"}
            aria-label="list view"
          >
            <Icon name="burger" size={20} />
            <span className={styles.vtip} aria-hidden="true">
              List
            </span>
          </button>
          <button
            type="button"
            className={cn(styles.viewBtn, view === "compact" && styles.viewActive)}
            onClick={() => onView("compact")}
            aria-pressed={view === "compact"}
            aria-label="compact view"
          >
            <Icon name="grid" size={20} />
            <span className={styles.vtip} aria-hidden="true">
              Compact Table
            </span>
          </button>
          <button
            type="button"
            className={cn(styles.expandBtn, wide && styles.expandActive)}
            onClick={() => onWide(!wide)}
            aria-pressed={wide}
            aria-label="expand panel"
          >
            <Icon name="chevronsRight" size={20} />
            <span className={styles.vtip} aria-hidden="true">
              Expand
            </span>
          </button>
        </span>
      </div>
    </div>
  );
}

export function RankingsPanel({
  asset,
  collections,
  tokens,
  timeframe = "1d",
  view = "list",
}: {
  asset: AssetTab;
  collections: Collection[];
  tokens: Token[];
  timeframe?: Timeframe;
  view?: PanelView;
}) {
  const compact = view === "compact";
  const avaSize = compact ? 20 : 24;
  const numSize = compact ? 13 : 15;
  const { t } = useLanguage();
  const { fmtMoney, fmtMcap } = useCurrency();
  const tfFactor: Record<Timeframe, number> = {
    "30d": 4.2,
    "7d": 1,
    "1d": 0.18,
    "1h": 0.03,
    "15m": 0.008,
    "5m": 0.0025,
    "1m": 0.0005,
  };
  const tokenChange = (tk: Token): number => {
    if (timeframe === "1h") return tk.change1h ?? tk.change * 0.12;
    if (timeframe === "30d") return tk.change30d ?? tk.change * 2.2;
    if (timeframe === "7d") return tk.change;
    if (timeframe === "1d") return tk.change1d ?? tk.change;
    const base = tk.change1h ?? tk.change * 0.12;
    return base * (tfFactor[timeframe] / tfFactor["1h"]);
  };
  const colChange = (c: Collection): number => c.change * (tfFactor[timeframe] ?? 1);

  // Догрузка: сервер отдал 50 коллекций / 8 токенов, остальное (до 100 —
  // потолок API) тянем при прокрутке и клеим по slug без дублей.
  // Серверные ответы кешируются (SWR + диск), повторный визит — мгновенно.
  const [extraCols, setExtraCols] = useState<Collection[]>([]);
  const [extraToks, setExtraToks] = useState<Token[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingRef = useRef(false);
  // Пауза после провала (429/таймаут обогащения 100 штук), чтобы не долбить API
  const failAtRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const allCols = useMemo(() => mergeBySlug(collections, extraCols), [collections, extraCols]);
  const allToks = useMemo(() => mergeBySlug(tokens, extraToks), [tokens, extraToks]);

  const loadMore = useCallback(() => {
    if (loadingRef.current) return;
    // После провала — пауза 15с (иначе каждая прокрутка долбит упавший API)
    if (Date.now() - failAtRef.current < 15_000) return;
    const fail = () => {
      failAtRef.current = Date.now();
    };
    if (asset === "nfts") {
      if (allCols.length >= 100) return;
      loadingRef.current = true;
      setLoadingMore(true);
      // Обогащение 100 штук идёт долго — таймаут 90с, дальше повтор позже
      fetch("/api/collections?limit=100", {
        cache: "no-store",
        signal: AbortSignal.timeout(90_000),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok && Array.isArray(d.collections)) {
            setExtraCols((prev) => mergeBySlug(prev, d.collections as Collection[]));
          } else {
            fail();
          }
        })
        .catch(() => fail())
        .finally(() => {
          loadingRef.current = false;
          setLoadingMore(false);
        });
    } else {
      if (allToks.length >= 100) return;
      const next = allToks.length < 50 ? 50 : 100;
      loadingRef.current = true;
      setLoadingMore(true);
      fetch(`/api/tokens?limit=${next}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(90_000),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.ok && Array.isArray(d.tokens)) {
            setExtraToks((prev) => mergeBySlug(prev, d.tokens as Token[]));
          } else {
            fail();
          }
        })
        .catch(() => fail())
        .finally(() => {
          loadingRef.current = false;
          setLoadingMore(false);
        });
    }
  }, [asset, allCols.length, allToks.length]);

  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  // Сентинел в конце списка: показался во вьюпорте — тянем ещё.
  // root намеренно null (вьюпорт, не панель): на узких экранах скроллится
  // страница, а не панель — с root=панель триггер бы никогда не сработал.
  useEffect(() => {
    const sent = sentinelRef.current;
    if (!sent) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMoreRef.current();
      },
      { root: null, rootMargin: "600px" },
    );
    io.observe(sent);
    return () => io.disconnect();
  }, [asset]);

  // Все ряды, не 12: панель скроллится, аватарки догружаются лениво при прокрутке.
  // Мобила: только 5 рядов и аватары 40px (как в оригинале), без догрузки.
  const isMobile = useIsMobile();
  const ava = isMobile ? 40 : avaSize;
  const rows = asset === "nfts" ? [...allCols].sort((a, b) => colChange(b) - colChange(a)) : [];
  const tokenRows =
    asset === "tokens" ? [...allToks].sort((a, b) => tokenChange(b) - tokenChange(a)) : [];
  const shownRows = isMobile ? rows.slice(0, 5) : rows;
  const shownTokens = isMobile ? tokenRows.slice(0, 5) : tokenRows;
  const canLoadMore =
    !isMobile && (asset === "nfts" ? allCols.length < 100 : allToks.length < 100);

  return (
    <section className={cn(styles.panel, compact && styles.compact)} aria-label="rankings">
      <div className={styles.head}>
        <span>{t("home.collection")}</span>
        <span className={styles.hNum}>{t("home.floor")}</span>
        <span className={styles.hNum}>{t("home.change")}</span>
      </div>
      {asset === "nfts" ? (
        rows.length === 0 ? (
          <p className={styles.empty}>{t("home.empty")}</p>
        ) : (
          shownRows.map((c, i) => (
            <Link key={c.slug} href={`/collection/${c.slug}`} className={styles.row}>
              <span className={styles.name}>
                <span className={styles.tokenIcon} aria-hidden="true">
                  <Avatar
                    name={c.name}
                    imageUrl={c.imageUrl}
                    size={ava}
                    radius={6}
                    eager={i < 12}
                  />
                </span>
                <span className={styles.nameText}>
                  {c.name}
                  {c.verified ? <Verified size={14} /> : null}
                </span>
              </span>
              <span className={styles.num}>{fmtMoney(c.floor, c.floorSymbol)}</span>
              <span className={styles.num}>
                <ChangeBadge value={colChange(c)} size={numSize} weight={300} />
              </span>
            </Link>
          ))
        )
      ) : tokenRows.length === 0 ? (
        <p className={styles.empty}>{t("home.empty")}</p>
      ) : (
        shownTokens.map((tk, i) => (
          <div key={tk.slug} className={styles.row}>
            <span className={styles.name}>
              <TokenIcon token={tk} eager={i < 12} size={ava} />
              <span className={styles.nameText}>
                {tk.name}
                {tk.symbol ? <span className={styles.sym}>{tk.symbol}</span> : null}
                {tk.verified ? <Verified size={14} /> : null}
              </span>
            </span>
            <span className={styles.num}>{fmtMcap(tk.mcapUsd)}</span>
            <span className={styles.num}>
                <ChangeBadge value={tokenChange(tk)} size={numSize} weight={300} />
            </span>
          </div>
        ))
      )}
      {/* Сентинел догрузки + индикатор (пока есть что тянуть до 100) */}
      {canLoadMore ? (
        <>
          {loadingMore ? <p className={styles.more}>{t("home.loading")}</p> : null}
          <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
        </>
      ) : null}
    </section>
  );
}
