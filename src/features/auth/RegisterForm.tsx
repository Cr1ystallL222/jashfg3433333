/**
 * Форма регистрации (`/register`): Google-кнопка + Email (необязательно) +
 * Логин + Пароль + подтверждение.
 *
 * - Живая клиентская валидация + серверные ошибки под полями:
 *   ответ `{ code, field }` маппится в текст (auth-errors.ts) и кладётся
 *   под нужное поле; без поля — в общий баннер. Серверная ошибка поля
 *   гаснет при первом же изменении этого поля.
 * - Сила пароля: 4 сегмента, подписи из словарей.
 * - Успех → обновить сессию и уйти на главную (юзер сразу залогинен).
 */
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { checkPasswordStrength } from "@/shared/lib/password-strength";
import { isValidLogin, isValidOptionalEmail } from "@/shared/lib/validators";
import { useSession } from "./useSession";
import { authErrorText } from "./auth-errors";
import { GoogleButton } from "./GoogleButton";
import { AuthDivider } from "./AuthDivider";
import { Field } from "./Field";
import styles from "./AuthForms.module.css";

export function RegisterForm() {
  const { t, dict } = useLanguage();
  const router = useRouter();
  const { refresh } = useSession();
  const [email, setEmail] = useState("");
  const [login, setLogin] = useState("");
  const [pass1, setPass1] = useState("");
  const [pass2, setPass2] = useState("");
  const [showP1, setShowP1] = useState(false);
  const [showP2, setShowP2] = useState(false);
  // Серверные ошибки по полям (гаснут при редактировании поля)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Клиентские подсказки (пустое — не ошибка) + серверные поверх
  const emailError =
    serverErrors.email ??
    (email.trim() === "" || isValidOptionalEmail(email) ? null : t("auth.emailInvalid"));
  const loginError =
    serverErrors.login ??
    (login.trim() === "" || isValidLogin(login) ? null : t("auth.loginInvalid"));
  const mismatch = pass2.length > 0 && pass1 !== pass2;

  const strength = useMemo(() => checkPasswordStrength(pass1), [pass1]);

  const canSubmit =
    !busy &&
    isValidLogin(login) &&
    isValidOptionalEmail(email) &&
    pass1.length >= 6 &&
    !mismatch &&
    pass2.length > 0;

  /** Редактирование поля гасит его серверную ошибку (юзер уже исправляет) */
  const clearServerError = (field: string) =>
    setServerErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBanner(null);
    setServerErrors({});
    setBusy(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: login.trim(),
          email: email.trim(),
          password: pass1,
          confirm: pass2,
        }),
      });
      const data = (await res.json()) as { ok: boolean; code?: string; field?: string };
      if (data.ok) {
        await refresh();
        router.push("/");
      } else {
        const msg = authErrorText(t, data.code ?? "INTERNAL");
        if (data.field) {
          setServerErrors({ [data.field]: msg });
        } else {
          setBanner(msg);
        }
      }
    } catch {
      setBanner(authErrorText(t, "INTERNAL"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <GoogleButton />
      <AuthDivider />
      <form className={styles.form} onSubmit={onSubmit}>
        <Field label={t("auth.emailLabel")} hint={t("auth.emailHint")} error={emailError}>
          <Input
            type="email"
            maxLength={64}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearServerError("email");
            }}
          />
        </Field>

        <Field label={t("auth.loginLabel")} hint={t("auth.loginHint")} error={loginError}>
          <Input
            value={login}
            onChange={(e) => {
              setLogin(e.target.value);
              clearServerError("login");
            }}
            maxLength={30}
          />
        </Field>

        <div>
          <Field label={t("auth.passLabel")} hint={t("auth.passHint")} error={serverErrors.password}>
            <Input
              type={showP1 ? "text" : "password"}
              required
              maxLength={32}
              value={pass1}
              onChange={(e) => {
                setPass1(e.target.value);
                clearServerError("password");
              }}
              slotRight={
                <button type="button" onClick={() => setShowP1((v) => !v)} aria-label={t("auth.showPass")}>
                  <Icon name={showP1 ? "eyeOff" : "eye"} />
                </button>
              }
            />
          </Field>
          {pass1 && (
            <div className={styles.strength}>
              <div className={styles.bars}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    style={{ background: i < strength.level ? strength.color : "var(--surface-2)" }}
                  />
                ))}
              </div>
              <span style={{ color: strength.color }}>{dict.auth.strength[strength.level]}</span>
            </div>
          )}
        </div>

        <Field
          label={t("auth.passRepeatLabel")}
          error={serverErrors.confirm ?? (mismatch ? t("auth.mismatch") : null)}
        >
          <Input
            type={showP2 ? "text" : "password"}
            required
            maxLength={32}
            value={pass2}
            onChange={(e) => {
              setPass2(e.target.value);
              clearServerError("confirm");
            }}
            slotRight={
              <button type="button" onClick={() => setShowP2((v) => !v)} aria-label={t("auth.showPass")}>
                <Icon name={showP2 ? "eyeOff" : "eye"} />
              </button>
            }
          />
        </Field>

        {banner ? (
          <p className={styles.fieldError} role="alert" style={{ textAlign: "center" }}>
            {banner}
          </p>
        ) : null}

        <Button type="submit" fullWidth disabled={!canSubmit}>
          {t("auth.registerBtn")} <Icon name="arrowRight" size={16} />
        </Button>
        <p className={styles.switch}>
          {t("auth.hasAccount")} <Link href="/login">{t("auth.toLogin")}</Link>
        </p>
      </form>
    </div>
  );
}
