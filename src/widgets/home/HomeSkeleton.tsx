/**
 * Скелетон главной — повторяет её элементы один в один (как на скрине
 * оригинала): тулбар-пилюли, герой с плашкой и превью, заголовки секций,
 * карточки токенов, строки рейтингов, сетка избранного.
 * Серые болванки вместо картинок/текста + shimmer. Без JS и картинок.
 */
import styles from "./HomeSkeleton.module.css";

function RankRows({ n }: { n: number }) {
  return (
    <>
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className={styles.rankRow}>
          <span className={`${styles.sk} ${styles.rankAva}`} />
          <span className={`${styles.sk} ${styles.rankLine}`} style={{ width: `${38 + ((i * 37) % 30)}%` }} />
          <span className={`${styles.sk} ${styles.rankNum}`} />
          <span className={`${styles.sk} ${styles.rankNum}`} />
        </div>
      ))}
    </>
  );
}

export function HomeSkeleton() {
  return (
    <div className={styles.page} aria-hidden="true">
      {/* Тулбар: пилюли слева, группы справа */}
      <div className={styles.toolbar}>
        <span className={`${styles.sk} ${styles.pill}`} />
        <span className={`${styles.sk} ${styles.pill}`} />
        <span className={`${styles.sk} ${styles.pill}`} />
        <span className={styles.toolbarGap} />
        <span className={`${styles.sk} ${styles.pillWide}`} />
        <span className={`${styles.sk} ${styles.pillWide}`} />
      </div>

      <div className={styles.main}>
        <div className={styles.feed}>
          {/* Герой: баннер + строка заголовка + плашка + 3 превью */}
          <div className={`${styles.sk} ${styles.hero}`}>
            <span className={styles.heroTitle} />
            <span className={styles.heroPlaque}>
              <span />
              <span />
              <span />
              <span />
            </span>
            <span className={styles.heroThumbs}>
              <span />
              <span />
              <span />
            </span>
          </div>

          {/* Секция токенов: заголовок + сетка карточек */}
          <div className={styles.secHead}>
            <span className={`${styles.sk} ${styles.secTitle}`} />
            <span className={`${styles.sk} ${styles.secSub}`} />
          </div>
          <div className={styles.tokensGrid}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.tokenCard}>
                <span className={`${styles.sk} ${styles.tokenIcon}`} />
                <span className={styles.tokenMeta}>
                  <span className={`${styles.sk} ${styles.tokenLine}`} />
                  <span className={`${styles.sk} ${styles.tokenLineShort}`} />
                </span>
              </div>
            ))}
          </div>

          {/* Избранное: заголовок + сетка с баннерами */}
          <div className={styles.secHead}>
            <span className={`${styles.sk} ${styles.secTitle}`} />
            <span className={`${styles.sk} ${styles.secSub}`} />
          </div>
          <div className={styles.featuredGrid}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.featCard}>
                <span className={`${styles.sk} ${styles.featBanner}`} />
                <span className={styles.featMeta}>
                  <span className={`${styles.sk} ${styles.tokenLine}`} />
                  <span className={`${styles.sk} ${styles.tokenLineShort}`} />
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Правая колонка рейтингов */}
        <div className={styles.side}>
          <div className={styles.rankHead}>
            <span className={`${styles.sk} ${styles.rankTab}`} />
            <span className={`${styles.sk} ${styles.rankTab}`} />
          </div>
          <RankRows n={10} />
        </div>
      </div>
    </div>
  );
}
