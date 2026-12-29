import { Capacitor } from '@capacitor/core';
import { LocalNotifications, ScheduleOptions } from '@capacitor/local-notifications';
import type { MacroEvent } from '../components/EconomicDataSection';
import type { Asset, NewsItem } from '../types';

export interface NotificationPrefs {
  enabled: boolean;
  macroEnabled: boolean;
  macroLeadMinutes: 5 | 15 | 30 | 60;
  newsEnabled: boolean;
}

const PREFS_KEY = 'trading_app_notif_prefs_v1';
const NOTIFIED_NEWS_KEY = 'trading_app_notified_news_v2';
const LEGACY_NOTIFIED_NEWS_KEY = 'trading_app_notified_news_ids_v1';
const CHANNEL_MACRO_ID = 'macro_alerts';
const CHANNEL_NEWS_ID = 'news_alerts';

const MACRO_ID_BASE = 10000;
const MACRO_ID_MAX = 10060;
const NEWS_ID_BASE = 20000;
const NEWS_ID_SPAN = 4999;
const TEST_ID = 99999;

const SEEN_TTL_MS = 7 * 24 * 3600_000; // Remember seen articles for 7 days
const SEEN_MAX_ENTRIES = 1200;
const NEWS_MAX_AGE_FOR_ALERT_MS = 6 * 3600_000; // Never fire live alerts for articles older than 6h

let channelsReady = false;
let isSyncingNews = false;
let lastMacroScheduleSignature = '';
let macroSyncInFlight: Promise<number> | null = null;
const memorySeenNewsMap = new Map<string, number>();
let memorySeenLoaded = false;
const memoryRecentSentTokens: Array<{ tokens: Set<string>; sentAt: number }> = [];

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  macroEnabled: true,
  macroLeadMinutes: 15,
  newsEnabled: true,
};

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw);
    const lead = Number(parsed?.macroLeadMinutes);
    const validLead: 5 | 15 | 30 | 60 =
      lead === 5 || lead === 15 || lead === 30 || lead === 60 ? lead : 15;
    return {
      enabled: Boolean(parsed?.enabled),
      macroEnabled: parsed?.macroEnabled !== false,
      macroLeadMinutes: validLead,
      newsEnabled: parsed?.newsEnabled !== false,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function canonicalTitleKey(rawTitle: string): string {
  const cleaned = String(rawTitle || '')
    .replace(/\s+[–—-]\s+[^–—-]{2,35}$/, '') // strip trailing publisher suffix
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return cleaned.slice(0, 80);
}

function canonicalUrlKey(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl.trim());
    // Google News RSS redirect URLs vary per feed even for the same article
    if (parsed.hostname.includes('news.google.')) return '';
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, '').toLowerCase();
    if (!host || !path) return '';
    return `url:${host}${path}`;
  } catch {
    return '';
  }
}

function tokenizeTitle(rawTitle: string): Set<string> {
  const stop = new Set([
    'les', 'des', 'une', 'sur', 'pour', 'par', 'avec', 'dans', 'plus', 'son', 'ses', 'aux',
    'est', 'sont', 'qui', 'que', 'mais', 'pas', 'chez', 'apres', 'avant', 'entre', 'vers',
    'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after', 'amid',
  ]);
  const tokens = canonicalTitleKey(rawTitle)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
  return new Set(tokens);
}

function isNearDuplicateTokens(candidate: Set<string>, now: number): boolean {
  if (candidate.size < 4) return false;
  for (let i = memoryRecentSentTokens.length - 1; i >= 0; i--) {
    const entry = memoryRecentSentTokens[i];
    if (now - entry.sentAt > 48 * 3600_000) {
      memoryRecentSentTokens.splice(i, 1);
      continue;
    }
    const minLen = Math.min(candidate.size, entry.tokens.size);
    if (minLen < 4) continue;
    let overlap = 0;
    candidate.forEach((tok) => {
      if (entry.tokens.has(tok)) overlap++;
    });
    if (overlap / minLen >= 0.78) return true;
  }
  return false;
}

function getItemDedupKeys(item: NewsItem): { titleKey: string; allKeys: string[] } {
  const titleKey = canonicalTitleKey(item.title);
  const urlKey = canonicalUrlKey(item.url);
  const allKeys: string[] = [];
  if (titleKey) allKeys.push(`t:${titleKey}`);
  if (urlKey) allKeys.push(urlKey);
  if (item.id && typeof item.id === 'string') allKeys.push(`id:${item.id}`);
  return { titleKey, allKeys };
}

function loadSeenNewsMap(): { map: Map<string, number>; isFirstRun: boolean } {
  if (memorySeenLoaded) {
    return { map: memorySeenNewsMap, isFirstRun: false };
  }
  const now = Date.now();
  let hadSavedData = false;
  try {
    const rawV2 = localStorage.getItem(NOTIFIED_NEWS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object') {
        hadSavedData = true;
        Object.entries(parsed).forEach(([k, v]) => {
          const ts = Number(v);
          if (typeof k === 'string' && Number.isFinite(ts) && now - ts < SEEN_TTL_MS) {
            memorySeenNewsMap.set(k, ts);
          }
        });
      }
    }
    // Migrate legacy v1 IDs silently so existing users don't get re-notified on upgrade
    const rawV1 = localStorage.getItem(LEGACY_NOTIFIED_NEWS_KEY);
    if (rawV1) {
      const arr = JSON.parse(rawV1);
      if (Array.isArray(arr) && arr.length > 0) {
        hadSavedData = true;
        arr.forEach((v) => {
          if (typeof v === 'string' && v.trim()) {
            const k = v.startsWith('t:') || v.startsWith('url:') || v.startsWith('id:') ? v : `id:${v}`;
            if (!memorySeenNewsMap.has(k)) memorySeenNewsMap.set(k, now);
          }
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  memorySeenLoaded = true;
  return { map: memorySeenNewsMap, isFirstRun: !hadSavedData };
}

function saveSeenNewsMap(map: Map<string, number>): void {
  const now = Date.now();
  const entries = Array.from(map.entries())
    .filter(([, ts]) => now - ts < SEEN_TTL_MS)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SEEN_MAX_ENTRIES);

  map.clear();
  const obj: Record<string, number> = {};
  for (const [k, ts] of entries) {
    map.set(k, ts);
    obj[k] = ts;
  }
  try {
    localStorage.setItem(NOTIFIED_NEWS_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage errors
  }
}

export async function ensureNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform() || channelsReady) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_MACRO_ID,
      name: 'Annonces Macro',
      description: 'Alertes avant les annonces économiques selon les impacts et devises choisis.',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
    await LocalNotifications.createChannel({
      id: CHANNEL_NEWS_ID,
      name: 'Actualités Favoris',
      description: 'Alertes en direct pour les actualités liées à vos actifs favoris.',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    channelsReady = true;
  } catch (err) {
    console.warn('Notification channels setup notice:', err);
  }
}

export async function checkNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
  return 'denied';
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannels();
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted';
    } catch {
      return false;
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

function parseEventTimestampMs(evt: MacroEvent): number | null {
  if (typeof evt.timestampMs === 'number' && Number.isFinite(evt.timestampMs) && evt.timestampMs > 0) {
    return evt.timestampMs;
  }
  if (!evt.date || !/^\d{4}-\d{2}-\d{2}$/.test(evt.date)) return null;
  const timeMatch = (evt.time || '').match(/^(\d{1,2}):(\d{2})/);
  const hh = timeMatch ? timeMatch[1].padStart(2, '0') : '00';
  const mm = timeMatch ? timeMatch[2] : '00';
  const parsed = Date.parse(`${evt.date}T${hh}:${mm}:00Z`);
  return Number.isNaN(parsed) ? null : parsed;
}

export async function cancelAllMacroNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const ids = Array.from({ length: MACRO_ID_MAX - MACRO_ID_BASE }, (_, i) => ({
      id: MACRO_ID_BASE + i,
    }));
    await LocalNotifications.cancel({ notifications: ids });
  } catch {
    // ignore
  }
}

/**
 * Schedules local Android notifications for upcoming macro events matching the user's
 * selected impacts and currencies. Returns the number of scheduled upcoming alerts.
 */
export async function syncMacroNotifications(
  events: MacroEvent[],
  selectedImpacts: ('FORT' | 'MOYEN' | 'FAIBLE')[],
  selectedCurrencies: string[],
  prefs: NotificationPrefs,
  language: 'fr' | 'en' = 'fr'
): Promise<number> {
  if (macroSyncInFlight) {
    return macroSyncInFlight;
  }

  const run = async (): Promise<number> => {
    if (!prefs.enabled || !prefs.macroEnabled || selectedImpacts.length === 0) {
      if (lastMacroScheduleSignature !== 'empty') {
        await cancelAllMacroNotifications();
        lastMacroScheduleSignature = 'empty';
      }
      return 0;
    }

    const now = Date.now();
    const horizonMs = 14 * 24 * 3600_000;
    const leadMs = prefs.macroLeadMinutes * 60_000;
    const allowAllCurrencies =
      selectedCurrencies.length === 0 || selectedCurrencies.includes('ALL');

    // Deduplicate events by currency + normalized title + rounded minute timestamp
    const deduped = new Map<string, { evt: MacroEvent; triggerAt: number }>();
    for (const evt of events) {
      if (!selectedImpacts.includes(evt.impact)) continue;
      if (!allowAllCurrencies && !selectedCurrencies.includes(evt.currency)) continue;
      const ts = parseEventTimestampMs(evt);
      if (!ts) continue;
      const triggerAt = ts - leadMs;
      if (triggerAt <= now + 15_000 || triggerAt > now + horizonMs) continue;
      const roundedMinute = Math.round(ts / 60_000);
      const evtKey = `${evt.currency}|${canonicalTitleKey(evt.event)}|${roundedMinute}`;
      if (!deduped.has(evtKey)) {
        deduped.set(evtKey, { evt, triggerAt });
      }
    }

    const matching = Array.from(deduped.values())
      .sort((a, b) => a.triggerAt - b.triggerAt)
      .slice(0, MACRO_ID_MAX - MACRO_ID_BASE);

    if (!Capacitor.isNativePlatform()) {
      return matching.length;
    }

    const signature = matching
      .map(({ evt, triggerAt }) => `${evt.currency}|${canonicalTitleKey(evt.event)}|${Math.round(triggerAt / 60_000)}|${prefs.macroLeadMinutes}|${language}`)
      .join('||');

    // Avoid cancelling and re-scheduling identical reminders on every background refresh
    if (signature === lastMacroScheduleSignature) {
      return matching.length;
    }

    try {
      await ensureNotificationChannels();
      await cancelAllMacroNotifications();

      if (matching.length === 0) {
        lastMacroScheduleSignature = signature;
        return 0;
      }

      const notifications: ScheduleOptions['notifications'] = matching.map(({ evt, triggerAt }, idx) => {
        const impactBadge =
          evt.impact === 'FORT' ? '🔴' : evt.impact === 'MOYEN' ? '🟠' : '🟡';
        const title =
          language === 'fr'
            ? `${impactBadge} ${evt.currency} · ${evt.event} (${prefs.macroLeadMinutes} min)`
            : `${impactBadge} ${evt.currency} · ${evt.event} (in ${prefs.macroLeadMinutes}m)`;

        const details: string[] = [];
        if (evt.forecast && evt.forecast !== '-' && evt.forecast !== 'N/D') {
          details.push(`${language === 'fr' ? 'Prév' : 'Fcst'}: ${evt.forecast}`);
        }
        if (evt.previous && evt.previous !== '-' && evt.previous !== 'N/D') {
          details.push(`${language === 'fr' ? 'Préc' : 'Prev'}: ${evt.previous}`);
        }
        const body =
          details.length > 0
            ? `${details.join(' · ')} (${evt.time} UTC)`
            : language === 'fr'
            ? `Annonce ${evt.impact} prévue à ${evt.time} UTC.`
            : `${evt.impact} impact release at ${evt.time} UTC.`;

        return {
          id: MACRO_ID_BASE + idx,
          title,
          body,
          channelId: CHANNEL_MACRO_ID,
          schedule: { at: new Date(triggerAt), allowWhileIdle: true },
          extra: { type: 'macro', eventId: evt.id },
        };
      });

      await LocalNotifications.schedule({ notifications });
      lastMacroScheduleSignature = signature;
      return matching.length;
    } catch (err) {
      console.warn('Macro notifications sync error:', err);
      return 0;
    }
  };

  macroSyncInFlight = run().finally(() => {
    macroSyncInFlight = null;
  });
  return macroSyncInFlight;
}

const SYMBOL_ALIASES: Record<string, string[]> = {
  'XAU/USD': ['gold', 'xau', 'xauusd', 'bullion', 'or ', "l'or", 'once d or'],
  'XAG/USD': [
    'silver',
    'xag',
    'xagusd',
    'argent metal',
    'argent-metal',
    'metal argent',
    'once d argent',
    'onces d argent',
    'lingot d argent',
    'prix de l argent',
    'cours de l argent',
    'marche de l argent',
    'or et argent',
  ],
  'BTC/USD': ['bitcoin', 'btc'],
  'ETH/USD': ['ethereum', 'ether', 'eth'],
  'SOL/USD': ['solana', 'sol'],
  'WTI/USD': ['wti', 'oil', 'crude', 'brent', 'petrole', 'baril', 'opec', 'opep'],
  USOIL: ['wti', 'oil', 'crude', 'brent', 'petrole', 'baril', 'opec', 'opep'],
  'BRENT/USD': ['brent', 'oil', 'crude', 'petrole', 'opec', 'opep'],
  NAS100: ['nasdaq', 'nas100', 'qqq', 'ndx', 'tech stocks'],
  NDX: ['nasdaq', 'ndx', 'nas100', 'qqq'],
  SP500: ['s&p 500', 's&p', 'sp500', 'spx', 'spy'],
  SPX: ['s&p 500', 's&p', 'spx', 'sp500', 'spy'],
  US30: ['dow jones', 'dow', 'us30', 'dji'],
  DJI: ['dow jones', 'dow', 'dji'],
  DXY: ['dollar index', 'dxy', 'greenback', 'us dollar', 'dollar'],
  'EUR/USD': ['eur/usd', 'eurusd', 'euro', 'ecb', 'bce'],
  'GBP/USD': ['gbp/usd', 'gbpusd', 'pound', 'sterling', 'boe'],
  'USD/JPY': ['usd/jpy', 'usdjpy', 'yen', 'boj'],
  'USD/CAD': ['usd/cad', 'usdcad', 'loonie', 'bank of canada', 'boc'],
  'USD/CHF': ['usd/chf', 'usdchf', 'franc suisse', 'snb'],
  NVDA: ['nvidia', 'nvda'],
  AAPL: ['apple', 'aapl'],
  MSFT: ['microsoft', 'msft'],
  TSLA: ['tesla', 'tsla'],
  AMZN: ['amazon', 'amzn'],
  GOOGL: ['google', 'alphabet', 'googl'],
  META: ['meta', 'facebook'],
};

function normalizeText(input: string): string {
  return ` ${input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')} `;
}

function getKeywordsForSymbol(sym: string, assets: Asset[]): string[] {
  const upper = sym.toUpperCase();
  const keywords = new Set<string>();
  const preset = SYMBOL_ALIASES[upper];
  if (preset) {
    preset.forEach((k) => keywords.add(normalizeText(k).trim()));
  } else {
    const base = upper.split('/')[0].replace(/[^A-Z0-9]/g, '');
    if (base.length >= 3) keywords.add(base.toLowerCase());
    const foundAsset = assets.find((a) => a.symbol.toUpperCase() === upper);
    if (foundAsset?.name) {
      const cleanName = foundAsset.name
        .split(/[/()]/)[0]
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (cleanName.length >= 3) keywords.add(cleanName);
    }
  }
  return Array.from(keywords).filter((k) => k.length >= 2);
}

function findMatchedFavorites(item: NewsItem, favorites: string[], assets: Asset[]): string[] {
  const text = normalizeText(`${item.title} ${item.summary || ''}`);
  const hits: string[] = [];
  for (const sym of favorites) {
    const keywords = getKeywordsForSymbol(sym, assets);
    const matched = keywords.some((kw) => {
      if (kw.length <= 4 && /^[a-z0-9]+$/.test(kw)) {
        return new RegExp(`\\b${kw}\\b`).test(text);
      }
      return text.includes(kw);
    });
    if (matched) hits.push(sym);
  }
  return hits;
}

/**
 * Checks incoming live news against the user's selected favorite symbols and fires
 * immediate Android (or Web) notifications for newly published matches only.
 */
export async function notifyFavoriteNews(
  newsItems: NewsItem[],
  favoriteSymbols: string[],
  assets: Asset[],
  prefs: NotificationPrefs,
  language: 'fr' | 'en' = 'fr'
): Promise<number> {
  if (!newsItems.length || isSyncingNews) return 0;

  isSyncingNews = true;
  try {
    const now = Date.now();
    const { map: seen, isFirstRun } = loadSeenNewsMap();

    // First run: seed existing canonical keys silently so user is never flooded with old news
    if (isFirstRun) {
      for (const item of newsItems) {
        const { allKeys } = getItemDedupKeys(item);
        allKeys.forEach((k) => seen.set(k, now));
        const tokens = tokenizeTitle(item.title);
        if (tokens.size >= 4) {
          memoryRecentSentTokens.push({ tokens, sentAt: now });
        }
      }
      saveSeenNewsMap(seen);
      return 0;
    }

    if (!prefs.enabled || !prefs.newsEnabled || favoriteSymbols.length === 0) {
      for (const item of newsItems) {
        const { allKeys } = getItemDedupKeys(item);
        allKeys.forEach((k) => seen.set(k, now));
      }
      saveSeenNewsMap(seen);
      return 0;
    }

    const newMatches: Array<{ item: NewsItem; hits: string[]; titleKey: string }> = [];
    const batchSeenTitles = new Set<string>();

    for (const item of newsItems) {
      const { titleKey, allKeys } = getItemDedupKeys(item);
      if (!titleKey) continue;

      // Skip if ANY canonical key (title, URL, or ID) was already seen in the last 7 days
      const alreadySeen = allKeys.some((k) => seen.has(k)) || batchSeenTitles.has(titleKey);
      // Always record all keys for this item so future refreshes never re-evaluate it
      allKeys.forEach((k) => seen.set(k, now));
      batchSeenTitles.add(titleKey);

      if (alreadySeen) continue;

      // Skip stale articles (older than 6 hours) so reconnected feeds never send old alerts
      const pubMs = Date.parse(item.time_published || '');
      if (Number.isFinite(pubMs) && now - pubMs > NEWS_MAX_AGE_FOR_ALERT_MS) continue;

      // Skip near-duplicate syndicated headlines (e.g. Zonebourse vs Zonebourse Suisse)
      const tokens = tokenizeTitle(item.title);
      if (isNearDuplicateTokens(tokens, now)) continue;

      const hits = findMatchedFavorites(item, favoriteSymbols, assets);
      if (hits.length > 0) {
        memoryRecentSentTokens.push({ tokens, sentAt: now });
        newMatches.push({ item, hits, titleKey });
      }
    }

    saveSeenNewsMap(seen);

    if (newMatches.length === 0) return 0;
    const toSend = newMatches.slice(0, 3);

    if (Capacitor.isNativePlatform()) {
      try {
        await ensureNotificationChannels();
        const notifications: ScheduleOptions['notifications'] = toSend.map(({ item, hits, titleKey }) => {
          // Deterministic ID per article headline prevents Android from stacking duplicates
          const deterministicId = NEWS_ID_BASE + (hashString(titleKey) % NEWS_ID_SPAN);
          return {
            id: deterministicId,
            title: `📰 ${hits.slice(0, 2).join(' · ')} — ${item.source || (language === 'fr' ? 'Actualité' : 'News')}`,
            body: item.title,
            channelId: CHANNEL_NEWS_ID,
            schedule: { at: new Date(Date.now() + 800) },
            extra: { type: 'news', url: item.url },
          };
        });
        await LocalNotifications.schedule({ notifications });
        return toSend.length;
      } catch (err) {
        console.warn('Favorite news notification error:', err);
        return 0;
      }
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      toSend.forEach(({ item, hits, titleKey }) => {
        try {
          new Notification(`📰 ${hits.slice(0, 2).join(' · ')} — ${item.source || 'News'}`, {
            body: item.title,
            icon: '/pwa-192x192.png',
            tag: `news-${hashString(titleKey)}`,
          });
        } catch {
          // ignore Web Notification failures inside restricted iframes
        }
      });
      return toSend.length;
    }

    return 0;
  } finally {
    isSyncingNews = false;
  }
}

export async function sendTestNotification(language: 'fr' | 'en' = 'fr'): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  const title =
    language === 'fr'
      ? '🔔 TradingAnalytics — Alertes actives'
      : '🔔 TradingAnalytics — Alerts active';
  const body =
    language === 'fr'
      ? 'Vous recevrez les alertes Macro (impacts sélectionnés) et les actualités de vos favoris.'
      : 'You will receive Macro alerts (selected impacts) and news for your favorites.';

  if (Capacitor.isNativePlatform()) {
    await ensureNotificationChannels();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_ID,
          title,
          body,
          channelId: CHANNEL_MACRO_ID,
          schedule: { at: new Date(Date.now() + 600) },
        },
      ],
    });
    return true;
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png' });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
