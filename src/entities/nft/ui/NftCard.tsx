/**
 * Карточка NFT: превью (picsum по seed), имя, цена.
 * Превью — внешний picsum.photos, разрешён в next.config.ts.
 */
import { formatPrice } from "@/shared/lib/format";
import type { Nft } from "@/entities/nft/types";
import styles from "./NftCard.module.css";

export function NftCard({ nft }: { nft: Nft }) {
  return (
    <article className={styles.card}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://picsum.photos/seed/${encodeURIComponent(nft.imageSeed)}/400/400`}
        alt={nft.name}
        loading="lazy"
        className={styles.img}
      />
      <div className={styles.body}>
        <h3 className={styles.name}>{nft.name}</h3>
        <p className={styles.price}>{formatPrice(nft.price)}</p>
      </div>
    </article>
  );
}
