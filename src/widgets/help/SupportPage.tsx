/**
 * Страница поддержки (`/support`): hero + две колонки (форма + «что дальше»)
 * + «Мои обращения» (тикеты юзера с ответами менеджера из Telegram).
 *
 * - Только залогиненные (ответ приходит прямо на сайте в аккаунт) —
 *   гость видит приглашение войти.
 * - Поля: тема (4–120) + сообщение (10–2000) с живыми счётчиками.
 * - Submit → POST /api/support/ticket. Успех — экран с номером обращения.
 * - Список тикетов → GET /api/support/mine (свои, новыми сверху).
 * - Ошибки сервера маппятся локально (их всего 3 + общая), отдельного
 *   файла не заводим — таблица кодов в server/http.ts (SupportErrorCode).
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { useSession } from "@/features/auth/useSession";
import styles from "./SupportPage.module.css";

/** Тикет как его отдаёт GET /api/support/mine (копия SupportRow, без серверных импортов) */
interface Ticket {
  id: string;
  subject: string;
  message: string;
  status: "open" | "answered" | "closed";
  createdAt: string;
  replies?: { text: string; createdAt: string }[];
}

const MAX_SUBJECT = 120;
const MAX_MESSAGE = 2000;

/** Маппинг кодов support-API в словарь (коды — server/http.ts) */
function supportErrorText(t: (key: string) => string, code: string): string {
  switch (code) {
    case "SHORT_SUBJECT":
      return t("support.errShortSubject");
    case "SHORT_MESSAGE":
      return t("support.errShortMessage");
    case "UNAUTHORIZED":
      return t("support.errors.UNAUTHORIZED");
    case "TOO_MANY_REQUESTS":
      return t("support.errors.TOO_MANY_REQUESTS");
    case "INTERNAL":
    default:
      return t("support.errors.INTERNAL");
  }
}

/** Счётчик символов "12 / 120" (краснеет у лимита) */
function Counter({ value, max }: { value: number; max: number }) {
  const hot = value >= max * 0.9;
  return (
    <span className={hot ? styles.counterHot : styles.counter}>
      {value} / {max}
    </span>
  );
}

export function SupportPage() {
  const { t, lang } = useLanguage();
  const { user, loading: sessionLoading } = useSession();

  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [fieldError, setFieldError] = useState<{ field: string; text: string } | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  // Свои тикеты с ответами менеджера (молчат — показываем только форму)
  const [tickets, setTickets] = useState<Ticket[] | null>(null);

  // Дата тикета в локали интерфейса: `14.09.2026 17:40`
  const locale = lang === "UA" ? "uk-UA" : lang === "KZ" ? "kk-KZ" : lang === "EN" ? "en-GB" : "ru-RU";
  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.toLocaleDateString(locale)} ${d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
  };

  const statusText = (s: Ticket["status"]) =>
    s === "answered" ? t("support.stAnswered") : s === "closed" ? t("support.stClosed") : t("support.stOpen");
  const statusClass = (s: Ticket["status"]) =>
    s === "answered" ? styles.statusAnswered : s === "closed" ? styles.statusClosed : styles.statusOpen;

  useEffect(() => {
    if (!user) {
      setTickets(null);
      return;
    }
    let alive = true;
    fetch("/api/support/mine")
      .then((r) => r.json())
      .then((d) => {
        if (alive && d.ok && Array.isArray(d.tickets)) setTickets(d.tickets as Ticket[]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user]);

  const steps = [
    { n: "1", title: t("support.step1t"), text: t("support.step1d") },
    { n: "2", title: t("support.step2t"), text: t("support.step2d") },
    { n: "3", title: t("support.step3t"), text: t("support.step3d") },
  ];

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setBanner(null);
    // Быстрые клиентские проверки (сервер перепроверит строже)
    if (subject.trim().length < 4) {
      setFieldError({ field: "subject", text: t("support.errShortSubject") });
      return;
    }
    if (message.trim().length < 10) {
      setFieldError({ field: "message", text: t("support.errShortMessage") });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/support/ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), message: message.trim() }),
      });
      const data = (await res.json()) as { ok: boolean; code?: string; field?: string; ticketId?: string };
      if (data.ok && data.ticketId) {
        setTicketId(data.ticketId);
      } else if (data.field) {
        setFieldError({ field: data.field, text: supportErrorText(t, data.code ?? "INTERNAL") });
      } else {
        setBanner(supportErrorText(t, data.code ?? "INTERNAL"));
      }
    } catch {
      setBanner(supportErrorText(t, "INTERNAL"));
    } finally {
      setBusy(false);
    }
  };

  if (sessionLoading) {
    return (
      <div className="container" style={{ paddingTop: 40, paddingBottom: 48 }}>
        <div className={styles.skeleton} style={{ height: 320 }} />
      </div>
    );
  }

  // Гость: обращения привязаны к аккаунту — сначала вход
  if (!user) {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
        <div className={styles.guest}>
          <h1 className={styles.guestTitle}>{t("support.guestTitle")}</h1>
          <p className={styles.guestText}>{t("support.guestText")}</p>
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

  // Успешная отправка: номер обращения + назад
  if (ticketId) {
    return (
      <div className="container" style={{ paddingTop: 64, paddingBottom: 64 }}>
        <div className={styles.sent}>
          <span className={styles.sentIcon}>
            <Icon name="check" size={24} />
          </span>
          <h1>{t("support.sentTitle")}</h1>
          <p>{t("support.sentText", { id: ticketId.slice(0, 8) })}</p>
          <Link href="/help" className={styles.backLink}>
            {t("support.backHelp")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 40, paddingBottom: 56 }}>
      {/* Заголовок страницы */}
      <p className={styles.eyebrow}>{t("support.eyebrow")}</p>
      <h1 className={styles.title}>{t("support.title")}</h1>
      <p className={styles.sub}>{t("support.sub")}</p>

      <div className={styles.layout}>
        {/* Форма */}
        <form className={styles.card} onSubmit={onSubmit}>
          <label className={styles.field}>
            <span className={styles.fieldTop}>
              <span className={styles.label}>{t("support.subjectLabel")}</span>
              <Counter value={subject.length} max={MAX_SUBJECT} />
            </span>
            <Input
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setFieldError(null);
              }}
              placeholder={t("support.subjectPh")}
              maxLength={MAX_SUBJECT}
            />
            {fieldError?.field === "subject" ? (
              <span className={styles.fieldError} role="alert">
                {fieldError.text}
              </span>
            ) : null}
          </label>

          <label className={styles.field}>
            <span className={styles.fieldTop}>
              <span className={styles.label}>{t("support.messageLabel")}</span>
              <Counter value={message.length} max={MAX_MESSAGE} />
            </span>
            <textarea
              className={styles.textarea}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setFieldError(null);
              }}
              placeholder={t("support.messagePh")}
              maxLength={MAX_MESSAGE}
              rows={7}
            />
            {fieldError?.field === "message" ? (
              <span className={styles.fieldError} role="alert">
                {fieldError.text}
              </span>
            ) : null}
          </label>

          {banner ? (
            <p className={styles.fieldError} role="alert" style={{ textAlign: "center" }}>
              {banner}
            </p>
          ) : null}

          <Button type="submit" fullWidth disabled={busy} className={styles.sendBtn}>
            {t("support.send")} <Icon name="arrowRight" size={16} />
          </Button>

          <div style={{ textAlign: "center" }}>
            <Link href="/help" className={styles.backLink}>
              {t("support.backHelp")}
            </Link>
          </div>
        </form>

        {/* Что дальше + советы */}
        <aside className={styles.aside}>
          <div className={styles.asideCard}>
            <h2 className={styles.asideTitle}>{t("support.asideTitle")}</h2>
            <ol className={styles.steps}>
              {steps.map((s) => (
                <li key={s.n}>
                  <span className={styles.stepNum}>{s.n}</span>
                  <div>
                    <p className={styles.stepTitle}>{s.title}</p>
                    <p className={styles.stepText}>{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className={styles.tipCard}>
            <span className={styles.tipIcon}>
              <Icon name="chat" size={18} />
            </span>
            <div>
              <p className={styles.tipTitle}>{t("support.tipTitle")}</p>
              <p className={styles.tipText}>{t("support.tipText")}</p>
            </div>
          </div>

          <Link href="/help" className={styles.faqLink}>
            {t("support.faqHint")} →
          </Link>
        </aside>
      </div>

      {/* Мои обращения: статусы + ответы менеджера из Telegram */}
      {tickets !== null ? (
        <section className={styles.tickets}>
          <h2 className={styles.ticketsTitle}>{t("support.myTickets")}</h2>
          <p className={styles.ticketsSub}>{t("support.myTicketsSub")}</p>
          {tickets.length === 0 ? (
            <p className={styles.ticketsEmpty}>{t("support.noTickets")}</p>
          ) : (
            <div className={styles.ticketList}>
              {tickets.map((ticket) => (
                <article key={ticket.id} className={styles.ticket}>
                  <div className={styles.ticketHead}>
                    <h3 className={styles.ticketSubject}>{ticket.subject}</h3>
                    <span className={`${styles.status} ${statusClass(ticket.status)}`}>
                      {statusText(ticket.status)}
                    </span>
                  </div>
                  <p className={styles.ticketMsg}>{ticket.message}</p>
                  {(ticket.replies ?? []).map((reply, i) => (
                    <div key={i} className={styles.reply}>
                      <p className={styles.replyLabel}>{t("support.managerAnswer")}</p>
                      <p className={styles.replyText}>{reply.text}</p>
                      <p className={styles.replyDate}>{fmtDate(reply.createdAt)}</p>
                    </div>
                  ))}
                  <p className={styles.ticketDate}>
                    #{ticket.id.slice(0, 8)} · {fmtDate(ticket.createdAt)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
