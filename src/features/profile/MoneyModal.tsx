/**
 * Модалка пополнения/вывода (одна на оба действия, режим пропсом).
 *
 * - Сумма вводится в долларах (текстовый инпут с decimal-режимом —
 *   `type="number"` даёт кривые стрелки и запятые в разных локалях,
 *   поэтому парсим сами, запятая тоже принимается).
 * - Клиентская проверка (>0) + серверная (потолок, достаточность).
 *   Ошибка сервера — под полем, текст по коду (profile-errors.ts).
 * - Успех → `onDone(balanceCents)`: родитель обновляет баланс и ленту.
 */
"use client";

import { useState } from "react";
import { Modal } from "@/shared/ui/Modal";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { profileErrorText } from "./profile-errors";
import styles from "./MoneyModal.module.css";

export function MoneyModal({
  mode,
  onClose,
  onDone,
}: {
  mode: "deposit" | "withdraw";
  onClose: () => void;
  onDone: (balanceCents: number) => void;
}) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title = mode === "deposit" ? t("profile.deposit") : t("profile.withdraw");

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/profile/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        code?: string;
        balanceCents?: number;
      };
      if (data.ok && typeof data.balanceCents === "number") {
        onDone(data.balanceCents);
        onClose();
      } else {
        setError(profileErrorText(t, data.code ?? "INTERNAL"));
      }
    } catch {
      setError(profileErrorText(t, "INTERNAL"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose}>
      <h2 className={styles.title}>{title}</h2>
      <form className={styles.form} onSubmit={onSubmit}>
        <label className={styles.field}>
          <span className={styles.label}>{t("profile.amountLabel")}</span>
          <Input
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null); // правит сумму — гасим старую ошибку
            }}
            placeholder="0.00"
            inputMode="decimal"
            autoFocus
          />
        </label>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.row}>
          <Button type="button" variant="ghost" fullWidth onClick={onClose}>
            {t("profile.cancel")}
          </Button>
          <Button type="submit" fullWidth disabled={busy}>
            {title} <Icon name="arrowRight" size={16} />
          </Button>
        </div>
      </form>
    </Modal>
  );
}
