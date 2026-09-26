/**
 * Страница Help-центра (`/help`) — по скриншотам оригинала:
 *
 * Hero-карточка (eyebrow + крупный заголовок + sub + поиск + декор справа) →
 * FAQ «Ответы по темам» (счётчик + блоки: иконка топика слева, аккордеон
 * вопросов справа) → CTA-плашка «Still need help?» с кнопкой в поддержку.
 *
 * ПОИСК: живой фильтр по вопросам+ответам текущего языка (дебаунс 200мс).
 * В режиме поиска топики схлопываются в плоский список результатов
 * ("Найдено: N"), пусто — подсказка + ссылка в поддержку.
 * АККОРДЕОН: открыт один вопрос (openId), раскрытие — плавное через
 * grid-rows (без измерения высоты в JS).
 * Контент — entities/help/faq.ts (16 вопросов × 4 языка).
 */
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { faq } from "@/entities/help/faq";
import styles from "./HelpPage.module.css";

/** Один вопрос аккордеона */
function FaqItem({
  id,
  q,
  a,
  open,
  onToggle,
}: {
  id: string;
  q: string;
  a: string;
  open: boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <div className={styles.faqItem}>
      <button
        type="button"
        className={styles.faqQ}
        onClick={() => onToggle(id)}
        aria-expanded={open}
      >
        <span>{q}</span>
        <span className={`${styles.chev} ${open ? styles.chevOpen : ""}`}>
          <Icon name="chevDown" size={18} />
        </span>
      </button>
      {/* Плавное раскрытие: grid 0fr→1fr (высоту мерить не нужно) */}
      <div className={`${styles.faqA} ${open ? styles.faqAOpen : ""}`}>
        <p>{a}</p>
      </div>
    </div>
  );
}

/** Декорация hero справа: сетка + слои документа (чистый SVG, aria-hidden) */
function HeroArt() {
  return (
    <svg className={styles.art} viewBox="0 0 320 300" aria-hidden="true">
      <defs>
        <pattern id="help-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="320" height="300" fill="url(#help-grid)" />
      <circle cx="52" cy="70" r="5" fill="none" stroke="#2092ff" strokeWidth="1.5" />
      <circle cx="272" cy="42" r="3" fill="none" stroke="#2092ff" strokeWidth="1.5" />
      <circle cx="278" cy="228" r="5" fill="none" stroke="#2092ff" strokeWidth="1.5" />
      <g transform="rotate(8 190 150)">
        <rect x="130" y="80" width="120" height="140" rx="6" fill="none" stroke="#2092ff" strokeWidth="2" />
      </g>
      <g transform="rotate(-6 170 150)">
        <rect x="110" y="90" width="120" height="140" rx="6" fill="#141416" stroke="#2092ff" strokeWidth="2" />
        <rect x="132" y="112" width="76" height="52" rx="3" fill="#0786ff" />
        <rect x="132" y="178" width="48" height="5" rx="2.5" fill="#2092ff" />
      </g>
    </svg>
  );
}

export function HelpPage() {
  const { t, lang } = useLanguage();
  const topics = faq[lang];

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  // Дебаунс поиска, чтобы не фильтровать на каждую букву
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim().toLowerCase()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  const total = useMemo(
    () => topics.reduce((n, topic) => n + topic.questions.length, 0),
    [topics],
  );

  // Плоские результаты поиска: вопрос + ответ + топик-родитель
  const results = useMemo(() => {
    if (debounced === "") return null;
    const out: Array<{ topic: string; id: string; q: string; a: string }> = [];
    for (const topic of topics) {
      for (const item of topic.questions) {
        if (
          item.q.toLowerCase().includes(debounced) ||
          item.a.toLowerCase().includes(debounced)
        ) {
          out.push({ topic: topic.title, id: item.id, q: item.q, a: item.a });
        }
      }
    }
    return out;
  }, [debounced, topics]);

  const toggle = (id: string) => setOpenId((prev) => (prev === id ? null : id));

  return (
    <div className="container" style={{ paddingTop: 32, paddingBottom: 56 }}>
      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroLeft}>
          <p className={styles.eyebrow}>{t("help.eyebrow")}</p>
          <h1 className={styles.title}>
            {t("help.titleA")}
            <br />
            {t("help.titleB")}
          </h1>
          <p className={styles.sub}>{t("help.sub")}</p>
          <label className={styles.search}>
            <Icon name="search" size={18} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("help.searchPh")}
              type="search"
              aria-label={t("help.searchAria")}
            />
          </label>
        </div>
        <div className={styles.heroRight} aria-hidden="true">
          <HeroArt />
        </div>
      </section>

      {/* FAQ */}
      <section style={{ marginTop: 48 }}>
        <p className={styles.eyebrow}>{t("help.faqEyebrow")}</p>
        <div className={styles.faqHead}>
          <h2 className={styles.faqTitle}>{t("help.topicsTitle")}</h2>
          <span className={styles.count}>
            {results ? t("help.found", { count: results.length }) : t("help.found", { count: total })}
          </span>
        </div>

        {results ? (
          results.length === 0 ? (
            <div className={styles.noResults}>
              <p className={styles.noResultsTitle}>{t("help.noResults")}</p>
              <p className={styles.noResultsSub}>
                {t("help.noResultsHint")} —{" "}
                <Link href="/support" className={styles.inlineLink}>
                  {t("help.ctaBtn")}
                </Link>
              </p>
            </div>
          ) : (
            <div className={styles.results}>
              {results.map((r) => (
                <div key={r.id} className={styles.resultCard}>
                  <p className={styles.resultTopic}>{r.topic}</p>
                  <FaqItem id={r.id} q={r.q} a={r.a} open={openId === r.id} onToggle={toggle} />
                </div>
              ))}
            </div>
          )
        ) : (
          <div className={styles.topics}>
            {topics.map((topic) => (
              <div key={topic.id} className={styles.topicBlock}>
                <div className={styles.topicLeft}>
                  <span className={styles.topicIcon}>
                    <Icon name={topic.icon} size={20} />
                  </span>
                  <div>
                    <h3 className={styles.topicTitle}>{topic.title}</h3>
                    <p className={styles.topicDesc}>{topic.desc}</p>
                  </div>
                </div>
                <div className={styles.topicRight}>
                  {topic.questions.map((item) => (
                    <FaqItem
                      key={item.id}
                      id={item.id}
                      q={item.q}
                      a={item.a}
                      open={openId === item.id}
                      onToggle={toggle}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* CTA в поддержку */}
      <section className={styles.cta}>
        <span className={styles.ctaIcon}>
          <Icon name="chat" size={20} />
        </span>
        <div className={styles.ctaText}>
          <h2>{t("help.ctaTitle")}</h2>
          <p>{t("help.ctaText")}</p>
        </div>
        <Link href="/support" className={styles.ctaBtn}>
          {t("help.ctaBtn")} <Icon name="arrowRight" size={16} />
        </Link>
      </section>
    </div>
  );
}
