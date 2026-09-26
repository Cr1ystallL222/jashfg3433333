/**
 * Текст кастомного уведомления под язык получателя.
 *
 * Админ пишет по-русски, при отправке кладутся автопереводы (uk/kk/en,
 * см. server/translate.ts). Здесь выбираем версию: UA→uk, KZ→kk, EN→en,
 * RU/мусор/нет версии — оригинал. Чистый модуль (импорт откуда угодно).
 */
"use client";

import type { Lang } from "@/shared/i18n/dictionaries";

interface CustomRow {
  title?: unknown;
  body?: unknown;
  i18n?: unknown;
}

export function localizeCustomText(row: CustomRow, lang: Lang): { title: string; text: string } {
  const title = typeof row.title === "string" && row.title.trim() !== "" ? row.title : "—";
  const text = typeof row.body === "string" ? row.body : "";
  const key = lang === "UA" ? "uk" : lang === "KZ" ? "kk" : lang === "EN" ? "en" : null;
  if (!key || !row.i18n || typeof row.i18n !== "object") return { title, text };
  const loc = (row.i18n as Record<string, unknown>)[key];
  if (!loc || typeof loc !== "object") return { title, text };
  const fields = loc as Record<string, unknown>;
  return {
    title: typeof fields.title === "string" && fields.title.trim() !== "" ? fields.title : title,
    text: typeof fields.body === "string" ? fields.body : text,
  };
}
