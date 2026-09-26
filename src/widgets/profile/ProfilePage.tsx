/**
 * Страница профиля (`/profile`) — по скриншоту оригинала:
 *
 * Шапка (eyebrow + "Welcome, {login}" + sub, справа Withdraw/Deposit) →
 * карточка баланса (USD | код клиента) → промокод (инпут + Apply) →
 * 4 статы (Collected/Listed/Trades/Watching) → две панели
 * (Money movement + Ledger) → NFT-каталог (пока пустой).
 *
 * ДАННЫЕ: один GET /api/profile/me (см. server/profile.ts). После
 * промо/пополнения/вывода — `reload()` без перезагрузки страницы.
 * Гость (без сессии) видит приглашение войти, а не 404.
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useSession } from "@/features/auth/useSession";
import { profileErrorText } from "@/features/profile/profile-errors";
import { MoneyModal } from "@/features/profile/MoneyModal";
import type { ProfileOperation, ProfileView } from "@/server/profile";
import styles from "./ProfilePage.module.css";

/** Подпись вида операции из словарей */
function OperationLabel({ kind, code }: { kind: ProfileOperation["kind"]; code: string | null }) {
  const { t } = useLanguage();
  const base =
    kind === "promo"
      ? t("profile.opPromo")
      : kind === "deposit"
        ? t("profile.opDeposit")
        : kind === "withdraw"
          ? t("profile.opWithdraw")
          : t("profile.opTrade");
  return (
    <>
      {base}
      {code ? <span className={styles.opCode}> · {code}</span> : null}
    </>
  );
}

/** Строка ленты денег: подпись + дата слева, сумма справа (+зелёная/−красная) */
function LedgerRow({ op }: { op: ProfileOperation }) {
  const { fmtUsdCents } = useCurrency();
  const positive = op.amountCents >= 0;
  return (
    <li className={styles.txRow}>
      <div className={styles.txMeta}>
        <strong>
          <OperationLabel kind={op.kind} code={op.code} />
        </strong>
        <span>{new Date(op.createdAt).toLocaleString()}</span>
      </div>
      <span className={positive ? styles.txPlus : styles.txMinus}>{fmtUsdCents(op.amountCents)}</span>
    </li>
  );
}

export function ProfilePage() {
  const { t } = useLanguage();
  const { fmtUsdCents } = useCurrency();
  const { user, loading: sessionLoading } = useSession();

  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [loading, setLoading] = useState(true);
  const [promo, setPromo] = useState("");
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [moneyMode, setMoneyMode] = useState<"deposit" | "withdraw" | null>(null);

  /** Перечитать профиль с сервера (после промо/пополнения/вывода) */
  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/profile/me", { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; profile?: ProfileView };
      setProfile(data.ok && data.profile ? data.profile : null);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && user) void reload();
    if (!sessionLoading && !user) setLoading(false);
  }, [sessionLoading, user, reload]);

  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (promo.trim() === "" || promoBusy) return;
    setPromoError(null);
    setPromoBusy(true);
    try {
      const res = await fetch("/api/profile/promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: promo }),
      });
      const data = (await res.json()) as { ok: boolean; code?: string };
      if (data.ok) {
        setPromo("");
        await reload(); // баланс и лента обновились на сервере
      } else {
        setPromoError(profileErrorText(t, data.code ?? "INTERNAL"));
      }
    } catch {
      setPromoError(profileErrorText(t, "INTERNAL"));
    } finally {
      setPromoBusy(false);
    }
  };

  // --- Состояния: загрузка сессии/профиля ---
  if (sessionLoading || (user && loading)) {
    return (
      <div className="container" style={{ paddingTop: 40, paddingBottom: 48 }}>
        <div className={styles.skeleton} style={{ height: 92 }} />
        <div className={styles.skeleton} style={{ height: 150, marginTop: 16 }} />
        <div className={styles.skeleton} style={{ height: 220, marginTop: 16 }} />
      </div>
    );
  }

  // --- Гость: приглашение войти ---
  if (!user || !profile) {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
        <div className={styles.guest}>
          <h1 className={styles.guestTitle}>{t("profile.guestTitle")}</h1>
          <p className={styles.guestText}>{t("profile.guestText")}</p>
          <div className={styles.guestRow}>
            <Link href="/login" className={styles.guestLogin}>
              {t("drawer.login")}
            </Link>
            <Link href="/register" className={styles.guestRegister}>
              {t("drawer.register")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const stats: Array<{ icon: IconName; label: string; value: number }> = [
    { icon: "image", label: t("profile.collected"), value: profile.stats.collected },
    { icon: "store", label: t("profile.listed"), value: profile.stats.listed },
    { icon: "history", label: t("profile.trades"), value: profile.stats.trades },
    { icon: "watch", label: t("profile.watching"), value: profile.stats.watching },
  ];

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
      {/* Шапка профиля */}
      <div className={styles.head}>
        <div>
          <p className={styles.eyebrow}>{t("profile.eyebrow")}</p>
          <h1 className={styles.title}>
            {t("profile.welcome")} {profile.user.login}
          </h1>
          <p className={styles.sub}>{t("profile.sub")}</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.withdrawBtn} onClick={() => setMoneyMode("withdraw")}>
            <Icon name="upload" size={16} />
            {t("profile.withdraw")}
          </button>
          <button type="button" className={styles.depositBtn} onClick={() => setMoneyMode("deposit")}>
            <Icon name="download" size={16} />
            {t("profile.deposit")}
          </button>
        </div>
      </div>

      {/* Баланс | код клиента */}
      <section className={styles.balanceCard} aria-label={t("profile.usd")}>
        <div className={styles.balanceHalf}>
          <p className={styles.miniLabel}>{t("profile.usd")}</p>
          <p className={styles.monoBig}>{fmtUsdCents(profile.balanceCents)}</p>
          <p className={styles.miniHint}>{t("profile.singleBalance")}</p>
        </div>
        <div className={styles.balanceHalf}>
          <p className={styles.miniLabel}>{t("profile.clientCode")}</p>
          <p className={styles.monoBig}>{profile.clientCode}</p>
          <p className={styles.miniHint}>{t("profile.clientCodeHint")}</p>
        </div>
      </section>

      {/* Промокод */}
      <section className={`${styles.card} ${styles.block}`}>
        <p className={styles.miniLabel}>{t("profile.promoEyebrow")}</p>
        <h2 className={styles.cardTitle}>{t("profile.promoTitle")}</h2>
        <hr className={styles.cardDivider} />
        <form className={styles.promoRow} onSubmit={applyPromo}>
          <div style={{ flex: 1 }}>
            <Input
              value={promo}
              onChange={(e) => {
                setPromo(e.target.value);
                setPromoError(null);
              }}
              placeholder={t("profile.promoPh")}
              maxLength={32}
            />
          </div>
          <Button type="submit" disabled={promoBusy}>
            <Icon name="ticket" size={16} />
            {t("profile.apply")}
          </Button>
        </form>
        {promoError ? (
          <p className={styles.promoError} role="alert">
            {promoError}
          </p>
        ) : null}
      </section>

      {/* Статы */}
      <section className={`${styles.statsGrid} ${styles.block}`}>
        {stats.map((s) => (
          <div key={s.label} className={styles.statCard}>
            <span className={styles.statIcon}>
              <Icon name={s.icon} size={18} />
            </span>
            <p className={styles.statLabel}>{s.label}</p>
            <p className={styles.statValue}>{s.value}</p>
          </div>
        ))}
      </section>

      {/* Операции | Транзакции */}
      <section className={`${styles.panels} ${styles.block}`}>
        <div className={styles.card}>
          <div className={styles.panelHead}>
            <div>
              <p className={styles.miniLabel}>{t("profile.moneyEyebrow")}</p>
              <h2 className={styles.cardTitle}>{t("profile.recentOps")}</h2>
            </div>
            {/* TODO: страница истории операций */}
            <a href="#" className={styles.moreLink}>
              {t("profile.viewAll")} →
            </a>
          </div>
          {profile.operations.length === 0 ? (
            <p className={styles.empty}>{t("profile.noOps")}</p>
          ) : (
            <ul className={styles.txList}>
              {profile.operations.map((op) => (
                <LedgerRow key={op.id} op={op} />
              ))}
            </ul>
          )}
        </div>

        <div className={styles.card}>
          <div className={styles.panelHead}>
            <div>
              <p className={styles.miniLabel}>{t("profile.ledgerEyebrow")}</p>
              <h2 className={styles.cardTitle}>{t("profile.transactions")}</h2>
            </div>
            {/* TODO: страница реестра (сделки — в конце разработки) */}
            <a href="#" className={styles.moreLink}>
              {t("profile.details")} →
            </a>
          </div>
          {profile.transactions.length === 0 ? (
            <p className={styles.empty}>{t("profile.noTx")}</p>
          ) : (
            <ul className={styles.txList}>
              {profile.transactions.map((op) => (
                <LedgerRow key={op.id} op={op} />
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Каталог NFT (пока пустой — владение предметами в конце разработки) */}
      <section style={{ marginTop: 24 }}>
        <SectionHeader title={t("profile.catalog")} />
        <div className={styles.card}>
          <p className={styles.empty} style={{ border: "none", padding: 8 }}>
            {t("profile.catalogEmpty")}{" "}
            <Link href="/collections" className={styles.moreLink}>
              {t("profile.catalogBrowse")}
            </Link>
          </p>
        </div>
      </section>

      {moneyMode ? (
        <MoneyModal
          mode={moneyMode}
          onClose={() => setMoneyMode(null)}
          onDone={() => void reload()}
        />
      ) : null}
    </div>
  );
}
