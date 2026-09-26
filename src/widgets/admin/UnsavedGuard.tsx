/**
 * Сторож несохранённого в админке: не даёт тихо потерять правки.
 *
 * Ловит три пути ухода (кнопка «назад» браузера — нет, её перехватить
 * нельзя, это ограничение веба, а не баг):
 * 1. Перезагрузка/закрытие вкладки — нативный beforeunload
 *    (текст в нём рисует сам браузер, наш игнорирует — тут ничего не поделать).
 * 2. Клики по внутренним ссылкам (сайдбар, шторка, футер) — capture
 *    на document: грязно → красивая модалка вместо уродливого confirm().
 * 3. Переключение разделов админки — в switchSection (AdminScreen),
 *    через тот же requestConfirm.
 *
 * Работает только если тумблер включён (стор dirty) и есть грязь.
 * Модалка подтверждения живёт здесь же (один инстанс на админку).
 */
"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Modal } from "@/shared/ui/Modal";
import { useLanguage } from "@/shared/i18n/LanguageProvider";
import { consumeBypass, bypassConfirmOnce, isBlocked, requestConfirm, resolveConfirm, snapshotDirty, subscribeDirty, INITIAL_DIRTY } from "./dirty";
import styles from "./AdminScreen.module.css";

export function UnsavedGuard() {
  const { t } = useLanguage();
  // Третий аргумент — снапшот для SSR (без него серверный рендер падает)
  const snap = useSyncExternalStore(subscribeDirty, snapshotDirty, () => INITIAL_DIRTY);
  const blocked = snap.guard && Object.values(snap.dirty).some(Boolean);
  // Текст модалки свежий всегда (без него в замыканиях — старый язык)
  const textRef = useRef({ title: "", desc: "", leave: "" });
  textRef.current = {
    title: t("settings.adminGuardTitle"),
    desc: t("settings.adminGuardMsg"),
    leave: t("settings.adminGuardLeave"),
  };

  useEffect(() => {
    if (!blocked) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      // preventDefault = браузер сам спросит (свой текст, наш нельзя)
      e.preventDefault();
    };
    // F5 / Ctrl+R / Cmd+R перехватываем сами: вместо нативного окна —
    // наша красивая модалка, подтверждение в ней реально перезагружает.
    // Кнопку перезагрузки в тулбаре и крестик вкладки перехватить нельзя
    // (защита браузера от фишинга) — там останется системный текст.
    const onKeyDown = (e: KeyboardEvent) => {
      const isF5 = e.key === "F5";
      const isReload =
        (e.ctrlKey || e.metaKey) && (e.code === "KeyR" || e.key.toLowerCase() === "r");
      if (!isF5 && !isReload) return;
      e.preventDefault();
      e.stopPropagation();
      requestConfirm(() => window.location.reload());
    };
    const onClickCapture = (e: MouseEvent) => {
      if (consumeBypass()) return;
      const el = e.target as HTMLElement | null;
      const anchor = el?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";
      // Только внутренние переходы без модификаторов (новую вкладку не трогаем)
      if (!href.startsWith("/") || href.startsWith("//")) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (anchor.target === "_blank") return;
      e.preventDefault();
      e.stopPropagation();
      requestConfirm(() => {
        bypassConfirmOnce();
        anchor.click();
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClickCapture, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [blocked]);

  if (!snap.confirmOpen) return null;
  const text = textRef.current;
  return (
    <Modal onClose={() => resolveConfirm(false)} label="Закрыть">
      <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{text.title}</h3>
      <p style={{ margin: "10px 0 0", color: "var(--muted)", fontSize: 14 }}>{text.desc}</p>
      <div style={{ display: "flex", gap: 14, marginTop: 20, justifyContent: "flex-end" }}>
        <button type="button" className={styles.ghostPill} onClick={() => resolveConfirm(false)}>
          Отмена
        </button>
        <button type="button" className={styles.dangerBtn} onClick={() => resolveConfirm(true)}>
          {text.leave}
        </button>
      </div>
    </Modal>
  );
}
