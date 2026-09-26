/**
 * Тело страницы коллекции: баннер + шапка + статы + сетка NFT.
 *
 * Клиентский компонент (подписи из словарей), данные — пропсами
 * с серверной страницы (SEO + metadata остаются на сервере).
 */
"use client";

import { Avatar } from "@/shared/ui/Avatar";
import { ChangeBadge } from "@/shared/ui/ChangeBadge";
import { BannerMedia } from "@/shared/ui/BannerMedia";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { formatCount } from "@/shared/lib/format";
import { useCurrency } from "@/shared/currency/CurrencyProvider";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { NftCard } from "@/entities/nft/ui/NftCard";
import type { Collection } from "@/entities/collection/types";
import type { Nft } from "@/entities/nft/types";
import styles from "./CollectionDetail.module.css";

export function CollectionDetail({
  collection,
  nfts,
}: {
  collection: Collection;
  nfts: Nft[];
}) {
  const { t } = useLanguage();
  const { fmtMoney } = useCurrency();

  return (
    <div className="container" style={{ paddingBottom: 48 }}>
      {/* Баннер */}
      <div className={styles.banner} aria-hidden="true">
        {collection.bannerUrl ? (
          <BannerMedia src={collection.bannerUrl} className={styles.bannerImg} />
        ) : (
          <span>{collection.name.slice(0, 1)}</span>
        )}
      </div>

      <div className={styles.head}>
        <Avatar name={collection.name} imageUrl={collection.imageUrl} size={72} />
        <div>
          <h1 className={styles.title}>{collection.name}</h1>
          <p className={styles.sub}>
            {formatCount(collection.supply)} {t("collection.pieces")} · {t("card.floor")}{" "}
            {fmtMoney(collection.floor, collection.floorSymbol)} · <ChangeBadge value={collection.change} />
          </p>
        </div>
      </div>

      {/* Статы */}
      <dl className={styles.stats}>
        <div>
          <dt>{t("collection.floor")}</dt>
          <dd>{fmtMoney(collection.floor, collection.floorSymbol)}</dd>
        </div>
        <div>
          <dt>{t("collection.volume")}</dt>
          <dd>{fmtMoney(collection.volume, collection.volumeSymbol)}</dd>
        </div>
        <div>
          <dt>{t("collection.count")}</dt>
          <dd>{formatCount(collection.supply)}</dd>
        </div>
      </dl>

      <SectionHeader
        title={t("collection.items")}
        subtitle={t("collection.shown", { count: nfts.length })}
      />
      <div className={styles.grid}>
        {nfts.map((n) => (
          <NftCard key={n.id} nft={n} />
        ))}
      </div>
    </div>
  );
}
