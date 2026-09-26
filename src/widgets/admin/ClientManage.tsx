/**
 * Управление клиентом — отдельная страница `/admin/client/[id]`.
 *
 * Сюда попадаем кликом по строке (или карандашом) из списка клиентов.
 * Содержит: кнопку назад (возврат в ?section=clients), инфо-строки,
 * приватную заметку (просмотр/правка), закреп-булавку и сетку кнопок
 * действий (пока заглушки «скоро» — оживляются по одной по команде).
 */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { PixelAvatar } from "@/shared/ui/PixelAvatar";
import { Button } from "@/shared/ui/Button";
import { Modal } from "@/shared/ui/Modal";
import { Input } from "@/shared/ui/Input";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { cn } from "@/shared/lib/cn";
import s from "@/widgets/settings/SettingsPage.module.css";
import styles from "./AdminScreen.module.css";
import type { AdminClient } from "./clients";

/** Действия управления: иконка + подпись (все пока заглушки «скоро») */
const ACTIONS: Array<{ id: string; labelKey: string; icon: IconName }> = [
  { id: "balance", labelKey: "settings.adminMgBalance", icon: "wallet" },
  { id: "ban", labelKey: "settings.adminMgBan", icon: "shield" },
  { id: "sign", labelKey: "settings.adminMgSign", icon: "check" },
  { id: "autodecline", labelKey: "settings.adminMgAutodecline", icon: "eyeOff" },
  { id: "mindep", labelKey: "settings.adminMgMinDep", icon: "download" },
  { id: "minwithdraw", labelKey: "settings.adminMgMinWithdraw", icon: "upload" },
  { id: "luck", labelKey: "settings.adminMgLuck", icon: "gem" },
  { id: "history", labelKey: "settings.adminMgHistory", icon: "history" },
  { id: "ownnft", labelKey: "settings.adminMgOwnNft", icon: "image" },
  { id: "pairednft", labelKey: "settings.adminMgPairedNft", icon: "layers" },
  { id: "offers", labelKey: "settings.adminMgOffers", icon: "store" },
  { id: "lots", labelKey: "settings.adminMgLots", icon: "grid" },
  { id: "payouts", labelKey: "settings.adminMgPayouts", icon: "arrowRight" },
  { id: "notify", labelKey: "settings.adminMgNotify", icon: "bell" },
  { id: "chat", labelKey: "settings.adminMgChat", icon: "chat" },
];

/** Центы → "1 500 ₽" (нули выглядят как "0 ₽", как в ТЗ) */
function rub(cents: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(cents / 100)} ₽`;
}

/** Степени важности уведомления (шаг 1 мастера отправки) */
type NotifySeverity = "info" | "success" | "attention" | "error" | "warning";

const NOTIFY_SEVERITIES: Array<{ id: NotifySeverity; labelKey: string; icon: IconName }> = [
  { id: "info", labelKey: "settings.adminNotifyInfo", icon: "info" },
  { id: "success", labelKey: "settings.adminNotifySuccess", icon: "check" },
  { id: "attention", labelKey: "settings.adminNotifyAttention", icon: "alert" },
  { id: "error", labelKey: "settings.adminNotifyError", icon: "close" },
  { id: "warning", labelKey: "settings.adminNotifyWarning", icon: "warn" },
];

const NOTIFY_TITLE_MAX = 100;
const NOTIFY_BODY_MAX = 500;

/**
 * Шаг лимитов в рублях: 0 → 2000 → 3500 → 5000 → 7500 → 10000 → дальше +2500.
 * 10к — не потолок, порядок шагов соблюдаем и выше. Вниз симметрично, пол — 0.
 */
const LIMIT_STEPS = [0, 2000, 3500, 5000, 7500, 10000];
const LIMIT_STEP_AFTER = 2500;

function stepLimitRub(curRub: number, dir: 1 | -1): number {
  if (dir > 0) {
    return LIMIT_STEPS.find((p) => p > curRub) ?? curRub + LIMIT_STEP_AFTER;
  }
  return [...LIMIT_STEPS].reverse().find((p) => p < curRub) ?? Math.max(0, curRub - LIMIT_STEP_AFTER);
}

// Значения-заглушки в карточке (систем под них пока нет — придут с механиками):
// статус всегда "Начальный", на выводе 0, удача 50%, лимиты 0, авто-отклон выкл.

/** Строка профиля: плитка-иконка + подпись + значение справа */
function PfLine({ icon, label, value }: { icon: IconName; label: string; value: string | number }) {
  return (
    <p className={styles.mgLine}>
      <span className={styles.mgLineIcon} aria-hidden="true">
        <Icon name={icon} size={16} />
      </span>
      <span className={styles.mgLineLabel}>{label}</span>
      <span className={styles.mgLineValue}>{value}</span>
    </p>
  );
}

export function ClientManage({ clientId }: { clientId: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [client, setClient] = useState<AdminClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // Карточка профиля свёрнута (раскрывается плавно по тапу)
  const [infoOpen, setInfoOpen] = useState(false);
  // Какая заглушка нажата («Скоро» под сеткой)
  const [stub, setStub] = useState<string | null>(null);
  // Модалка лимита: какое поле правим + ввод в рублях (свободный)
  const [limitKind, setLimitKind] = useState<"dep" | "withdraw" | null>(null);
  const [limitInput, setLimitInput] = useState("");
  // Степпер на карточке: какое поле в полёте
  const [limitBusy, setLimitBusy] = useState<"dep" | "withdraw" | null>(null);
  const [limitSaving, setLimitSaving] = useState(false);
  const [limitErr, setLimitErr] = useState<string | null>(null);
  // Подтверждение бана + состояние запроса
  const [banConfirm, setBanConfirm] = useState(false);
  const [banBusy, setBanBusy] = useState(false);
  // Мастер уведомления: шаг + степень + черновики заголовка и тела
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyStep, setNotifyStep] = useState<1 | 2 | 3>(1);
  const [notifySev, setNotifySev] = useState<NotifySeverity>("info");
  const [notifyTitle, setNotifyTitle] = useState("");
  const [notifyBody, setNotifyBody] = useState("");
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyErr, setNotifyErr] = useState<string | null>(null);
  const [notifySent, setNotifySent] = useState(false);

  const openNotify = () => {
    setNotifyOpen(true);
    setNotifyStep(1);
    setNotifySev("info");
    setNotifyTitle("");
    setNotifyBody("");
    setNotifyErr(null);
    setNotifySent(false);
    setNotifyBusy(false);
  };

  const sendNotify = async () => {
    if (!client || notifyBusy) return;
    const title = notifyTitle.trim();
    const body = notifyBody.trim();
    if (title.length === 0 || title.length > NOTIFY_TITLE_MAX || body.length === 0 || body.length > NOTIFY_BODY_MAX) {
      setNotifyErr(t("settings.adminSaveErr"));
      return;
    }
    setNotifyBusy(true);
    setNotifyErr(null);
    try {
      const r = await fetch("/api/admin/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: client.id, severity: notifySev, title, body }),
      });
      const d = await r.json();
      if (d.ok) setNotifySent(true);
      else setNotifyErr(t("settings.adminSaveErr"));
    } catch {
      setNotifyErr(t("settings.adminSaveErr"));
    } finally {
      setNotifyBusy(false);
    }
  };

  const openLimits = (kind: "dep" | "withdraw") => {
    if (!client) return;
    const cents = kind === "dep" ? (client.minDepositCents ?? 0) : (client.minWithdrawCents ?? 0);
    setLimitKind(kind);
    // Показываем текущее в рублях (копейки отбрасываем только на показе)
    setLimitInput(String(cents / 100));
    setLimitErr(null);
  };

  /** Стрелки на карточке: шаг + мгновенное сохранение (без модалки) */
  const stepLimitSave = async (kind: "dep" | "withdraw", dir: 1 | -1) => {
    if (!client || limitBusy) return;
    const curRub = Math.round(((kind === "dep" ? client.minDepositCents : client.minWithdrawCents) ?? 0) / 100);
    const cents = stepLimitRub(curRub, dir) * 100;
    setLimitBusy(kind);
    try {
      const r = await fetch("/api/admin/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: client.id,
          ...(kind === "dep" ? { minDepositCents: cents } : { minWithdrawCents: cents }),
        }),
      });
      const d = await r.json();
      if (d.ok && d.client) {
        const updated = d.client as AdminClient;
        setClient((prev) => (prev ? { ...prev, ...updated } : prev));
      }
    } catch {
      /* молча: стрелка на месте, повторный клик попробует снова */
    } finally {
      setLimitBusy(null);
    }
  };

  /** Блокировка/разблокировка. Бан: подтверждение → PATCH → кик + уведомление на стороне сервера. */
  const onToggleBan = async (banned: boolean) => {
    if (!client || banBusy) return;
    setBanBusy(true);
    try {
      const r = await fetch("/api/admin/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: client.id, banned }),
      });
      const d = await r.json();
      if (d.ok && d.client) {
        const updated = d.client as AdminClient;
        setClient((prev) => (prev ? { ...prev, ...updated } : prev));
        setBanConfirm(false);
      }
    } catch {
      /* молча: повторный клик попробует снова */
    } finally {
      setBanBusy(false);
    }
  };

  const onSaveLimits = async () => {
    if (!client || !limitKind || limitSaving) return;
    const n = Number(String(limitInput).replace(",", "."));
    const cents = Math.round(n * 100);
    // Потолка нет специально: огромный минимум = фактический запрет операций.
    // Требуется лишь целое безопасное число ≥ 0.
    if (!Number.isSafeInteger(cents) || cents < 0) {
      setLimitErr(t("settings.adminMgLimitBad"));
      return;
    }
    setLimitSaving(true);
    setLimitErr(null);
    try {
      const r = await fetch("/api/admin/clients", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: client.id,
          ...(limitKind === "dep" ? { minDepositCents: cents } : { minWithdrawCents: cents }),
        }),
      });
      const d = await r.json();
      if (d.ok && d.client) {
        const updated = d.client as AdminClient;
        setClient((prev) => (prev ? { ...prev, ...updated } : prev));
        setLimitKind(null);
      } else {
        setLimitErr(t("settings.adminSaveErr"));
      }
    } catch {
      setLimitErr(t("settings.adminSaveErr"));
    } finally {
      setLimitSaving(false);
    }
  };

  useEffect(() => {
    let alive = true;
    fetch("/api/admin/clients", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const found = (d.ok ? (d.clients as AdminClient[]) : []).find((c) => c.id === clientId) ?? null;
        if (!found) {
          setNotFound(true);
          return;
        }
        setClient(found);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [clientId]);

  const back = () => router.push("/admin?section=clients");

  /** Подпись кнопки бана зависит от состояния (забанен — предлагаем разбанить) */
  const banAction =
    client?.banned === true
      ? { id: "unban", labelKey: "settings.adminMgUnban", icon: "shield" as const }
      : { id: "ban", labelKey: "settings.adminMgBan", icon: "shield" as const };

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: 28, paddingBottom: 56 }}>
        <div style={{ maxWidth: 720, margin: "0 auto", width: "100%" }}>
          <div className={s.skeleton} style={{ height: 200 }} />
        </div>
      </div>
    );
  }

  if (notFound || !client) {
    return (
      <div className="container" style={{ paddingTop: 28, paddingBottom: 56 }}>
        <div style={{ maxWidth: 720, margin: "0 auto", width: "100%" }}>
          <button type="button" className={styles.pill} onClick={back}>
            ← {t("settings.adminMgBack")}
          </button>
          <p className={styles.empty} style={{ marginTop: 20 }}>
            404
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 56 }}>
      <div style={{ maxWidth: 720, margin: "0 auto", width: "100%" }}>
        <button type="button" className={styles.pill} onClick={back}>
          ← {t("settings.adminMgBack")}
        </button>
        <div className={styles.mgCard}>
          <button
            type="button"
            className={styles.mgProfileHead}
            aria-expanded={infoOpen}
            onClick={() => setInfoOpen((v) => !v)}
          >
            <PixelAvatar seed={client.id} size={40} />
            <span className={styles.mgProfileTitle}>
              {t("settings.adminPfClient")} · {client.login}
            </span>
            <span className={cn(styles.mgProfileChev, infoOpen && styles.mgProfileChevOpen)} aria-hidden="true">
              <Icon name="chevDown" size={16} />
            </span>
          </button>
          <div className={cn(styles.collapse, infoOpen && styles.collapseOpen)}>
            <div className={styles.collapseInner}>
              <div className={styles.mgPad} style={{ paddingTop: 4 }}>
                <div>
                  <PfLine icon="user" label={t("settings.adminPfLogin")} value={client.login} />
                  <PfLine icon="mail" label={t("settings.adminClientsEmail")} value={client.email ?? "—"} />
                  <PfLine icon="tag" label={t("settings.adminPfName")} value={client.login} />
                </div>
                <div className={styles.mgLineGroup}>
                  <PfLine icon="shield" label={t("settings.adminPfStatus")} value={t("settings.adminPfStatusNew")} />
                  <PfLine
                    icon="wallet"
                    label={t("settings.adminPfBalance")}
                    value={`${rub(client.balanceCents ?? 0)} | ${t("settings.adminPfPayoutPending")}: ${rub(0)}`}
                  />
                  <PfLine icon="activity" label={t("settings.adminPfDeals")} value={client.trades ?? 0} />
                  <PfLine icon="chart" label={t("settings.adminPfVolume")} value={rub(client.volumeCents ?? 0)} />
                  <PfLine icon="gem" label={t("settings.adminPfLuck")} value="50%" />
                  <PfLine
                    icon="download"
                    label={`${t("settings.adminPfMinDep")} / ${t("settings.adminPfMinWithdraw")}`}
                    value={`${rub(client.minDepositCents ?? 0)} / ${rub(client.minWithdrawCents ?? 0)}`}
                  />
                  <PfLine
                    icon="eyeOff"
                    label={t("settings.adminPfAutodecline")}
                    value={t("settings.adminPfOff")}
                  />
                </div>
                <div className={styles.mgLineGroup}>
                  <PfLine
                    icon="check"
                    label={t("settings.adminPfRegistered")}
                    value={new Date(client.createdAt).toLocaleDateString("ru-RU")}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className={styles.mgActionsGrid}>
          {ACTIONS.map((a) => {
            const item = a.id === "ban" ? banAction : a;
            // Лимиты — особые карточки со степпером прямо на месте
            if (item.id === "mindep" || item.id === "minwithdraw") {
              const kind = item.id === "mindep" ? ("dep" as const) : ("withdraw" as const);
              const cents = kind === "dep" ? (client.minDepositCents ?? 0) : (client.minWithdrawCents ?? 0);
              const busy = limitBusy === kind;
              return (
                <div key={item.id} className={styles.limitCard}>
                  <span className={styles.limitCardIcon} aria-hidden="true">
                    <Icon name={item.icon} size={22} />
                  </span>
                  <span className={styles.limitCardLabel}>{t(item.labelKey)}</span>
                  <span className={styles.limitStepperRow}>
                    <button
                      type="button"
                      aria-label="‹"
                      className={cn(styles.limitArrow, styles.limitArrowLeft)}
                      disabled={busy}
                      onClick={() => void stepLimitSave(kind, -1)}
                    >
                      <Icon name="chevDown" size={18} />
                    </button>
                    <button
                      type="button"
                      title={t("settings.adminMgLimitHint")}
                      className={styles.limitValBtn}
                      onClick={() => openLimits(kind)}
                    >
                      {rub(cents)}
                    </button>
                    <button
                      type="button"
                      aria-label="›"
                      className={cn(styles.limitArrow, styles.limitArrowRight)}
                      disabled={busy}
                      onClick={() => void stepLimitSave(kind, 1)}
                    >
                      <Icon name="chevDown" size={18} />
                    </button>
                  </span>
                </div>
              );
            }
            const label = t(item.labelKey);
            return (
            <button
              key={item.id}
              type="button"
              className={styles.mgAction}
              onClick={() => {
                if (item.id === "mindep") openLimits("dep");
                else if (item.id === "minwithdraw") openLimits("withdraw");
                else if (item.id === "ban") setBanConfirm(true);
                else if (item.id === "unban") void onToggleBan(false);
                else if (item.id === "notify") openNotify();
                else setStub(label);
              }}
            >
              <span className={styles.mgActionIcon} aria-hidden="true">
                <Icon name={item.icon} size={18} />
              </span>
              {label}
              <span className={styles.mgActionChev} aria-hidden="true">
                <Icon name="arrowRight" size={16} />
              </span>
            </button>
            );
          })}
        </div>
        {stub ? (
          <p className={styles.empty}>
            {stub} — {t("settings.soonT")}
          </p>
        ) : null}
        {limitKind ? (
          <Modal onClose={() => setLimitKind(null)} label="Закрыть">
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {limitKind === "dep" ? t("settings.adminMgMinDep") : t("settings.adminMgMinWithdraw")}
            </h3>
            <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>
              {t("settings.adminMgLimitHint")}
            </p>
            <div style={{ marginTop: 16 }}>
              <Input
                value={limitInput}
                onChange={(e) => {
                  setLimitInput(e.target.value);
                  setLimitErr(null);
                }}
                placeholder="0"
                inputMode="decimal"
                autoFocus
              />
            </div>
            {limitErr ? (
              <p className={styles.promoError} role="alert">
                {limitErr}
              </p>
            ) : null}
            <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
              <Button variant="ghost" onClick={() => setLimitKind(null)}>
                Отмена
              </Button>
              <Button variant="primary" onClick={() => void onSaveLimits()} disabled={limitSaving}>
                {t("settings.saveBtn")}
              </Button>
            </div>
          </Modal>
        ) : null}
        {banConfirm && client && !client.banned ? (
          <Modal onClose={() => setBanConfirm(false)} label="Закрыть">
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
              {t("settings.adminMgBanTitle")}
            </h3>
            <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>
              {t("settings.adminMgBanDesc")}
            </p>
            <div style={{ display: "flex", gap: 14, marginTop: 20, justifyContent: "flex-end" }}>
              <button type="button" className={styles.ghostPill} onClick={() => setBanConfirm(false)}>
                Отмена
              </button>
              <button
                type="button"
                className={styles.dangerBtn}
                onClick={() => void onToggleBan(true)}
                disabled={banBusy}
              >
                {t("settings.adminMgBan")}
              </button>
            </div>
          </Modal>
        ) : null}
        {notifyOpen ? (
          <Modal onClose={() => setNotifyOpen(false)} label="Закрыть">
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
              {t("settings.adminNotifyStep", { n: notifySent ? 3 : notifyStep })}
            </p>
            {notifySent ? (
              <>
                <h3 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>
                  {t("settings.adminNotifySent")}
                </h3>
                <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
                  <Button variant="primary" onClick={() => setNotifyOpen(false)}>
                    {t("settings.adminMgBack")}
                  </Button>
                </div>
              </>
            ) : notifyStep === 1 ? (
              <>
                <h3 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>
                  {t("settings.adminNotifySeverityT")}
                </h3>
                <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>
                  {t("settings.adminNotifySeverityD")}
                </p>
                <div className={styles.mgActionsGrid} style={{ marginTop: 16 }}>
                  {NOTIFY_SEVERITIES.map((sev) => (
                    <button
                      key={sev.id}
                      type="button"
                      aria-pressed={notifySev === sev.id}
                      className={cn(styles.mgAction, styles.sevBtn)}
                      style={notifySev === sev.id ? { borderColor: "var(--accent)" } : undefined}
                      onClick={() => setNotifySev(sev.id)}
                    >
                      <span className={styles.mgActionIcon} aria-hidden="true">
                        <Icon name={sev.icon} size={18} />
                      </span>
                      {t(sev.labelKey)}
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
                  <Button variant="ghost" onClick={() => setNotifyOpen(false)}>
                    Отмена
                  </Button>
                  <Button variant="primary" onClick={() => setNotifyStep(2)}>
                    {t("settings.adminNotifyNext")}
                  </Button>
                </div>
              </>
            ) : notifyStep === 2 ? (
              <>
                <h3 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>
                  {t("settings.adminNotifyTitlePh")}
                </h3>
                <div style={{ marginTop: 16 }}>
                  <Input
                    value={notifyTitle}
                    onChange={(e) => setNotifyTitle(e.target.value)}
                    placeholder={t("settings.adminNotifyTitlePh")}
                    maxLength={NOTIFY_TITLE_MAX}
                    autoFocus
                  />
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--muted)" }}>
                    {notifyTitle.length}/{NOTIFY_TITLE_MAX}
                  </p>
                </div>
                {notifyErr ? (
                  <p className={styles.promoError} role="alert">
                    {notifyErr}
                  </p>
                ) : null}
                <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
                  <Button variant="ghost" onClick={() => setNotifyStep(1)}>
                    {t("settings.adminMgBack")}
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      if (notifyTitle.trim().length === 0) setNotifyErr(t("settings.adminSaveErr"));
                      else {
                        setNotifyErr(null);
                        setNotifyStep(3);
                      }
                    }}
                  >
                    {t("settings.adminNotifyNext")}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h3 style={{ margin: "8px 0 0", fontSize: 18, fontWeight: 700 }}>
                  {t("settings.adminNotifyBodyPh")}
                </h3>
                <div style={{ marginTop: 16 }}>
                  <textarea
                    className={s.pfTextarea}
                    value={notifyBody}
                    onChange={(e) => {
                      setNotifyBody(e.target.value);
                      setNotifyErr(null);
                    }}
                    placeholder={t("settings.adminNotifyBodyPh")}
                    maxLength={NOTIFY_BODY_MAX}
                    rows={4}
                    autoFocus
                  />
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--muted)" }}>
                    {notifyBody.length}/{NOTIFY_BODY_MAX} · {t("settings.adminNotifyAuto")}
                  </p>
                </div>
                {notifyErr ? (
                  <p className={styles.promoError} role="alert">
                    {notifyErr}
                  </p>
                ) : null}
                <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
                  <Button variant="ghost" onClick={() => setNotifyStep(2)}>
                    {t("settings.adminMgBack")}
                  </Button>
                  <Button variant="primary" onClick={() => void sendNotify()} disabled={notifyBusy}>
                    {t("settings.adminNotifySend")}
                  </Button>
                </div>
              </>
            )}
          </Modal>
        ) : null}
      </div>
    </div>
  );
}
