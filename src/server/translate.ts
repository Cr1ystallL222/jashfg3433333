/**
 * Автоперевод админских уведомлений (RU → UA/KZ/EN).
 *
 * ЗАЧЕМ: админ пишет по-русски, а получатель с английским должен увидеть
 * "Hello", а не "Привет". Переводим ОДИН раз при отправке и кладём версии
 * рядом в строку (notifications.i18n) — чтение потом бесплатное и мгновенное.
 *
 * ДВИЖОК: публичный Google GTX без ключа (как у всех мелких проектов).
 * Best-effort: таймаут 4с на текст, провал = null (уйдёт оригинал везде).
 * Лимитов/quot у GTX нет внятных, вызовы редкие (ручная отправка) — ок.
 *
 * ЭВРИСТИКА: без кириллицы (укр/каз буквы включены) — не переводим вообще
 * (админ уже пишет на общем/английском, перевод через русский только испортит).
 */
import "server-only";

/** Целевые языки уведомлений (коды Google Translate) */
const TARGETS = [
  { key: "uk", tl: "uk" },
  { key: "kk", tl: "kk" },
  { key: "en", tl: "en" },
] as const;

export type NotifyLocaleKey = (typeof TARGETS)[number]["key"];

export interface NotifyTextPair {
  title: string;
  body: string;
}

export type NotifyI18n = Partial<Record<NotifyLocaleKey, NotifyTextPair>>;

/** Кириллица (ru + uk + kk специфичные буквы) — признак «писали по-нашему» */
const CYRILLIC_RE = /[а-яёіїєґәғқңөұүһі]/i;

/** Один текст через GTX. Не вышло — null (не ошибка). */
async function translateOne(text: string, tl: string): Promise<string | null> {
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ru&tl=${tl}&dt=t` +
      `&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const out = (data[0] as unknown[])
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
      .join("")
      .trim();
    return out !== "" ? out : null;
  } catch {
    return null;
  }
}

/**
 * Заголовок+тело во все языки параллельно. Пустой объект = оставить оригинал.
 * Никогда не бросает (всё best-effort внутри).
 */
export async function translateNotify(title: string, body: string): Promise<NotifyI18n> {
  try {
    if (!CYRILLIC_RE.test(`${title} ${body}`)) return {};
    const out: NotifyI18n = {};
    await Promise.all(
      TARGETS.map(async ({ key, tl }) => {
        const [tt, tb] = await Promise.all([translateOne(title, tl), translateOne(body, tl)]);
        if (tt || tb) out[key] = { title: tt ?? title, body: tb ?? body };
      }),
    );
    return out;
  } catch {
    return {};
  }
}
