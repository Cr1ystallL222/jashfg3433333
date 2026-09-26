/**
 * Страница `/activity` — лента активности маркетплейса.
 *
 * Структура готова под будущий `entities/activity`:
 * события — массив `{ kind, minutesAgo }`, подписи видов и времени —
 * из словарей. Замена на API — только данные.
 */
"use client";

import { SectionHeader } from "@/shared/ui/SectionHeader";
import { Avatar } from "@/shared/ui/Avatar";
import { formatPrice } from "@/shared/lib/format";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import styles from "./page.module.css";

type EventKind = "sale" | "listing" | "bid";

interface FeedEvent {
  id: number;
  kind: EventKind;
  collection: string;
  item: string;
  price: number;
  /** Сколько минут назад (для часов — 60+) */
  minutesAgo: number;
}

const EVENTS: FeedEvent[] = [
  { id: 1, kind: "sale", collection: "CryptoPunks", item: "#4821", price: 6164225, minutesAgo: 2 },
  { id: 2, kind: "listing", collection: "Azuki", item: "#7712", price: 161280, minutesAgo: 9 },
  { id: 3, kind: "bid", collection: "Milady Maker", item: "#3310", price: 272472, minutesAgo: 15 },
  { id: 4, kind: "sale", collection: "Pudgy Penguins", item: "#1204", price: 855188, minutesAgo: 31 },
  { id: 5, kind: "sale", collection: "Doodles", item: "#902", price: 98741, minutesAgo: 65 },
];

export default function ActivityPage() {
  const { t } = useLanguage();

  const timeAgo = (minutesAgo: number) =>
    minutesAgo >= 60 ? t("activity.agoHour") : t("activity.agoMinutes", { n: minutesAgo });

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
      <SectionHeader title={t("activity.title")} subtitle={t("activity.sub")} />
      <ul className={styles.list}>
        {EVENTS.map((e) => (
          <li key={e.id} className={styles.row}>
            <Avatar name={e.collection} size={40} />
            <div className={styles.meta}>
              <strong>
                {e.collection} {e.item}
              </strong>
              <span>
                {t(`activity.${e.kind}`)} · {timeAgo(e.minutesAgo)}
              </span>
            </div>
            <span className={styles.price}>{formatPrice(e.price)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
