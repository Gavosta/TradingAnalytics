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
const NOTIFIED_NEWS_KEY = 'trading_app_notified_news_ids_v1';
const CHANNEL_MACRO_ID = 'macro_alerts';
const CHANNEL_NEWS_ID = 'news_alerts';

const MACRO_ID_BASE = 10000;
const MACRO_ID_MAX = 10060;
const NEWS_ID_BASE = 20000;
const TEST_ID = 99999;

let channelsReady = false;
let rollingNewsId = NEWS_ID_BASE;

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

function loadNotifiedNewsIds(): Set<string> | null {
  try {
    const raw = localStorage.getItem(NOTIFIED_NEWS_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) return new Set(arr.filter((v) => typeof v === 'string'));
    return null;
  } catch {
    return null;
  }
}

function saveNotifiedNewsIds(ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-150);
    localStorage.setItem(NOTIFIED_NEWS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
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
  if (!prefs.enabled || !prefs.macroEnabled || selectedImpacts.length === 0) {
    await cancelAllMacroNotifications();
    return 0;
  }

  const now = Date.now();
  const horizonMs = 14 * 24 * 3600_000;
  const leadMs = prefs.macroLeadMinutes * 60_000;
  const allowAllCurrencies =
    selectedCurrencies.length === 0 || selectedCurrencies.includes('ALL');

  const matching = events
    .filter((evt) => {
      if (!selectedImpacts.includes(evt.impact)) return false;
      if (!allowAllCurrencies && !selectedCurrencies.includes(evt.currency)) return false;
      const ts = parseEventTimestampMs(evt);
      if (!ts) return false;
      const triggerAt = ts - leadMs;
      return triggerAt > now + 15_000 && triggerAt <= now + horizonMs;
    })
    .map((evt) => ({ evt, triggerAt: (parseEventTimestampMs(evt) as number) - leadMs }))
    .sort((a, b) => a.triggerAt - b.triggerAt)
    .slice(0, MACRO_ID_MAX - MACRO_ID_BASE);

  if (!Capacitor.isNativePlatform()) {
    return matching.length;
  }

  try {
    await ensureNotificationChannels();
    await cancelAllMacroNotifications();

    if (matching.length === 0) return 0;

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
    return matching.length;
  } catch (err) {
    console.warn('Macro notifications sync error:', err);
    return 0;
  }
}

const SYMBOL_ALIASES: Record<string, string[]> = {
  'XAU/USD': ['gold', 'xau', 'xauusd', 'bullion', 'or '],
  'XAG/USD': ['silver', 'xag', 'xagusd', 'argent'],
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
  if (!newsItems.length) return 0;

  let seen = loadNotifiedNewsIds();
  // First run: seed existing IDs silently so user is never flooded with old news
  if (seen === null) {
    seen = new Set(newsItems.map((n) => n.id || n.title));
    saveNotifiedNewsIds(seen);
    return 0;
  }

  if (!prefs.enabled || !prefs.newsEnabled || favoriteSymbols.length === 0) {
    newsItems.forEach((n) => seen!.add(n.id || n.title));
    saveNotifiedNewsIds(seen);
    return 0;
  }

  const newMatches: Array<{ item: NewsItem; hits: string[] }> = [];
  for (const item of newsItems) {
    const key = item.id || item.title;
    if (seen.has(key)) continue;
    seen.add(key);
    const hits = findMatchedFavorites(item, favoriteSymbols, assets);
    if (hits.length > 0) {
      newMatches.push({ item, hits });
    }
  }
  saveNotifiedNewsIds(seen);

  if (newMatches.length === 0) return 0;
  const toSend = newMatches.slice(0, 3);

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannels();
      const notifications: ScheduleOptions['notifications'] = toSend.map(({ item, hits }) => {
        rollingNewsId = rollingNewsId > NEWS_ID_BASE + 5000 ? NEWS_ID_BASE : rollingNewsId + 1;
        return {
          id: rollingNewsId,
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
    toSend.forEach(({ item, hits }) => {
      try {
        new Notification(`📰 ${hits.slice(0, 2).join(' · ')} — ${item.source || 'News'}`, {
          body: item.title,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // ignore Web Notification failures inside restricted iframes
      }
    });
    return toSend.length;
  }

  return 0;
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
