/**
 * Нижняя статус-строка (только ПК, как в оригинале opensea.vu).
 *
 * Слева: Live (пульс) · Aggregating · Networks · Terms of Service ·
 * Privacy Policy · соцсети. Справа: курс ETH · Support · тема
 * (sun/moon) · Collector · Pro · Crypto · валюта · звук.
 *
 * - `position: fixed; bottom: 0` — видна всегда; на мобильных компактная
 *   версия (только цена, тема и валюта — см. CSS).
 * - Курс ETH — CoinGecko напрямую (без ключа), обновление раз в 5 мин.
 *   Нет сети — показываем прочерк, сайт не ломается.
 * - Валюта и тема — из существующих провайдеров (куки, без вспышек).
 */
"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CURRENCIES } from "@/shared/config/currencies";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useTheme } from "@/shared/theme/ThemeProvider";
import styles from "./StatusBar.module.css";

const SOUND_KEY = "opensea-sound";

function useEthUsd(): number | null {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(
          "https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd",
          { signal: AbortSignal.timeout(8000) },
        );
        if (!res.ok) return;
        const data = (await res.json()) as { ethereum?: { usd?: unknown } };
        const v = data.ethereum?.usd;
        if (alive && typeof v === "number" && Number.isFinite(v) && v > 0) setPrice(v);
      } catch {
        /* без сети — молча прочерк */
      }
    };
    void load();
    const id = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);
  return price;
}

function BrandIcon({
  label,
  href,
  path,
  viewBox = "0 0 24 24",
}: {
  label: string;
  href: string;
  path: string;
  viewBox?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={styles.social}
    >
      <svg width="16" height="16" viewBox={viewBox} fill="currentColor" aria-hidden="true">
        <path d={path} />
      </svg>
      {/* Кастомный тултип вместо нативного title (у того задержка и системный вид) */}
      <span className={styles.tip} aria-hidden="true">
        {label}
      </span>
    </a>
  );
}

export function StatusBar() {
  const ethUsd = useEthUsd();
  const { currency, setCurrency, fmtUsd } = useCurrency();
  const { theme, setTheme, mode, setSystemTheme } = useTheme();
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SOUND_KEY) === "off") setSoundOn(false);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_KEY, next ? "on" : "off");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const cycleCurrency = useCallback(() => {
    const i = CURRENCIES.indexOf(currency);
    setCurrency(CURRENCIES[(i + 1) % CURRENCIES.length]);
  }, [currency, setCurrency]);

  const light = theme === "light";
  const system = mode === "system";

  return (
    <footer className={styles.bar} aria-label="Статус-строка">
      <div className={styles.left}>
        <span className={styles.live}>
          <span className={styles.dot} aria-hidden="true" />
          Live
        </span>
        <span className={styles.sep} aria-hidden="true" />
        <span className={styles.item}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
          Aggregating
        </span>
        <span className={styles.sep} aria-hidden="true" />
        <Link href="/collections" className={styles.item} title="Networks">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="2" />
            <path d="M8.46 8.46a5 5 0 0 0 0 7.07" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M5.64 5.64a9 9 0 0 0 0 12.73" />
            <path d="M18.36 5.64a9 9 0 0 1 0 12.73" />
          </svg>
          Networks
        </Link>
        <span className={styles.sep} aria-hidden="true" />
        <Link href="/help" className={styles.item}>
          Terms of Service
        </Link>
        <span className={styles.sep} aria-hidden="true" />
        <Link href="/help" className={styles.item}>
          Privacy Policy
        </Link>
        <span className={styles.sep} aria-hidden="true" />
        <span className={styles.socials}>
          <BrandIcon
            label="Discord"
            href="https://discord.com/invite/opensea"
            path="M18.59 5.88997C17.36 5.31997 16.05 4.89997 14.67 4.65997C14.5 4.95997 14.3 5.36997 14.17 5.69997C12.71 5.47997 11.26 5.47997 9.83001 5.69997C9.69001 5.36997 9.49001 4.95997 9.32001 4.65997C7.94001 4.89997 6.63001 5.31997 5.40001 5.88997C2.92001 9.62997 2.25001 13.28 2.58001 16.87C4.23001 18.1 5.82001 18.84 7.39001 19.33C7.78001 18.8 8.12001 18.23 8.42001 17.64C7.85001 17.43 7.31001 17.16 6.80001 16.85C6.94001 16.75 7.07001 16.64 7.20001 16.54C10.33 18 13.72 18 16.81 16.54C16.94 16.65 17.07 16.75 17.21 16.85C16.7 17.16 16.15 17.42 15.59 17.64C15.89 18.23 16.23 18.8 16.62 19.33C18.19 18.84 19.79 18.1 21.43 16.87C21.82 12.7 20.76 9.08997 18.61 5.88997H18.59ZM8.84001 14.67C7.90001 14.67 7.13001 13.8 7.13001 12.73C7.13001 11.66 7.88001 10.79 8.84001 10.79C9.80001 10.79 10.56 11.66 10.55 12.73C10.55 13.79 9.80001 14.67 8.84001 14.67ZM15.15 14.67C14.21 14.67 13.44 13.8 13.44 12.73C13.44 11.66 14.19 10.79 15.15 10.79C16.11 10.79 16.87 11.66 16.86 12.73C16.86 13.79 16.11 14.67 15.15 14.67Z"
          />
          <BrandIcon
            label="Reddit"
            href="https://reddit.com/r/opensea"
            viewBox="0 0 32 32"
            path="M12.606 20.986c-0.225 0.001-0.407 0.183-0.407 0.408 0 0.112 0.045 0.214 0.118 0.288l-0-0c0.952 0.716 2.155 1.146 3.457 1.146 0.085 0 0.17-0.002 0.255-0.006l-0.012 0c0.081 0.004 0.175 0.006 0.27 0.006 1.294 0 2.488-0.431 3.445-1.158l-0.014 0.010c0.077-0.081 0.124-0.19 0.124-0.311 0-0.101-0.033-0.194-0.089-0.269l0.001 0.001c-0.074-0.074-0.177-0.119-0.29-0.119s-0.215 0.045-0.29 0.119l0-0c-0.799 0.575-1.798 0.919-2.877 0.919-0.092 0-0.184-0.003-0.275-0.007l0.013 0.001c-0.082 0.005-0.178 0.008-0.274 0.008-1.075 0-2.070-0.345-2.88-0.93l0.014 0.010c-0.074-0.073-0.175-0.119-0.287-0.119-0.001 0-0.002 0-0.003 0h0zM19.436 16c-0.861 0.001-1.56 0.699-1.56 1.561s0.699 1.561 1.561 1.561 1.561-0.699 1.561-1.561v0c-0.002-0.862-0.7-1.56-1.562-1.561h-0zM12.563 16c0.861 0 1.56 0.699 1.56 1.56s-0.699 1.56-1.56 1.56-1.56-0.699-1.56-1.56c0-0.861 0.698-1.56 1.56-1.56h0zM22.261 6.933c0.852 0.006 1.54 0.698 1.54 1.551 0 0.857-0.694 1.551-1.551 1.551-0.828 0-1.505-0.65-1.549-1.467l-0-0.004-3.245-0.684-1 4.682c2.185 0.049 4.201 0.737 5.878 1.884l-0.037-0.024c0.38-0.379 0.905-0.614 1.485-0.614 0.008 0 0.017 0 0.025 0h-0.001c1.21 0.001 2.191 0.982 2.192 2.192v0c-0.007 0.88-0.513 1.64-1.249 2.011l-0.013 0.006c0.033 0.191 0.052 0.412 0.052 0.637 0 0.005 0 0.009-0 0.014v-0.001c0 3.367-3.911 6.086-8.752 6.086s-8.752-2.719-8.752-6.086c0-0.001 0-0.003 0-0.005 0-0.234 0.020-0.463 0.057-0.687l-0.003 0.024c-0.771-0.35-1.298-1.114-1.298-2.001 0-1.21 0.981-2.191 2.191-2.191 0 0 0.001 0 0.001 0h-0c0.586 0.006 1.116 0.238 1.509 0.613l-0.001-0.001c1.66-1.148 3.711-1.841 5.924-1.858l0.004-0 1.106-5.226c0.028-0.103 0.090-0.189 0.173-0.245l0.002-0.001c0.063-0.037 0.139-0.059 0.22-0.059 0.027 0 0.054 0.003 0.080 0.007l-0.003-0 3.631 0.771c0.247-0.522 0.77-0.876 1.375-0.876 0.003 0 0.007 0 0.010 0h-0.001zM16 1.004c0 0 0 0-0 0-8.282 0-14.996 6.714-14.996 14.996s6.714 14.996 14.996 14.996c8.282 0 14.996-6.714 14.996-14.996 0-4.141-1.678-7.89-4.392-10.604v0c-2.714-2.714-6.463-4.392-10.604-4.392v0z"
          />
          <BrandIcon
            label="Telegram"
            href="https://t.me/officialopensea"
            path="m20.665 3.717-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z"
          />
          <BrandIcon
            label="X"
            href="https://x.com/opensea"
            path="M18.9 2H22l-6.77 7.74L23.2 22h-6.23l-4.88-6.38L6.5 22H3.34l7.24-8.28L1.2 2h6.39l4.41 5.83L18.9 2zm-1.1 18.1h1.72L7.7 3.8H5.85L17.8 20.1z"
          />
          <a
            href="https://www.instagram.com/opensea"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Instagram"
            className={styles.social}
          >
            <span className={styles.tip} aria-hidden="true">
              Instagram
            </span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 18C15.3137 18 18 15.3137 18 12C18 8.68629 15.3137 6 12 6C8.68629 6 6 8.68629 6 12C6 15.3137 8.68629 18 12 18ZM12 16C14.2091 16 16 14.2091 16 12C16 9.79086 14.2091 8 12 8C9.79086 8 8 9.79086 8 12C8 14.2091 9.79086 16 12 16Z"
              />
              <path d="M18 5C17.4477 5 17 5.44772 17 6C17 6.55228 17.4477 7 18 7C18.5523 7 19 6.55228 19 6C19 5.44772 18.5523 5 18 5Z" />
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M1.65396 4.27606C1 5.55953 1 7.23969 1 10.6V13.4C1 16.7603 1 18.4405 1.65396 19.7239C2.2292 20.8529 3.14708 21.7708 4.27606 22.346C5.55953 23 7.23969 23 10.6 23H13.4C16.7603 23 18.4405 23 19.7239 22.346C20.8529 21.7708 21.7708 20.8529 22.346 19.7239C23 18.4405 23 16.7603 23 13.4V10.6C23 7.23969 23 5.55953 22.346 4.27606C21.7708 3.14708 20.8529 2.2292 19.7239 1.65396C18.4405 1 16.7603 1 13.4 1H10.6C7.23969 1 5.55953 1 4.27606 1.65396C3.14708 2.2292 2.2292 3.14708 1.65396 4.27606ZM13.4 3H10.6C8.88684 3 7.72225 3.00156 6.82208 3.0751C5.94524 3.14674 5.49684 3.27659 5.18404 3.43597C4.43139 3.81947 3.81947 4.43139 3.43597 5.18404C3.27659 5.49684 3.14674 5.94524 3.0751 6.82208C3.00156 7.72225 3 8.88684 3 10.6V13.4C3 15.1132 3.00156 16.2777 3.0751 17.1779C3.14674 18.0548 3.27659 18.5032 3.43597 18.816C3.81947 19.5686 4.43139 20.1805 5.18404 20.564C5.49684 20.7234 5.94524 20.8533 6.82208 20.9249C7.72225 20.9984 8.88684 21 10.6 21H13.4C15.1132 21 16.2777 20.9984 17.1779 20.9249C18.0548 20.8533 18.5032 20.7234 18.816 20.564C19.5686 20.1805 20.1805 19.5686 20.564 18.816C20.7234 18.5032 20.8533 18.0548 20.9249 17.1779C20.9984 16.2777 21 15.1132 21 13.4V10.6C21 8.88684 20.9984 7.72225 20.9249 6.82208C20.8533 5.94524 20.7234 5.49684 20.564 5.18404C20.1805 4.43139 19.5686 3.81947 18.816 3.43597C18.5032 3.27659 18.0548 3.14674 17.1779 3.0751C16.2777 3.00156 15.1132 3 13.4 3Z"
              />
            </svg>
          </a>
        </span>
      </div>

      <div className={styles.right}>
        <span className={styles.eth} title="Ethereum price (CoinGecko)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 1 3.5 12.2 12 16.4l8.5-4.2L12 1zm0 17.1-8.5-4.2L12 23l8.5-9.1-8.5 4.2z" />
          </svg>
          {ethUsd === null ? "$—" : fmtUsd(ethUsd)}
        </span>
        <span className={styles.sep} aria-hidden="true" />
        <Link href="/support" className={styles.item} title="Support">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
          Support
        </Link>
        <span className={styles.sep} aria-hidden="true" />
        <span className={styles.themeGroup} role="group" aria-label="Тема">
          <button
            type="button"
            className={`${styles.themeBtn} ${!system && light ? styles.themeActive : ""}`}
            onClick={() => setTheme("light")}
            aria-label="Светлая тема"
            title="Светлая тема"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4" />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.themeBtn} ${!system && !light ? styles.themeActive : ""}`}
            onClick={() => setTheme("dark")}
            aria-label="Тёмная тема"
            title="Тёмная тема"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z" />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.themeBtn} ${system ? styles.themeActive : ""}`}
            onClick={setSystemTheme}
            aria-label="Системная тема"
            title="Системная тема"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 3a9 9 0 0 1 0 18V3z" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </span>
        <span className={styles.sep} aria-hidden="true" />
        <span className={styles.currencyGroup}>
          <button type="button" className={styles.seg} title="Цены в крипте">
            Crypto
          </button>
          <button
            type="button"
            className={`${styles.seg} ${styles.segActive}`}
            onClick={cycleCurrency}
            title="Валюта цен — клик меняет"
          >
            {currency}
          </button>
        </span>
        <button
          type="button"
          className={styles.soundBtn}
          onClick={toggleSound}
          aria-label={soundOn ? "Выключить звук" : "Включить звук"}
          title={soundOn ? "Выключить звук" : "Включить звук"}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {soundOn ? (
              <>
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M18.6 5.4a9 9 0 0 1 0 13.2" />
              </>
            ) : (
              <>
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </>
            )}
          </svg>
        </button>
      </div>
    </footer>
  );
}
