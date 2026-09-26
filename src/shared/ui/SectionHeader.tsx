/**
 * Заголовок секции: крупный тайтл + подзаголовок + слот действий справа.
 *
 * Пример: «В тренде» + табы таймфрейма.
 */
import type { ReactNode } from "react";
import styles from "./SectionHeader.module.css";

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.row}>
      <div>
        <h2 className={styles.title}>{title}</h2>
        {subtitle ? <p className={styles.sub}>{subtitle}</p> : null}
      </div>
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
