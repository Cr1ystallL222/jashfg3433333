/**
 * Форма входа (`/login`): Google-кнопка + «Логин или Email» + пароль.
 *
 * - Клиентская живая валидация формата (пустое — не ошибка).
 * - Submit → POST /api/auth/login. Ошибка сервера — общий баннер
 *   (текст по коду через auth-errors.ts, на текущем языке).
 * - Успех → обновить сессию (`useSession`) и уйти на главную.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/shared/ui/Input";
import { Button } from "@/shared/ui/Button";
import { Icon } from "@/shared/ui/Icon";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { isValidIdentifier } from "@/shared/lib/validators";
import { useSession } from "./useSession";
import { authErrorText } from "./auth-errors";
import { GoogleButton } from "./GoogleButton";
import { AuthDivider } from "./AuthDivider";
import { Field } from "./Field";
import styles from "./AuthForms.module.css";

export function LoginForm() {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, refresh } = useSession();
  const [ident, setIdent] = useState("");
  const [pass, setPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // уже залогинен (Google успел) — не показываем форму, уводим на /
  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [user, loading, router]);

  // чистим ?google=failed из адреса если уже залогинен
  useEffect(() => {
    if (!loading && user && searchParams.get("google") === "failed") {
      router.replace("/");
    }
  }, [user, loading, searchParams, router]);

  if (!loading && user) return null;

  // Живая валидация формата: пустое поле — не ошибка, неверное — подсказка
  const identError = ident.trim() === "" || isValidIdentifier(ident) ? null : t("auth.loginInvalid");
  const canSubmit = isValidIdentifier(ident) && pass.length >= 6 && !busy;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBanner(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: ident.trim(), password: pass }),
      });
      const data = (await res.json()) as { ok: boolean; code?: string };
      if (data.ok) {
        await refresh(); // подтянуть юзера в шапку/шторку
        router.push("/");
      } else {
        setBanner(authErrorText(t, data.code ?? "INTERNAL"));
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
        <Field label={t("auth.identifierLabel")} error={identError}>
          <Input value={ident} onChange={(e) => setIdent(e.target.value)} maxLength={64} />
        </Field>

        <Field label={t("auth.passLabel")} hint={t("auth.passHint")}>
          <Input
            type={showPass ? "text" : "password"}
            required
            maxLength={32}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            slotRight={
              <button type="button" onClick={() => setShowPass((v) => !v)} aria-label={t("auth.showPass")}>
                <Icon name={showPass ? "eyeOff" : "eye"} />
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
          {t("auth.loginBtn")} <Icon name="arrowRight" size={16} />
        </Button>
        <p className={styles.switch}>
          {t("auth.noAccount")} <Link href="/register">{t("auth.toRegister")}</Link>
        </p>
      </form>
    </div>
  );
}
