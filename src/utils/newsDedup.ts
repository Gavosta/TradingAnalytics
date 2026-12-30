import type { NewsItem } from '../types';

const FR_STOP_WORDS = new Set([
  'le', 'la', 'les', 'des', 'une', 'sur', 'pour', 'par', 'avec', 'dans', 'plus',
  'son', 'ses', 'aux', 'est', 'sont', 'qui', 'que', 'mais', 'pas', 'chez',
  'apres', 'avant', 'entre', 'vers', 'cette', 'ces', 'tout', 'tous', 'leur',
  'aujourd', 'hui', 'marche', 'marches', 'bourse', 'hausse', 'baisse', 'action',
]);

const GENERIC_WORDS = new Set([
  'les', 'des', 'une', 'sur', 'pour', 'par', 'avec', 'dans', 'plus', 'son', 'ses',
  'aux', 'est', 'sont', 'qui', 'que', 'mais', 'pas', 'chez', 'apres', 'avant',
  'entre', 'vers', 'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into',
  'over', 'after', 'amid', 'what', 'here', 'today', 'news',
]);

export function inferItemLang(item: Pick<NewsItem, 'lang' | 'title' | 'source' | 'url'>): 'fr' | 'en' {
  if (item.lang === 'fr' || item.lang === 'en') return item.lang;
  const src = `${item.source || ''} ${item.url || ''}`.toLowerCase();
  if (
    /\bfr\b|france|le monde|le figaro|bfm|les echos|la presse|radio-canada|tva argent|cryptoast|journal du coin|la libre|zonebourse|boursorama|\.fr\/|\.ca\/|hl=fr/.test(
      src
    )
  ) {
    return 'fr';
  }
  const title = String(item.title || '');
  if (/[àâäéèêëîïôöùûüÿçœ«»]/i.test(title)) return 'fr';
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/);
  let frHits = 0;
  for (const w of words) {
    if (FR_STOP_WORDS.has(w)) frHits++;
  }
  return frHits >= 2 ? 'fr' : 'en';
}

export function getNewsCanonicalTitleKey(title: string): string {
  return String(title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 42);
}

export function getNewsCanonicalImageKey(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    if (!host || !path || path.length < 12) return '';
    // Ignore tiny/shared placeholder filenames
    if (/(default|placeholder|logo|avatar|1x1|favicon)/i.test(path)) return '';
    return `img:${host}${path}`;
  } catch {
    return '';
  }
}

export function getNewsCanonicalSlugKey(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host.includes('news.google.')) return '';
    const segments = parsed.pathname
      .split('/')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const last = segments[segments.length - 1] || '';
    // Require a meaningful hyphenated article slug so generic URLs never collide
    if (last.length >= 18 && (last.match(/-/g) || []).length >= 2) {
      return `slug:${last.replace(/\.(html?|php|aspx)$/i, '')}`;
    }
    return '';
  } catch {
    return '';
  }
}

function getTitleTokens(title: string): Set<string> {
  const words = String(title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
  return new Set(words);
}

function areTokensNearDuplicate(a: Set<string>, b: Set<string>): boolean {
  const minLen = Math.min(a.size, b.size);
  if (minLen < 4) return false;
  let overlap = 0;
  a.forEach((tok) => {
    if (b.has(tok)) overlap++;
  });
  return overlap / minLen >= 0.78;
}

/**
 * Deduplicates news items across titles, cover images, URL slugs, and near-duplicate headlines.
 * When two entries refer to the same story (including FR vs EN editions like Cointelegraph FR & EN),
 * keeps the copy matching `preferredLang`, preserving a valid cover image if available.
 */
export function deduplicateNewsWithLanguagePriority<T extends NewsItem>(
  items: T[],
  preferredLang: 'fr' | 'en',
  getTimestampMs: (item: T) => number
): T[] {
  interface KeptEntry {
    item: T;
    lang: 'fr' | 'en';
    ts: number;
    keys: string[];
    tokens: Set<string>;
  }

  const kept: KeptEntry[] = [];
  const keyToIndex = new Map<string, number>();

  const registerKeys = (idx: number, keys: string[]) => {
    for (const k of keys) {
      if (k && !keyToIndex.has(k)) {
        keyToIndex.set(k, idx);
      }
    }
  };

  for (const item of items) {
    const titleKey = getNewsCanonicalTitleKey(item.title);
    if (!titleKey) continue;
    const imgKey = getNewsCanonicalImageKey(item.banner_image);
    const slugKey = getNewsCanonicalSlugKey(item.url);
    const keys = [`t:${titleKey}`, imgKey, slugKey].filter(Boolean);
    const lang = inferItemLang(item);
    const ts = getTimestampMs(item);
    const tokens = getTitleTokens(item.title);

    let matchIdx: number | undefined;
    for (const k of keys) {
      const idx = keyToIndex.get(k);
      if (idx !== undefined) {
        matchIdx = idx;
        break;
      }
    }

    if (matchIdx === undefined && tokens.size >= 4) {
      for (let i = 0; i < kept.length; i++) {
        if (kept[i].lang === lang && areTokensNearDuplicate(tokens, kept[i].tokens)) {
          matchIdx = i;
          break;
        }
      }
    }

    if (matchIdx === undefined) {
      const idx = kept.length;
      kept.push({ item: { ...item, lang }, lang, ts, keys, tokens });
      registerKeys(idx, keys);
      continue;
    }

    const existing = kept[matchIdx];
    const candPref = lang === preferredLang;
    const existPref = existing.lang === preferredLang;
    const timeDiff = ts - existing.ts;

    const shouldReplace =
      (candPref && !existPref) ||
      (candPref === existPref &&
        (timeDiff > 5 * 60_000 ||
          (Math.abs(timeDiff) <= 5 * 60_000 && !existing.item.banner_image && Boolean(item.banner_image))));

    if (shouldReplace) {
      const mergedItem = {
        ...item,
        lang,
        banner_image: item.banner_image || existing.item.banner_image,
      };
      const mergedKeys = Array.from(new Set([...existing.keys, ...keys]));
      kept[matchIdx] = { item: mergedItem, lang, ts, keys: mergedKeys, tokens };
      registerKeys(matchIdx, mergedKeys);
    } else {
      if (!existing.item.banner_image && item.banner_image) {
        existing.item = { ...existing.item, banner_image: item.banner_image };
      }
      const mergedKeys = Array.from(new Set([...existing.keys, ...keys]));
      existing.keys = mergedKeys;
      registerKeys(matchIdx, mergedKeys);
    }
  }

  return kept.map((entry) => entry.item);
}
