/**
 * Секция Trending Tokens (как в оригинале): заголовок + подзаголовок
 * и сетка карточек (иконка, имя, капа, изменение, спарклайн).
 */
"use client";

import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { Sparkline } from "@/shared/ui/Sparkline";
import { Verified } from "@/shared/ui/Verified";
import { Avatar } from "@/shared/ui/Avatar";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import type { Token } from "@/entities/token/types";
import styles from "./TokensGrid.module.css";

export function TokensGrid({ tokens }: { tokens: Token[] }) {
  const { t } = useLanguage();
  const { fmtMcap } = useCurrency();
  return (
    <section aria-label={t("home.tokensTitle")}>
      <h2 className={styles.title}>{t("home.tokensTitle")}</h2>
      <p className={styles.sub}>{t("home.tokensSub")}</p>
      {tokens.length === 0 ? (
        <p className={styles.empty}>{t("home.empty")}</p>
      ) : (
        <div className={styles.grid}>
          {tokens.map((tk) => (
            <div key={tk.slug} className={styles.card}>
              <span className={styles.icon} aria-hidden="true">
                <Avatar name={tk.symbol || tk.name} size={44} imageUrl={tk.imageUrl} />
              </span>
              <span className={styles.meta}>
                <span className={styles.name}>
                  {tk.name}
                  {tk.verified ? <Verified size={14} /> : null}
                </span>
                <span className={styles.line}>
                  {fmtMcap(tk.mcapUsd)}
                  <ChangeBadge value={tk.change} />
                </span>
              </span>
              <Sparkline data={tk.spark} positive={tk.change >= 0} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
