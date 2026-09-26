const RU_TO_EN_LAYOUT: Record<string, string> = {
  й: "q", ц: "w", у: "e", к: "r", е: "t", н: "y", г: "u", ш: "i", щ: "o", з: "p", х: "[", ъ: "]",
  ф: "a", ы: "s", в: "d", а: "f", п: "g", р: "h", о: "j", л: "k", д: "l", ж: ";", э: "'",
  я: "z", ч: "x", с: "c", м: "v", и: "b", т: "n", ь: "m", б: ",", ю: ".",
};

const RU_TO_EN_TRANSLIT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

function mapChars(s: string, map: Record<string, string>): string {
  let out = "";
  for (const ch of s) out += map[ch] ?? ch;
  return out;
}

export function queryVariants(raw: string): string[] {
  const base = raw.toLowerCase().trim().replace(/\s+/g, " ");
  if (!base) return [""];
  const variants = new Set<string>();
  variants.add(base);
  if (/[а-яё]/i.test(base)) {
    variants.add(mapChars(base, RU_TO_EN_TRANSLIT));
    variants.add(mapChars(base, RU_TO_EN_LAYOUT));
  }
  return [...variants];
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function maxDistance(len: number): number {
  if (len <= 3) return 1;
  if (len <= 5) return 2;
  if (len <= 6) return 3;
  return 4;
}

function scoreVariant(q: string, target: string): number {
  if (!q) return 1;
  const t = target.toLowerCase();
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - t.length;
  if (t.includes(q)) return 600 - t.indexOf(q);

  const dist = levenshtein(q, t);
  if (dist > maxDistance(q.length)) return -1;
  return 300 - dist * 20 - Math.abs(t.length - q.length);
}

export function fuzzyMatch(query: string, texts: string[]): number {
  const variants = queryVariants(query);
  if (variants.length === 1 && variants[0] === "") return 1;
  let best = -1;
  for (const v of variants) {
    for (const text of texts) {
      best = Math.max(best, scoreVariant(v, text));
    }
  }
  return best;
}

export function filterByFuzzy<T>(items: T[], query: string, getTexts: (item: T) => string[]): T[] {
  if (!query.trim()) return items;
  const scored: Array<{ item: T; score: number }> = [];
  for (const item of items) {
    const score = fuzzyMatch(query, getTexts(item));
    if (score >= 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}
