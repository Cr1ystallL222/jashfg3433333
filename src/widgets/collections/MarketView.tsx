"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/shared/ui/Avatar";
import { Icon } from "@/shared/ui/Icon";
import { Verified } from "@/shared/ui/Verified";
import { playNotifySound } from "@/shared/lib/notify-sound";
import { filterByFuzzy } from "@/shared/lib/fuzzy-search";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Token } from "@/entities/token/types";
import { mockTokens } from "@/entities/token/mocks";
import type { Collection } from "@/entities/collection/types";
import { mockCollections } from "@/entities/collection/mocks";
import { listCollections } from "@/entities/collection/api";
import layout from "./MarketLayout.module.css";
import table from "./MarketTable.module.css";

type FilterType = "collections" | "tokens";
type TopTab = "trending" | "top" | "watchlist" | "new";
type SortKey = "price" | "change1h" | "change1d" | "change30d" | "vol" | "fdv";

const CHAIN_META: Record<string, { label: string; color: string }> = {
  All: { label: "All", color: "#2a2a2e" },
  Ethereum: { label: "Ethereum", color: "#627eea" },
  Solana: { label: "Solana", color: "#9945ff" },
  Base: { label: "Base", color: "#0052ff" },
  Arbitrum: { label: "Arbitrum", color: "#28a0f0" },
  Polygon: { label: "Polygon", color: "#8247e5" },
  Optimism: { label: "Optimism", color: "#ff0420" },
  Avalanche: { label: "Avalanche", color: "#e84142" },
  BNB: { label: "BNB Chain", color: "#f0b90b" },
  // extras from screenshot
  HyperEVM: { label: "HyperEVM", color: "#00d1b2" },
  Abstract: { label: "Abstract", color: "#00ff85" },
  Monad: { label: "Monad", color: "#5b2cff" },
  Ink: { label: "Ink", color: "#7a3cff" },
  MegaETH: { label: "MegaETH", color: "#00c2ff" },
  Soneium: { label: "Soneium", color: "#ff4d4d" },
  Somnia: { label: "Somnia", color: "#8b5cf6" },
  B3: { label: "B3", color: "#00aaff" },
  Berachain: { label: "Berachain", color: "#ffb800" },
  Blast: { label: "Blast", color: "#f0ff00" },
  Flow: { label: "Flow", color: "#00ef8b" },
  Ronin: { label: "Ronin", color: "#0046ff" },
  Sei: { label: "Sei", color: "#9e1a1a" },
  Shape: { label: "Shape", color: "#fff" },
  Unichain: { label: "Unichain", color: "#ff00e5" },
  Zora: { label: "Zora", color: "#0052ff" },
  Hyperliquid: { label: "Hyperliquid", color: "#00d395" },
  ApeChain: { label: "ApeChain", color: "#0052ff" },
};

const CHAINS_LIST = Object.keys(CHAIN_META).filter((k) => k !== "All");

function ChainIcon({ name, url }: { name: string; url: string | null }) {
  const [state, setState] = useState<"load" | "ok" | "fail">(url ? "load" : "fail");

  useEffect(() => {
    if (!url) {
      setState("fail");
      return;
    }
    setState("load");
    const img = new window.Image();
    img.decoding = "async";
    img.src = url;
    img.onload = () => setState("ok");
    img.onerror = () => setState("fail");
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [url]);

  if (url && state === "ok") {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt=""
        width={16}
        height={16}
        decoding="async"
        style={{ borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
      />
    );
  }
  return <span className={layout.chainIconSkel} aria-hidden="true" />;
}

const CHAIN_ALIASES: Record<string, string[]> = {
  Ethereum: ["eth", "ether", "эфир", "ethereum", "ethe", "етер"],
  BNB: ["bnb", "binance", "бнб"],
  Avalanche: ["avax", "avalanche"],
  Polygon: ["matic", "polygon"],
  Optimism: ["op", "optimism"],
  Arbitrum: ["arb", "arbitrum"],
  Solana: ["sol", "solana"],
  Hyperliquid: ["hyper", "hyp"],
};

const COLLECTION_CATS = [
  "All",
  "Agents",
  "Art",
  "Gaming",
  "Liquidity Positions",
  "Memberships",
  "Music",
  "PFPs",
  "Photography",
  "Domain Names",
  "Sports Collectibles",
  "Physical Collectibles",
  "Virtual Worlds",
];

const TOKEN_CATS = [
  "All",
  "Layer 1",
  "Layer 2",
  "Stablecoins",
  "Smart Contract Platform",
  "DeFi",
  "AI",
  "Pump.fun",
  "Dog Themed",
  "NFT Strategy",
  "Zora Creator",
];

function collectionNftCategory(c: Collection): string {
  const name = c.name.toLowerCase();
  const slug = c.slug.toLowerCase();
  if (name.includes("agent")) return "Agents";
  if (c.category === "art" || name.includes("art")) return "Art";
  if (c.category === "gaming" || name.includes("game")) return "Gaming";
  if (name.includes("liquid")) return "Liquidity Positions";
  if (name.includes("member")) return "Memberships";
  if (name.includes("music")) return "Music";
  if (c.category === "pfp" || name.includes("punk") || name.includes("ape") || name.includes("pudgy") || name.includes("milady")) return "PFPs";
  if (name.includes("photo")) return "Photography";
  if (name.includes("domain") || name.includes("ens") || slug.includes("domain")) return "Domain Names";
  if (name.includes("sport")) return "Sports Collectibles";
  if (name.includes("physical") || name.includes("courtyard")) return "Physical Collectibles";
  if (name.includes("world") || name.includes("otherdeed") || name.includes("sandbox") || name.includes("virtual")) return "Virtual Worlds";
  const pool = COLLECTION_CATS.slice(1);
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return pool[h % pool.length]!;
}

function formatPrice(v: number): string {
  if (v >= 1) return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (v >= 0.01) return `$${v.toFixed(4)}`;
  return `$${v.toFixed(6)}`;
}
function formatMoney(v: number): string {
  if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}
function formatChange(v: number): string {
  const s = v > 0 ? "+" : "";
  return `${s}${v.toFixed(1)}%`;
}

export function MarketView() {
  const { t } = useLanguage();
  const [filterType, setFilterType] = useState<FilterType>("tokens");
  const [topTab, setTopTab] = useState<TopTab>("trending");
  const [chainFilter, setChainFilter] = useState<string>("All");
  const [chainSearch, setChainSearch] = useState("");
  const [fdvFilter, setFdvFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("vol");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [tokens, setTokens] = useState<Token[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [watchlist, setWatchlist] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem("opensea-watchlist");
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  });
  const [watchToast, setWatchToast] = useState<string | null>(null);
  const watchToastTimerRef = useRef<number | null>(null);
  const [chainsOpen, setChainsOpen] = useState(true);
  const [fdvOpen, setFdvOpen] = useState(true);
  const [categoryOpen, setCategoryOpen] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [hasNFT, setHasNFT] = useState(false);
  const [branded, setBranded] = useState(false);
  const [floorCurrency, setFloorCurrency] = useState("ETH");
  const [floorMin, setFloorMin] = useState("");
  const [floorMax, setFloorMax] = useState("");
  const [floorApplied, setFloorApplied] = useState<{ cur: string; min: string; max: string } | null>(null);
  const [isVerified, setIsVerified] = useState(false);
  const [brandedCollection, setBrandedCollection] = useState(false);
  const [floorOpen, setFloorOpen] = useState(false);
  const [topOfferOpen, setTopOfferOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [filtersCollapsed, setFiltersCollapsed] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);
  const sheetHeadRef = useRef<HTMLDivElement>(null);
  const sheetDragRef = useRef({ startY: 0, y: 0, dragging: false });
  const [visibleCount, setVisibleCount] = useState(20);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      fetch("/api/tokens?limit=40", { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => (d.ok ? (d.tokens as Token[]) : []))
        .catch(() => []),
      listCollections({ limit: 40 }).catch(() => []),
    ]).then(([tk, col]) => {
      if (!alive) return;
      const seen = new Set<string>();
      const uniqTk = (tk as Token[]).filter((x) => {
        if (seen.has(x.slug)) return false;
        seen.add(x.slug);
        return true;
      });
      const seenCol = new Set<string>();
      const uniqCol = (col as Collection[]).filter((x) => {
        if (seenCol.has(x.slug)) return false;
        seenCol.add(x.slug);
        return true;
      });
      setTokens(uniqTk);
      setCollections(uniqCol);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const chainIconUrl = (name: string): string | null => {
    const id = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    // Llama icons use rsz_{id}.jpg — bnb is bsc in Trust/Llama
    const map: Record<string, string> = { bnb: "bsc", apechain: "apechain", avalanche: "avalanche" };
    const key = map[id] ?? id;
    // Для All иконки нет
    if (key === "all") return null;
    return `https://icons.llamao.fi/icons/chains/rsz_${key}.jpg`;
  };

  const toggleWatch = (id: string, name?: string) => {
    const isDesktop =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(max-width: 1023px)").matches;
    // фолбэк для старых браузеров — touch => телефон
    const isTouch = typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
    const isPc = isDesktop && !isTouch;
    let added = false;
    setWatchlist((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else {
        next.add(id);
        added = true;
      }
      try {
        localStorage.setItem("opensea-watchlist", JSON.stringify([...next]));
      } catch {}
      return next;
    });
    if (added && isPc) {
      try {
        playNotifySound();
      } catch {}
      setWatchToast(name ? `Added ${name} to watchlist` : "Added to watchlist");
      if (watchToastTimerRef.current) window.clearTimeout(watchToastTimerRef.current);
      watchToastTimerRef.current = window.setTimeout(() => setWatchToast(null), 2800);
    }
  };

  const chainsFiltered = useMemo(() => {
    const pool = CHAINS_LIST;
    if (!chainSearch.trim()) return pool;
    return filterByFuzzy(pool, chainSearch, (c) => {
      const label = CHAIN_META[c]?.label ?? c;
      return [c, label, label.replace(/\s+/g, ""), ...(CHAIN_ALIASES[c] ?? [])];
    });
  }, [chainSearch]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const fdvRange = (label: string): [number, number] | null => {
    if (label === "all") return null;
    const m: Record<string, [number, number]> = {
      "< $25K": [0, 25_000],
      "$25K - $50K": [25_000, 50_000],
      "$50K - $100K": [50_000, 100_000],
      "$100K - $500K": [100_000, 500_000],
      "$500K - $1M": [500_000, 1_000_000],
      "$1M - $10M": [1_000_000, 10_000_000],
      "$10M - $100M": [10_000_000, 100_000_000],
      "$100M - $1B": [100_000_000, 1_000_000_000],
      "$1B+": [1_000_000_000, Infinity],
    };
    return m[label] ?? null;
  };
  const tokenCategory = (tk: Token): string => {
    const sym = tk.symbol.toLowerCase();
    const name = tk.name.toLowerCase();
    if (["usdt", "usdc", "dai", "tusd", "busd", "usde", "sui"].includes(sym)) return "Stablecoins";
    if (["bonk", "mew", "doge", "shib", "pepe", "floki"].some((k) => sym.includes(k) || name.includes(k))) return "Dog Themed";
    if (name.includes("ai") || sym === "sogni" || name.includes("sogni") || name.includes("arc")) return "AI";
    if ((tk.chain as unknown as string) === "zora") return "Zora Creator";
    if (["pump", "meme", "giga", "stonk"].some((k) => name.includes(k) || sym.includes(k))) return "Pump.fun";
    if (["swap", "fuel", "market", "finance", "aero", "arc", "derive"].some((k) => name.includes(k) || sym.includes(k))) return "DeFi";
    if (["nft", "strategy", "crypt", "collect"].some((k) => name.includes(k))) return "NFT Strategy";
    if (["base", "arbitrum", "optimism", "polygon", "blast", "unichain", "soneium", "ink", "abstract", "monad", "megaeth", "hyperevm", "b3", "shape", "stable chain"].includes(tk.chain))
      return "Layer 2";
    if (["solana", "avalanche", "bnb", "sei", "flow", "ronin", "gunz"].includes(tk.chain)) return "Layer 1";
    if (name.includes("platform") || sym === "sol" || sym === "eth") return "Smart Contract Platform";
    // детерминированный фолбэк чтобы каждый токен куда-то попал
    const cats = ["Layer 1", "Layer 2", "Stablecoins", "Smart Contract Platform", "DeFi", "AI", "Pump.fun", "Dog Themed", "NFT Strategy", "Zora Creator"];
    let h = 0;
    for (let i = 0; i < sym.length; i++) h = (h * 31 + sym.charCodeAt(i)) >>> 0;
    return cats[h % cats.length]!;
  };

  const filteredTokens = useMemo(() => {
    let list = [...tokens].filter((tk) => !!tk.imageUrl);
    if (chainFilter !== "All") {
      list = list.filter((tk) => tk.chain.toLowerCase() === chainFilter.toLowerCase());
    }
    const range = fdvRange(fdvFilter);
    if (range) {
      const [lo, hi] = range;
      list = list.filter((tk) => {
        const v = tk.fdvUsd ?? tk.mcapUsd;
        return v >= lo && v < hi;
      });
    }
    if (categoryFilter !== "All") {
      list = list.filter((tk) => tokenCategory(tk) === categoryFilter);
    }
    if (hasNFT) list = list.filter((tk) => !!tk.imageUrl && (tk.verified || tk.chain === "ethereum"));
    if (branded) list = list.filter((tk) => tk.verified);
    if (topTab === "watchlist") list = list.filter((tk) => watchlist.has(tk.slug));
    if (topTab === "new") list = [...list].sort((a, b) => (b.spark[0] ?? 0) - (a.spark[0] ?? 0));
    else if (topTab === "top") list = [...list].sort((a, b) => (b.fdvUsd ?? b.mcapUsd) - (a.fdvUsd ?? a.mcapUsd));
    // sorting
    const dir = sortDir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const get = (tk: Token) => {
        if (sortKey === "price") return tk.priceUsd ?? 0;
        if (sortKey === "change1h") return tk.change1h ?? 0;
        if (sortKey === "change1d") return tk.change1d ?? tk.change;
        if (sortKey === "change30d") return tk.change30d ?? 0;
        if (sortKey === "vol") return tk.vol1d ?? 0;
        if (sortKey === "fdv") return tk.fdvUsd ?? tk.mcapUsd;
        return 0;
      };
      return (get(a) - get(b)) * dir;
    });
    return list;
  }, [tokens, chainFilter, fdvFilter, topTab, watchlist, sortKey, sortDir]);

  const filteredCollections = useMemo(() => {
    let list = [...collections].filter((c) => !!c.imageUrl);
    if (chainFilter !== "All") {
      list = list.filter((c) => (c.chain ?? "").toLowerCase() === chainFilter.toLowerCase());
    }
    if (floorApplied) {
      const min = floorApplied.min.trim() === "" ? 0 : Number(floorApplied.min);
      const max = floorApplied.max.trim() === "" ? Infinity : Number(floorApplied.max);
      if (Number.isFinite(min) && Number.isFinite(max)) {
        list = list.filter((c) => c.floor >= min && c.floor <= max);
      }
    }
    if (isVerified) list = list.filter((c) => !!c.verified);
    if (brandedCollection) list = list.filter((c) => !!c.verified || !!c.bannerUrl);
    const range = fdvRange(fdvFilter);
    if (range) {
      const [lo, hi] = range;
      list = list.filter((c) => {
        const v = c.floor * c.supply;
        return v >= lo && v < hi;
      });
    }
    if (categoryFilter !== "All") {
      list = list.filter((c) => collectionNftCategory(c) === categoryFilter);
    }
    if (hasNFT) list = list.filter((c) => !!c.imageUrl);
    if (branded) list = list.filter((c) => !!c.verified);
    if (topTab === "watchlist") list = list.filter((c) => watchlist.has(c.slug));
    return list;
  }, [collections, chainFilter, fdvFilter, categoryFilter, hasNFT, branded, topTab, watchlist]);

  const isTokens = filterType === "tokens";

  // Сброс видимых при смене фильтров
  useEffect(() => {
    setVisibleCount(20);
  }, [filterType, chainFilter, fdvFilter, topTab, categoryFilter, hasNFT, branded, floorApplied, isVerified, brandedCollection]);

  // Бесконечная подгрузка — по лесенке, триггер почти у низа (800px до конца)
  const loadingMoreRef = useRef(false);
  const tokensRef = useRef(tokens);
  const collectionsRef = useRef(collections);
  const filterRef = useRef(filterType);
  const visibleRef = useRef(visibleCount);
  const topTabRef = useRef(topTab);
  const filteredLenRef = useRef(0);
  useEffect(() => {
    loadingMoreRef.current = isLoadingMore;
  }, [isLoadingMore]);
  useEffect(() => {
    tokensRef.current = tokens;
  }, [tokens]);
  useEffect(() => {
    collectionsRef.current = collections;
  }, [collections]);
  useEffect(() => {
    filterRef.current = filterType;
  }, [filterType]);
  useEffect(() => {
    visibleRef.current = visibleCount;
  }, [visibleCount]);
  useEffect(() => {
    topTabRef.current = topTab;
  }, [topTab]);
  useEffect(() => {
    filteredLenRef.current = isTokens ? filteredTokens.length : filteredCollections.length;
  }, [filteredTokens.length, filteredCollections.length, isTokens]);

  // Свайп вниз по шапке шторки — закрыть (только мобила, шторка открыта)
  useEffect(() => {
    if (!filtersOpen) return;
    const head = sheetHeadRef.current;
    const sheet = sheetRef.current;
    if (!head || !sheet) return;
    const drag = sheetDragRef.current;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      drag.startY = e.touches[0].clientY;
      drag.y = 0;
      drag.dragging = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!drag.dragging) return;
      const dy = e.touches[0].clientY - drag.startY;
      if (dy <= 0) {
        drag.y = 0;
        return;
      }
      // тянем шторку за пальцем вместо скролла контента
      e.preventDefault();
      drag.y = dy;
      sheet.style.transition = "none";
      sheet.style.transform = `translateY(${dy}px)`;
    };
    const onEnd = () => {
      if (!drag.dragging) return;
      drag.dragging = false;
      if (drag.y > 120) {
        sheet.style.transition = "";
        sheet.style.transform = "";
        setFiltersOpen(false);
      } else {
        sheet.style.transition = "transform 0.25s ease";
        sheet.style.transform = "translateY(0px)";
      }
      drag.y = 0;
    };
    head.addEventListener("touchstart", onStart, { passive: true });
    head.addEventListener("touchmove", onMove, { passive: false });
    head.addEventListener("touchend", onEnd);
    head.addEventListener("touchcancel", onEnd);
    return () => {
      head.removeEventListener("touchstart", onStart);
      head.removeEventListener("touchmove", onMove);
      head.removeEventListener("touchend", onEnd);
      head.removeEventListener("touchcancel", onEnd);
    };
  }, [filtersOpen]);

  const triggerNearBottom = () => {
    if (loadingMoreRef.current) return;
    if (Date.now() - lastTriggerRef.current < 350) return;
    // в Watchlist нет догрузки — показываем только избранное
    if (topTabRef.current === "watchlist") {
      if (visibleRef.current >= filteredLenRef.current) return;
      lastTriggerRef.current = Date.now();
      setIsLoadingMore(true);
      setTimeout(() => {
        setVisibleCount((prev) => Math.min(prev + 12, filteredLenRef.current));
        setIsLoadingMore(false);
      }, 350);
      return;
    }
    const nextEst = visibleRef.current + 12;
    let ft: string = filterRef.current;
    let needMore = ft === "tokens" ? nextEst >= tokensRef.current.length : nextEst >= collectionsRef.current.length;
    const canShowMore =
      ft === "tokens"
        ? visibleRef.current < tokensRef.current.length || needMore
        : visibleRef.current < collectionsRef.current.length || needMore;
    if (!canShowMore) return;
    lastTriggerRef.current = Date.now();
    if (!needMore) {
      setIsLoadingMore(true);
      setTimeout(() => {
        setVisibleCount((prev) => prev + 12);
        setIsLoadingMore(false);
        setTimeout(() => {
          const el2 = mainRef.current;
          if (!el2) return;
          const near2 =
            el2.scrollHeight > el2.clientHeight + 10
              ? el2.scrollTop + el2.clientHeight >= el2.scrollHeight - 800
              : window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 800;
          if (near2) triggerNearBottom();
        }, 120);
      }, 500);
      return;
    }
    setVisibleCount((prev) => prev + 12);
    if (loadingMoreRef.current) return;
    setIsLoadingMore(true);
    const scheduleRecheck = () => {
      setTimeout(() => {
        const el2 = mainRef.current;
        if (!el2) return;
        const near2 =
          el2.scrollHeight > el2.clientHeight + 10
            ? el2.scrollTop + el2.clientHeight >= el2.scrollHeight - 800
            : window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 800;
        if (near2) triggerNearBottom();
      }, 150);
    };
    if (ft === "tokens") {
      if (tokensRef.current.length >= 96) {
        setTimeout(() => {
          setTokens((prevTokens) => {
            const existingSyms = new Set(prevTokens.map((t) => t.symbol));
            const used = new Set<string>();
            const fresh: Token[] = [];
            const chainPool: Token["chain"][] = ["ethereum","solana","base","polygon","arbitrum","avalanche"];
            for (let idx = 0; idx < 12; idx++) {
              const n = prevTokens.length + idx + 1;
              let sym: string;
              let tries = 0;
              do {
                sym = `TK${Math.floor(1000 + Math.random()*9000)}`;
                tries++;
              } while ((existingSyms.has(sym) || used.has(sym)) && tries < 20);
              used.add(sym);
              const name = `Token ${n}`;
              const randMcap = Math.floor(500_000 + Math.random() * 4_500_000);
              const randChange = Math.random() * 60 - 30;
              const jitter = 0.95 + Math.random() * 0.1;
              const newSlug = `syn-${sym.toLowerCase()}-${n}-${Date.now() % 100000}-${idx}`;
              const chain = chainPool[Math.floor(Math.random()*chainPool.length)]!;
              fresh.push({
                slug: newSlug,
                name,
                symbol: sym,
                imageUrl: `https://picsum.photos/seed/${encodeURIComponent(newSlug)}/64/64`,
                mcapUsd: randMcap,
                priceUsd: (randMcap / 1_000_000) * jitter * 0.005 + Math.random() * 0.02,
                change: randChange,
                change1h: randChange * 0.15,
                change1d: randChange,
                change30d: randChange * 1.5,
                vol1d: randMcap * (0.02 + Math.random() * 0.08),
                fdvUsd: randMcap,
                spark: Array.from({ length: 10 }, () => 5 + Math.random() * 10),
                chain,
                verified: Math.random() > 0.7,
              } as Token);
            }
            return [...prevTokens, ...fresh] as Token[];
          });
          setIsLoadingMore(false);
          scheduleRecheck();
        }, 500);
      } else {
        const nextLimit = tokensRef.current.length + 12;
        fetch(`/api/tokens?limit=${nextLimit}`, { cache: "no-store" })
          .then((r) => r.json())
          .then((d) => {
            if (d.ok && Array.isArray(d.tokens)) {
              setTokens((prevTokens) => {
                const existing = new Set(prevTokens.map((t) => t.slug));
                let fresh = (d.tokens as Token[]).filter((t) => {
                  if (existing.has(t.slug)) return false;
                  existing.add(t.slug);
                  return true;
                });
                if (fresh.length === 0) {
                  const existingSyms2 = new Set(prevTokens.map((x) => x.symbol));
                  const used2 = new Set<string>();
                  const mockFresh: Token[] = [];
                  const chainPool2: Token["chain"][] = ["ethereum","solana","base","polygon","arbitrum","avalanche"];
                  for (let idx = 0; idx < 12; idx++) {
                    let sym2: string;
                    let tries2 = 0;
                    do {
                      sym2 = `TK${Math.floor(1000 + Math.random()*9000)}`;
                      tries2++;
                    } while ((existingSyms2.has(sym2) || used2.has(sym2)) && tries2 < 20);
                    used2.add(sym2);
                    const name2 = `Token ${prevTokens.length + idx + 1}`;
                    const randMcap2 = Math.floor(500_000 + Math.random() * 4_500_000);
                    const randChange2 = Math.random() * 60 - 30;
                    const newSlug2 = `syn-${sym2.toLowerCase()}-${prevTokens.length + idx}-${Date.now() % 100000}-${idx}`;
                    const chain2 = chainPool2[Math.floor(Math.random()*chainPool2.length)]!;
                    mockFresh.push({
                      slug: newSlug2,
                      name: name2,
                      symbol: sym2,
                      imageUrl: `https://picsum.photos/seed/${encodeURIComponent(newSlug2)}/64/64`,
                      mcapUsd: randMcap2,
                      priceUsd: (randMcap2 / 1_000_000) * 0.005 + Math.random() * 0.02,
                      change: randChange2,
                      change1h: randChange2 * 0.15,
                      change1d: randChange2,
                      change30d: randChange2 * 1.5,
                      vol1d: randMcap2 * (0.02 + Math.random() * 0.08),
                      fdvUsd: randMcap2,
                      spark: Array.from({ length: 10 }, () => 5 + Math.random() * 10),
                      chain: chain2,
                      verified: Math.random() > 0.7,
                    } as Token);
                  }
                  fresh = mockFresh;
                }
                return fresh.length ? [...prevTokens, ...fresh] : prevTokens;
              });
            }
          })
          .finally(() => {
            setIsLoadingMore(false);
            scheduleRecheck();
          });
      }
    } else {
      if (collectionsRef.current.length >= 96) {
        setTimeout(() => {
          setCollections((prev) => {
            const used = new Set(prev.slice(-12).map((c) => c.slug.split("-inf-")[0]));
            const fresh: Collection[] = [];
            for (let idx = 0; idx < 12; idx++) {
              let m: Collection;
              let tries = 0;
              do {
                m = mockCollections[Math.floor(Math.random() * mockCollections.length)]!;
                tries++;
              } while (used.has(m.slug) && tries < 12);
              used.add(m.slug);
              fresh.push({
                ...m,
                slug: `${m.slug}-inf-${prev.length + idx}-${Date.now() % 100000}-${idx}-${Math.floor(Math.random() * 1e6)}`,
                name: `${m.name} #${prev.length + idx + 1}`,
                floor: Math.floor(1000 + Math.random() * 6_000_000),
                volume: Math.floor(200_000 + Math.random() * 80_000_000),
                change: Math.round((Math.random() * 800 - 200) * 10) / 10,
              });
              if (fresh.length >= 2 && fresh[fresh.length - 1]!.slug.split("-inf-")[0] === fresh[fresh.length - 2]!.slug.split("-inf-")[0]) {
                used.delete(m.slug);
                fresh.pop();
                idx--;
              }
            }
            return [...prev, ...fresh];
          });
          setIsLoadingMore(false);
          scheduleRecheck();
        }, 500);
      } else {
        const nextLimit = collectionsRef.current.length + 12;
        listCollections({ limit: nextLimit })
          .then((col) => {
            setCollections((prev) => {
              const existing = new Set(prev.map((c) => c.slug));
              let fresh = col.filter((c) => !existing.has(c.slug));
              if (fresh.length === 0) {
                const used = new Set(prev.slice(-6).map((c) => c.slug.split("-inf-")[0]));
                const mockFresh: Collection[] = [];
                for (let idx = 0; idx < 12; idx++) {
                  let m: Collection;
                  let tries = 0;
                  do {
                    m = mockCollections[Math.floor(Math.random() * mockCollections.length)]!;
                    tries++;
                  } while (used.has(m.slug) && tries < 12);
                  used.add(m.slug);
                  mockFresh.push({
                    ...m,
                    slug: `${m.slug}-inf-${prev.length + idx}-${Date.now() % 100000}-${idx}-${Math.floor(Math.random() * 1e6)}`,
                    name: `${m.name} #${prev.length + idx + 1}`,
                    floor: Math.floor(1000 + Math.random() * 6_000_000),
                    volume: Math.floor(200_000 + Math.random() * 80_000_000),
                    change: Math.round((Math.random() * 800 - 200) * 10) / 10,
                  });
                }
                fresh = mockFresh;
              }
              return fresh.length ? [...prev, ...fresh] : prev;
            });
          })
          .finally(() => {
            setIsLoadingMore(false);
            scheduleRecheck();
          });
      }
    }
  };


  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const onMainScroll = () => {
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 800;
      if (!nearBottom) return;
      triggerNearBottom();
    };
    const onWindowScroll = () => {
      // мобилка: main не скроллится (height auto) — слушаем window
      if (el.scrollHeight > el.clientHeight + 10) return;
      const nearBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 800;
      if (!nearBottom) return;
      triggerNearBottom();
    };
    let ticking = false;
    const handlerMain = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        onMainScroll();
      });
    };
    const handlerWindow = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        onWindowScroll();
      });
    };
    el.addEventListener("scroll", handlerMain, { passive: true });
    window.addEventListener("scroll", handlerWindow, { passive: true });
    window.addEventListener("resize", handlerMain);
    handlerMain();
    return () => {
      el.removeEventListener("scroll", handlerMain);
      window.removeEventListener("scroll", handlerWindow);
      window.removeEventListener("resize", handlerMain);
    };
  }, []);

  useEffect(() => {
    const root = mainRef.current;
    const el = sentinelRef.current;
    if (!el || !root) return;
    let ticking = false;
    const obsMain = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          triggerNearBottom();
        });
      },
      { root, rootMargin: "800px 0px", threshold: 0 },
    );
    obsMain.observe(el);
    // фолбэк для мобилки (main не скроллится) — viewport root
    let ticking2 = false;
    const obsWin = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (ticking2) return;
        ticking2 = true;
        requestAnimationFrame(() => {
          ticking2 = false;
          // только когда main не скроллится
          if (root.scrollHeight <= root.clientHeight + 10) triggerNearBottom();
        });
      },
      { root: null, rootMargin: "800px 0px", threshold: 0 },
    );
    obsWin.observe(el);
    return () => {
      obsMain.disconnect();
      obsWin.disconnect();
    };
  }, []);

  return (
    <div className={`${layout.layout} ${filtersCollapsed ? layout.layoutCollapsed : ""}`}>
      <aside ref={sheetRef} className={`${layout.sidebar} ${filtersCollapsed ? layout.sidebarCollapsed : ""} ${filtersOpen ? layout.sidebarOpen : ""}`}>
        <div ref={sheetHeadRef} className={layout.sheetHead}>
          <span>{t("market.filters")}</span>
          <button
            type="button"
            className={layout.sheetClose}
            onClick={() => {
              const sheet = sheetRef.current;
              if (sheet) {
                sheet.style.transition = "";
                sheet.style.transform = "";
              }
              setFiltersOpen(false);
            }}
            aria-label="Close filters"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className={layout.sheetBody}>
        <div className={layout.sectionTitle}>{t("market.filterBy")}</div>
        <div className={layout.filterTabs}>
          <button
            className={`${layout.filterTab} ${filterType === "collections" ? layout.filterTabActive : ""}`}
            onClick={() => setFilterType("collections")}
          >
            <Icon name="grid" size={16} /> {t("searchModal.collections")}
          </button>
          <button
            className={`${layout.filterTab} ${filterType === "tokens" ? layout.filterTabActive : ""}`}
            onClick={() => setFilterType("tokens")}
          >
            <Icon name="tokens" size={16} /> {t("searchModal.tokens")}
          </button>
        </div>

        {!isTokens ? (
          <>
            <button
              type="button"
              className={layout.sectionTitle}
              onClick={() => setCategoryOpen((v) => !v)}
              aria-expanded={categoryOpen}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%" }}
            >
              {t("market.category")}{" "}
              <span style={{ display: "inline-flex", transform: categoryOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                <Icon name="chevDown" size={12} />
              </span>
            </button>
            <div className={`${layout.collapse} ${categoryOpen ? layout.collapseOpen : ""}`}>
              <div className={layout.collapseInner}>
                <div className={layout.chainList}>
                  {COLLECTION_CATS.map((c) => (
                    <button
                      key={c}
                      className={`${layout.chainPill} ${categoryFilter === c ? layout.chainPillActive : ""}`}
                      onClick={() => setCategoryFilter(categoryFilter === c ? "All" : c)}
                    >
                      {c === "All" ? t("market.all") : c}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className={layout.divider} />
          </>
        ) : null}

        {!isTokens ? (
          <>
          <button
            type="button"
            className={layout.sectionTitle}
            onClick={() => setChainsOpen((v) => !v)}
            aria-expanded={chainsOpen}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%" }}
          >
            {t("market.chains")}{" "}
            <span style={{ display: "inline-flex", transform: chainsOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
              <Icon name="chevDown" size={12} />
            </span>
          </button>
          <div className={`${layout.collapse} ${chainsOpen ? layout.collapseOpen : ""}`}>
            <div className={layout.collapseInner}>
              <div className={layout.chainSearchWrap}>
                <span className={layout.chainSearchIcon}>
                  <Icon name="search" size={14} />
                </span>
                <input
                  className={layout.chainSearch}
                  placeholder={t("market.searchChains")}
                  value={chainSearch}
                  onChange={(e) => setChainSearch(e.target.value)}
                />
              </div>
              <div className={layout.chainList}>
                {["All", ...chainsFiltered].map((c) => (
                  <button
                    key={c}
                    className={`${layout.chainPill} ${chainFilter === c ? layout.chainPillActive : ""}`}
                    onClick={() => setChainFilter(c)}
                  >
                    {c !== "All" ? <ChainIcon name={c} url={chainIconUrl(c)} /> : null}
                    {c === "All" ? t("market.all") : c}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={layout.divider} />
          </>
        ) : null}

        {isTokens ? (
          <>
        <button
          type="button"
          className={layout.sectionTitle}
          onClick={() => setChainsOpen((v) => !v)}
          aria-expanded={chainsOpen}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%" }}
        >
          {t("market.chains")}{" "}
          <span style={{ display: "inline-flex", transform: chainsOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
            <Icon name="chevDown" size={12} />
          </span>
        </button>
        <div className={`${layout.collapse} ${chainsOpen ? layout.collapseOpen : ""}`}>
          <div className={layout.collapseInner}>
            <div className={layout.chainSearchWrap}>
              <span className={layout.chainSearchIcon}>
                <Icon name="search" size={14} />
              </span>
              <input
                className={layout.chainSearch}
                placeholder={t("market.searchChains")}
                value={chainSearch}
                onChange={(e) => setChainSearch(e.target.value)}
              />
            </div>
        <div className={layout.chainList}>
          {["All", ...chainsFiltered].map((c) => (
            <button
              key={c}
              className={`${layout.chainPill} ${chainFilter === c ? layout.chainPillActive : ""}`}
              onClick={() => setChainFilter(c)}
            >
              {c !== "All" ? <ChainIcon name={c} url={chainIconUrl(c)} /> : null}
              {c === "All" ? t("market.all") : c}
            </button>
          ))}
        </div>
          </div>
        </div>
          </>
        ) : null}

        {isTokens ? (
          <>
            <button
              type="button"
              className={layout.sectionTitle}
              onClick={() => setFdvOpen((v) => !v)}
              aria-expanded={fdvOpen}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%" }}
            >
              {t("market.fdv")}{" "}
              <span style={{ display: "inline-flex", transform: fdvOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                <Icon name="chevDown" size={12} />
              </span>
            </button>
            <div className={`${layout.collapse} ${fdvOpen ? layout.collapseOpen : ""}`}>
              <div className={layout.collapseInner}>
                <div className={layout.chainList}>
                  {[
                    "< $25K",
                    "$25K - $50K",
                    "$50K - $100K",
                    "$100K - $500K",
                    "$500K - $1M",
                    "$1M - $10M",
                    "$10M - $100M",
                    "$100M - $1B",
                    "$1B+",
                  ].map((label) => (
                    <button
                      key={label}
                      className={`${layout.chainPill} ${fdvFilter === label ? layout.chainPillActive : ""}`}
                      onClick={() => setFdvFilter(fdvFilter === label ? "all" : label)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className={layout.sectionTitle}
              onClick={() => setFloorOpen((v) => !v)}
              aria-expanded={floorOpen}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%", marginTop: 12 }}
            >
              {t("market.floorPrice")}{" "}
              <span style={{ display: "inline-flex", transform: floorOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                <Icon name="chevDown" size={12} />
              </span>
            </button>
            <div className={`${layout.collapse} ${floorOpen ? layout.collapseOpen : ""}`}>
              <div className={layout.collapseInner}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                  <div style={{ position: "relative" }}>
                    <select
                      value={floorCurrency}
                      onChange={(e) => setFloorCurrency(e.target.value)}
                      className={layout.fieldInput}
                    >
                      <option value="ETH">ETH</option>
                      <option value="SOL">SOL</option>
                      <option value="USD">USD</option>
                    </select>
                    <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#6a6a6e" }}><Icon name="chevDown" size={12} /></span>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input placeholder={t("market.min")} value={floorMin} onChange={(e) => setFloorMin(e.target.value)} className={layout.fieldInput} style={{ flex: 1, minWidth: 0, padding: "0 10px" }} />
                    <span style={{ color: "#6a6a6e", fontSize: 13 }}>{t("market.toWord")}</span>
                    <input placeholder={t("market.max")} value={floorMax} onChange={(e) => setFloorMax(e.target.value)} className={layout.fieldInput} style={{ flex: 1, minWidth: 0, padding: "0 10px" }} />
                  </div>
                  <button
                    onClick={() => setFloorApplied({ cur: floorCurrency, min: floorMin, max: floorMax })}
                    disabled={
                      floorMin === (floorApplied?.min ?? "") &&
                      floorMax === (floorApplied?.max ?? "") &&
                      floorCurrency === (floorApplied?.cur ?? "ETH")
                    }
                    className={`${layout.applyBtn} ${
                      floorMin !== (floorApplied?.min ?? "") ||
                      floorMax !== (floorApplied?.max ?? "") ||
                      floorCurrency !== (floorApplied?.cur ?? "ETH")
                        ? layout.applyReady
                        : ""
                    }`}
                  >
                    {t("market.apply")}
                  </button>
                </div>
              </div>
            </div>
            <div className={layout.divider} />
            <button
              type="button"
              className={layout.sectionTitle}
              onClick={() => setTopOfferOpen((v) => !v)}
              aria-expanded={topOfferOpen}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%", marginTop: 16 }}
            >
              {t("market.topOffer")}{" "}
              <span style={{ display: "inline-flex", transform: topOfferOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                <Icon name="chevDown" size={12} />
              </span>
            </button>
            <div className={`${layout.collapse} ${topOfferOpen ? layout.collapseOpen : ""}`}>
              <div className={layout.collapseInner}>
                <div style={{ position: "relative", marginTop: 8 }}>
                  <select className={`${layout.fieldInput} ${layout.fieldDim}`}>
                    <option>{t("market.anyWord")}</option>
                  </select>
                  <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#6a6a6e" }}><Icon name="chevDown" size={12} /></span>
                </div>
              </div>
            </div>
            <div className={layout.divider} />
            <div className={layout.switchRow}>
              <span className={layout.switchLabel}>{t("market.isVerified")}</span>
              <button type="button" className={`${layout.switch} ${isVerified ? layout.switchOn : ""}`} onClick={() => setIsVerified((v) => !v)} aria-pressed={isVerified}><span className={layout.knob} /></button>
            </div>
            <div className={layout.divider} />
            <div className={layout.switchRow} style={{ borderTop: "none", marginTop: 0 }}>
              <span className={layout.switchLabel}>{t("market.brandedCollectionPage")}</span>
              <button type="button" className={`${layout.switch} ${brandedCollection ? layout.switchOn : ""}`} onClick={() => setBrandedCollection((v) => !v)} aria-pressed={brandedCollection}><span className={layout.knob} /></button>
            </div>
<div className={layout.divider} />
            <button
              type="button"
              className={layout.sectionTitle}
              onClick={() => setMetadataOpen((v) => !v)}
              aria-expanded={metadataOpen}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%", marginTop: 8 }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{t("market.metadataStorage")} <Icon name="help" size={12} /></span>
              <span style={{ display: "inline-flex", transform: metadataOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
                <Icon name="chevDown" size={12} />
              </span>
            </button>
            <div className={`${layout.collapse} ${metadataOpen ? layout.collapseOpen : ""}`}>
              <div className={layout.collapseInner}>
                <div style={{ position: "relative", marginTop: 8 }}>
                  <select className={`${layout.fieldInput} ${layout.fieldDim}`}>
                    <option>{t("market.anyWord")}</option>
                  </select>
                  <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "#6a6a6e" }}><Icon name="chevDown" size={12} /></span>
                </div>
              </div>
            </div>
          </>
        )}

        {isTokens ? (
          <>
        <button
          type="button"
          className={layout.sectionTitle}
          onClick={() => setCategoryOpen((v) => !v)}
          aria-expanded={categoryOpen}
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", width: "100%" }}
        >
          {t("market.category")}{" "}
          <span style={{ display: "inline-flex", transform: categoryOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s ease" }}>
            <Icon name="chevDown" size={12} />
          </span>
        </button>
        <div className={`${layout.collapse} ${categoryOpen ? layout.collapseOpen : ""}`}>
          <div className={layout.collapseInner}>
            <div className={layout.chainList}>
              {TOKEN_CATS.map((c) => (
                <button
                  key={c}
                  className={`${layout.chainPill} ${categoryFilter === c ? layout.chainPillActive : ""}`}
                  onClick={() => setCategoryFilter(categoryFilter === c ? "All" : c)}
                >
                  {c === "All" ? t("market.all") : c}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={layout.switchRow}>
          <span className={layout.switchLabel}>{t("market.hasNft")}</span>
          <button
            type="button"
            className={`${layout.switch} ${hasNFT ? layout.switchOn : ""}`}
            onClick={() => setHasNFT((v) => !v)}
            aria-pressed={hasNFT}
          >
            <span className={layout.knob} />
          </button>
        </div>
        <div className={layout.switchRow} style={{ borderTop: "none", marginTop: 0 }}>
          <span className={layout.switchLabel}>{t("market.brandedTokenPage")}</span>
          <button
            type="button"
            className={`${layout.switch} ${branded ? layout.switchOn : ""}`}
            onClick={() => setBranded((v) => !v)}
            aria-pressed={branded}
          >
            <span className={layout.knob} />
          </button>
        </div>
          </>
        ) : null}

        </div>
      </aside>
      <div
        className={`${layout.backdrop} ${filtersOpen ? layout.backdropOpen : ""}`}
        onClick={() => {
          const sheet = sheetRef.current;
          if (sheet) {
            sheet.style.transition = "";
            sheet.style.transform = "";
          }
          setFiltersOpen(false);
        }}
        aria-hidden="true"
      />

      <div className={layout.main} ref={mainRef}>
        <div className={layout.mobileFilterBar}>
          <button
            className={`${layout.filterTab} ${filterType === "collections" ? layout.filterTabActive : ""}`}
            onClick={() => setFilterType("collections")}
          >
            <Icon name="grid" size={16} /> {t("searchModal.collections")}
          </button>
          <button
            className={`${layout.filterTab} ${filterType === "tokens" ? layout.filterTabActive : ""}`}
            onClick={() => setFilterType("tokens")}
          >
            <Icon name="tokens" size={16} /> {t("searchModal.tokens")}
          </button>
          <button
            type="button"
            className={layout.filterBtn}
            onClick={() => {
              const sheet = sheetRef.current;
              if (sheet) {
                sheet.style.transition = "";
                sheet.style.transform = "";
              }
              setFiltersOpen(true);
            }}
            aria-label="Filters"
          >
            <Icon name="filter" size={16} />
          </button>
        </div>
        <div className={table.topBar}>
          <button
            type="button"
            className={table.collapseBtn}
            onClick={() => setFiltersCollapsed((v) => !v)}
            title={filtersCollapsed ? "Expand filters" : "Collapse filters"}
            aria-label={filtersCollapsed ? "Expand filters" : "Collapse filters"}
            aria-pressed={filtersCollapsed}
          >
            <Icon name={filtersCollapsed ? "chevronsRight" : "chevronsLeft"} size={16} />
          </button>
          <button
            className={`${table.topTab} ${topTab === "trending" ? table.topTabActive : ""}`}
            onClick={() => setTopTab("trending")}
          >
            <Icon name="activity" size={14} /> {t("market.trending")}
          </button>
          <button
            className={`${table.topTab} ${topTab === "top" ? table.topTabActive : ""}`}
            onClick={() => setTopTab("top")}
          >
            <Icon name="tokens" size={14} /> {t("market.top")}
          </button>
          <button
            className={`${table.topTab} ${topTab === "watchlist" ? table.topTabActive : ""}`}
            onClick={() => setTopTab("watchlist")}
          >
            <Icon name="heart" size={14} /> {t("market.watchlist")}
          </button>
          <button
            className={`${table.topTab} ${topTab === "new" ? table.topTabActive : ""}`}
            onClick={() => setTopTab("new")}
          >
            <Icon name="grid" size={14} /> {t("market.tabNew")}
          </button>
          <span className={table.viewToggle}>
            <button className={table.iconBtn}>
              <Icon name="grid" size={16} />
            </button>
            <button className={table.iconBtn}>
              <Icon name="layers" size={16} />
            </button>
          </span>
        </div>

        <div className={table.scrollX}>
        <div className={`${table.headRow} ${!isTokens ? table.collectionHead : ""}`}>
          <span />
          <span>{isTokens ? t("market.token") : t("market.collection")}</span>
          {isTokens ? (
            <>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("price")}>
                {t("market.price")} {sortKey === "price" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("change1h")}>
                1{t("market.hourShort")} {t("market.change")} {sortKey === "change1h" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("change1d")}>
                1{t("market.dayShort")} {t("market.change")} {sortKey === "change1d" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("change30d")}>
                30{t("market.dayShort")} {t("market.change")} {sortKey === "change30d" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("vol")}>
                1{t("market.dayShort")} {t("market.vol")} {sortKey === "vol" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={`${table.headCell} ${table.num}`} onClick={() => handleSort("fdv")}>
                FDV {sortKey === "fdv" ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
              </span>
              <span className={table.num}>{t("market.lastDay")}</span>
            </>
          ) : (
            <>
              <span className={table.num}>{t("market.floorPrice")}</span>
              <span className={table.num}>1{t("market.dayShort")} {t("market.change")}</span>
              <span className={table.num}>{t("market.topOffer")}</span>
              <span className={table.num}>1{t("market.dayShort")} {t("market.vol")}</span>
              <span className={table.num}>1{t("market.dayShort")} {t("market.sales")}</span>
              <span className={table.num}>{t("market.owners")}</span>
              <span className={table.num}>{t("market.supply")}</span>
              <span className={table.num}>Last 7D</span>
            </>
          )}
        </div>

        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={`sk-init-${i}`} className={table.skeletonRow}>
                <span className={table.star} style={{ opacity: 0.25, pointerEvents: "none" }}>
                  <Icon name="star" size={16} />
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span className={table.skeletonAvatar} />
                  <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                    <span className={table.skeletonLine} style={{ width: "70%" }} />
                    <span className={table.skeletonLine} style={{ width: "40%", height: 10 }} />
                  </span>
                </span>
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonSpark} />
              </div>
            ))
          : isTokens ? (
          filteredTokens.slice(0, visibleCount).map((tk) => (
            <div key={tk.slug} className={table.tokenRow}>
              <button
                className={`${table.star} ${watchlist.has(tk.slug) ? table.starActive : ""}`}
                onClick={() => toggleWatch(tk.slug, tk.name)}
                aria-label="watchlist"
              >
                <Icon name="star" size={16} />
              </button>
              <span className={table.tokenCell}>
                <Avatar name={tk.name} imageUrl={tk.imageUrl} size={32} />
                <span className={table.tokenMeta}>
                  <span className={table.tokenName}>
                    {tk.name} {tk.verified ? <Verified size={12} /> : null}
                  </span>
                  <span className={table.tokenSymbol}>{tk.symbol}</span>
                </span>
              </span>
              <span className={table.num}>{formatPrice(tk.priceUsd ?? 0)}</span>
              <span className={`${table.num} ${tk.change1h && tk.change1h > 0 ? table.up : tk.change1h && tk.change1h < 0 ? table.down : table.flat}`}>
                {tk.change1h !== undefined ? formatChange(tk.change1h) : "—"}
              </span>
              <span className={`${table.num} ${tk.change >= 0 ? table.up : table.down}`}>{formatChange(tk.change1d ?? tk.change)}</span>
              <span className={`${table.num} ${tk.change30d && tk.change30d > 0 ? table.up : tk.change30d && tk.change30d < 0 ? table.down : table.flat}`}>
                {tk.change30d !== undefined ? formatChange(tk.change30d) : "—"}
              </span>
              <span className={table.num}>{formatMoney(tk.vol1d ?? 0)}</span>
              <span className={table.num}>{formatMoney(tk.fdvUsd ?? tk.mcapUsd)}</span>
              <Sparkline
                data={tk.spark}
                positive={(tk.change1d ?? tk.change) >= 0}
                formatValue={(v) => formatPrice(v)}
                days={1}
              />
            </div>
          ))
        ) : (
          filteredCollections.slice(0, visibleCount).map((c) => (
            <div key={c.slug} className={`${table.tokenRow} ${table.collectionRow}`}>
              <button
                className={`${table.star} ${watchlist.has(c.slug) ? table.starActive : ""}`}
                onClick={() => toggleWatch(c.slug, c.name)}
                aria-label="watchlist"
              >
                <Icon name="star" size={16} />
              </button>
              <span className={table.tokenCell}>
                <Avatar name={c.name} imageUrl={c.imageUrl} size={32} />
                <span className={table.tokenMeta}>
                  <span className={table.tokenName}>
                    {c.name} {c.verified ? <Verified size={12} /> : null}
                  </span>
                  <span className={table.tokenSymbol}>{c.slug}</span>
                </span>
              </span>
              <span className={table.num}>{formatPrice(c.floor)}</span>
              <span className={`${table.num} ${c.change >= 0 ? table.up : table.down}`}>{formatChange(c.change)}</span>
              <span className={table.num}>—</span>
              <span className={table.num}>{formatMoney(c.volume)}</span>
              <span className={table.num}>{typeof c.sales === "number" ? c.sales.toLocaleString("en-US") : "—"}</span>
              <span className={table.num}>{typeof c.sales === "number" ? c.supply.toLocaleString("en-US") : "—"}</span>
              <span className={table.num}>{typeof c.sales === "number" ? "—" : c.supply.toLocaleString("en-US")}</span>
              {(() => {
                const spark = collectionSpark(c);
                const last = spark[spark.length - 1] || 1;
                return (
                  <Sparkline
                    data={spark}
                    positive={c.change >= 0}
                    formatValue={(v) => formatPrice(c.floor * (v / last))}
                    days={7}
                  />
                );
              })()}
            </div>
          ))
        )}
        {isLoadingMore
          ? Array.from({ length: Math.min(6, Math.max(0, (isTokens ? filteredTokens.length : filteredCollections.length) - visibleCount) || 6) }).map((_, i) => (
              <div key={`sk-${i}`} className={table.skeletonRow}>
                <span className={table.star} style={{ opacity: 0.25, pointerEvents: "none" }}>
                  <Icon name="star" size={16} />
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <span className={table.skeletonAvatar} />
                  <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
                    <span className={table.skeletonLine} style={{ width: "70%" }} />
                    <span className={table.skeletonLine} style={{ width: "40%", height: 10 }} />
                  </span>
                </span>
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonLine} />
                <span className={table.skeletonSpark} />
              </div>
            ))
          : null}
        <div ref={sentinelRef} style={{ height: 1, flexShrink: 0 }} />
        </div>
      </div>
      {watchToast ? (
        <div className={table.watchToast}>
          <span>{watchToast}</span>
          <span className={table.watchToastCheck}>
            <Icon name="check" size={16} />
          </span>
        </div>
      ) : null}
    </div>
  );
}

/** Детерминированный спарклайн коллекции — форма растёт/падает по change */
function collectionSpark(c: Collection): number[] {
  let h = 0;
  for (let i = 0; i < c.slug.length; i++) h = (h * 31 + c.slug.charCodeAt(i)) >>> 0;
  const trend = c.change / 100;
  const pts: number[] = [];
  let v = 50;
  for (let i = 0; i < 14; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const noise = ((h % 1000) / 1000 - 0.5) * 18;
    v += trend * 6 + noise;
    pts.push(v);
  }
  return pts;
}

const W = 84;
const H = 32;

function sparkXY(data: number[], i: number) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const x = (i / (data.length - 1)) * W;
  const y = H - ((data[i]! - min) / span) * H;
  return { x, y };
}

function fmtPointDate(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Интерактивный спарклайн: hover (ПК) / тач (мобила) → точка + тултип
 * со значением и датой. `days` — длина окна (1 = 24ч, 7 = 7 дней).
 */
function Sparkline({
  data,
  positive,
  formatValue,
  days = 1,
}: {
  data: number[];
  positive: boolean;
  formatValue?: (v: number) => string;
  days?: number;
}) {
  const [idx, setIdx] = useState<number | null>(null);
  if (!data || data.length < 2) return null;

  const n = data.length;
  const points = data
    .map((_, i) => {
      const { x, y } = sparkXY(data, i);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const pick = (clientX: number, rect: DOMRect) => {
    const rel = ((clientX - rect.left) / rect.width) * (n - 1);
    return Math.max(0, Math.min(n - 1, Math.round(rel)));
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setIdx(pick(e.clientX, rect));
  };
  const onLeave = () => setIdx(null);
  const onTouch = (e: React.TouchEvent<SVGSVGElement>) => {
    const t = e.touches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setIdx(pick(t.clientX, rect));
  };

  const active = idx != null && idx >= 0 && idx < n ? idx : null;
  const now = Date.now();
  const tAt = (i: number) => now - days * 86400000 * (1 - i / (n - 1));
  const dot = active != null ? sparkXY(data, active) : null;

  return (
    <span className={table.sparkWrap}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        fill="none"
        className={table.sparkSvg}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onPointerDown={onMove}
        onTouchStart={onTouch}
        onTouchMove={onTouch}
        role="img"
        aria-label="price chart"
      >
        {/* прозрачный хит-тест: иначе hover ловится только по самой линии */}
        <rect x={0} y={0} width={W} height={H} fill="transparent" pointerEvents="all" />
        <polyline
          points={points}
          stroke={positive ? "#22c55e" : "#ef4444"}
          strokeWidth="1.5"
          fill="none"
          pointerEvents="none"
        />
        {dot ? (
          <>
            <line
              x1={dot.x}
              y1={0}
              x2={dot.x}
              y2={H}
              stroke="#acadae"
              strokeWidth="1"
              strokeDasharray="2 2"
              opacity="0.5"
              pointerEvents="none"
            />
            <circle
              cx={dot.x}
              cy={dot.y}
              r="2.5"
              fill={positive ? "#22c55e" : "#ef4444"}
              stroke="#141415"
              strokeWidth="1"
              pointerEvents="none"
            />
          </>
        ) : null}
      </svg>
      {active != null && dot ? (
        <span
          className={table.sparkTip}
          style={{
            left: `${(dot.x / W) * 100}%`,
            top: `${(dot.y / H) * 100}%`,
            /* всегда влево от точки — иначе вылезает за .main (overflow-x: hidden) */
            transform: "translate(calc(-100% - 6px), -50%)",
          }}
        >
          <strong>{formatValue ? formatValue(data[active]!) : data[active]!.toFixed(4)}</strong>
          <em>{fmtPointDate(tAt(active))}</em>
        </span>
      ) : null}
    </span>
  );
}
