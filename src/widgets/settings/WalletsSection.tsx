/**
 * Раздел Linked Wallets (как в оригинале, скрин).
 *
 * - Шапка: аватар + короткий адрес + "N WALLETS" + "$0.00" (демо).
 * - Список: EVM / Solana с адресами, $0.00, бейдж PUBLIC/PRIVATE,
 *   копирование, меню ••• (private / unlink).
 * - Хранение — localStorage `os-wallets:{userId}` (максимум 15, как в оригинале).
 *   Привязка настоящих провайдеров — позже, пока ручной ввод адреса.
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/shared/ui/Icon";
import { PixelAvatar } from "@/shared/ui/PixelAvatar";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./SettingsPage.module.css";
import wStyle from "./WalletsSection.module.css";

type ChainKind = "evm" | "solana";
interface Wallet {
  id: string;
  chain: ChainKind;
  address: string;
  pub: boolean;
}

function shortAddr(addr: string): string {
  const a = addr.trim();
  if (a.startsWith("0x") && a.length >= 12) return `${a.slice(0, 6)}...${a.slice(-4)}`;
  if (a.length >= 10) return `${a.slice(0, 6)}...${a.slice(-4)}`;
  return a;
}

function isAddr(addr: string, chain: ChainKind): boolean {
  const a = addr.trim();
  if (chain === "evm") return /^0x[a-fA-F0-9]{40}$/.test(a);
  return a.length >= 32 && a.length <= 44 && /^[A-Za-z0-9]+$/.test(a);
}

function keyOf(userId: string): string {
  return `os-wallets:${userId}`;
}

function loadWallets(userId: string): Wallet[] {
  try {
    const raw = localStorage.getItem(keyOf(userId));
    const data = raw ? (JSON.parse(raw) as Wallet[]) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveWallets(userId: string, list: Wallet[]): void {
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(list));
  } catch {}
}

function seedAddress(userId: string, chain: ChainKind, n: number): string {
  const h = [...userId].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7 + n * 999);
  const hex = h.toString(16).padStart(8, "0");
  if (chain === "evm") return `0x${hex}${"a3f3".padEnd(32, hex.slice(0, 2))}ebfd`.slice(0, 42);
  return `4gC1Rh${hex}y6ij`.slice(0, 12);
}

export function WalletsSection({ userId }: { userId: string }) {
  const { t } = useLanguage();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [chain, setChain] = useState<ChainKind>("evm");
  const [addr, setAddr] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);

  // Загрузка
  useEffect(() => {
    const list = loadWallets(userId);
    if (list.length === 0) {
      const demo: Wallet[] = [
        { id: "1", chain: "evm", address: seedAddress(userId, "evm", 1), pub: true },
        { id: "2", chain: "solana", address: seedAddress(userId, "solana", 2), pub: true },
      ];
      setWallets(demo);
      saveWallets(userId, demo);
    } else setWallets(list);
  }, [userId]);

  const persist = useCallback(
    (next: Wallet[]) => {
      setWallets(next);
      saveWallets(userId, next);
    },
    [userId],
  );

  const onAdd = useCallback(() => {
    const a = addr.trim();
    if (!a || !isAddr(a, chain)) {
      setErr(t("settings.walletsInvalid"));
      return;
    }
    if (wallets.some((w) => w.address.toLowerCase() === a.toLowerCase())) {
      setErr(t("settings.walletsExists"));
      return;
    }
    if (wallets.length >= 15) {
      setErr(t("settings.walletsLimit"));
      return;
    }
    const next: Wallet[] = [...wallets, { id: Date.now().toString(36), chain, address: a, pub: true }];
    persist(next);
    setAddr("");
    setErr(null);
  }, [addr, chain, persist, t, wallets]);

  const primary = wallets[0];
  const countLabel = useMemo(() => t("settings.walletsCount", { n: String(wallets.length) }), [t, wallets.length]);

  return (
    <div>
      <h1>{t("settings.walletsTitle")}</h1>
      <p className={styles.lead}>{t("settings.walletsDesc")}</p>

      {/* Саммари-карточка */}
      <div className={wStyle.summary}>
        <PixelAvatar seed={primary?.address ?? userId} size={52} />
        <span className={wStyle.sumMeta}>
          <span className={wStyle.sumAddr}>{primary ? shortAddr(primary.address) : t("settings.walletsEmpty")}</span>
          <span className={wStyle.sumBadges}>
            <span className={wStyle.badge}>{countLabel}</span>
            <span className={wStyle.badge}>$0.00</span>
          </span>
        </span>
      </div>

      {/* Хедер списка + кнопки */}
      <div className={wStyle.listHead}>
        <span className={wStyle.listTitle}>{t("settings.walletsYour")}</span>
        <span className={wStyle.headBtns}>
          <button type="button" className={wStyle.btnGhost} onClick={onAdd}>
            {t("settings.walletsImport")}
          </button>
          <button type="button" className={wStyle.btnPrimary} onClick={onAdd}>
            {t("settings.walletsLink")}
          </button>
        </span>
      </div>

      {/* Форма добавления (как у оригинала — инпут адреса + выбор сети) */}
      <div className={wStyle.addRow}>
        <select value={chain} onChange={(e) => setChain(e.target.value as ChainKind)} className={wStyle.select}>
          <option value="evm">EVM Wallet</option>
          <option value="solana">Solana Wallet</option>
        </select>
        <span style={{ flex: 1, minWidth: 0 }}>
          <Input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder={chain === "evm" ? "0x..." : "So111..."} />
        </span>
        <Button onClick={onAdd} disabled={!addr.trim()}>
          {t("settings.walletsLink")}
        </Button>
      </div>
      {err ? <p className={styles.fieldError} role="alert">{err}</p> : null}
      {wallets.length >= 15 ? <p className={styles.fieldError}>{t("settings.walletsLimit")}</p> : null}

      {/* Список */}
      <div className={wStyle.list}>
        {wallets.map((w) => (
          <div key={w.id} className={wStyle.row}>
            <PixelAvatar seed={w.address} size={40} />
            <span className={wStyle.rowMeta}>
              <span className={wStyle.rowName}>
                {w.chain === "evm" ? "EVM Wallet" : "Solana Wallet"}
                <span className={wStyle.addr}>({shortAddr(w.address)})</span>
                <button
                  type="button"
                  className={wStyle.iconBtn}
                  aria-label={t("settings.walletsCopy")}
                  onClick={async () => {
                    try { await navigator.clipboard.writeText(w.address); setCopied(w.id); setTimeout(() => setCopied(null), 1500); } catch {}
                  }}
                >
                  <Icon name={copied === w.id ? "check" : "file"} size={14} />
                </button>
                <button type="button" className={wStyle.editBtn} aria-hidden="true">
                  <Icon name="pencil" size={12} />
                </button>
              </span>
              <span className={wStyle.balance}>$0.00</span>
            </span>
            <span className={wStyle.rowActions}>
              <span className={wStyle.pubBadge}>
                <Icon name="eye" size={12} /> {w.pub ? t("settings.walletsPublic") : t("settings.walletsPrivate")}
              </span>
              <button type="button" className={wStyle.dots} onClick={() => setMenu(menu === w.id ? null : w.id)} aria-label="more">
                •••
              </button>
              {menu === w.id ? (
                <span className={wStyle.menu}>
                  <button type="button" onClick={() => { persist(wallets.map((x) => (x.id === w.id ? { ...x, pub: !x.pub } : x))); setMenu(null); }}>
                    {w.pub ? t("settings.walletsPrivate") : t("settings.walletsPublic")}
                  </button>
                  <button type="button" className={wStyle.menuDanger} onClick={() => { persist(wallets.filter((x) => x.id !== w.id)); setMenu(null); }}>
                    Unlink
                  </button>
                </span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
