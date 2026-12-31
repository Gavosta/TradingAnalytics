import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications, ScheduleOptions } from '@capacitor/local-notifications';
import type { MacroEvent } from '../components/EconomicDataSection';
import type { Asset, NewsItem } from '../types';

export interface NotificationPrefs {
  enabled: boolean;
  macroEnabled: boolean;
  macroLeadMinutes: 5 | 15 | 30 | 60;
  newsEnabled: boolean;
  newsSources?: string[];
}

export interface NewsSourceOption {
  id: string;
  label: string;
  patterns: string[];
}

export const NEWS_NOTIF_SOURCES: NewsSourceOption[] = [
  { id: 'msn', label: 'MSN', patterns: ['msn'] },
  {
    id: 'google_finance',
    label: 'Google Finance',
    patterns: ['google finance', 'google actualit', 'google news', 'news.google.'],
  },
  {
    id: 'forexfactory',
    label: 'Forex Factory',
    patterns: ['forex factory', 'forexfactory'],
  },
  { id: 'yahoo', label: 'Yahoo Finance', patterns: ['yahoo'] },
  { id: 'investing', label: 'Investing.com', patterns: ['investing'] },
  { id: 'reuters', label: 'Reuters', patterns: ['reuters'] },
  { id: 'bloomberg', label: 'Bloomberg', patterns: ['bloomberg'] },
  { id: 'cnbc', label: 'CNBC', patterns: ['cnbc'] },
  { id: 'marketwatch', label: 'MarketWatch', patterns: ['marketwatch'] },
  {
    id: 'wsj_ft',
    label: 'WSJ / FT',
    patterns: ['wsj', 'wall street journal', 'financial times'],
  },
  {
    id: 'crypto_press',
    label: 'Crypto Press',
    patterns: ['cointelegraph', 'cryptoast', 'journal du coin', 'decrypt', 'bitcoinist'],
  },
  {
    id: 'fr_eco',
    label: 'Éco FR/CA',
    patterns: [
      'bfm',
      'les echos',
      'lesechos',
      'la presse',
      'lapresse',
      'le monde',
      'le figaro',
      'zonebourse',
      'boursorama',
      'radio-canada',
      'tva argent',
    ],
  },
];

const VALID_NEWS_SOURCE_IDS = new Set(NEWS_NOTIF_SOURCES.map((s) => s.id));

export function sanitizeNewsSources(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_NEWS_SOURCE_IDS.has(item)) {
      unique.add(item);
    }
  }
  return Array.from(unique);
}

const PREFS_KEY = 'trading_app_notif_prefs_v1';
const NOTIFIED_NEWS_KEY = 'trading_app_notified_news_v2';
const LEGACY_NOTIFIED_NEWS_KEY = 'trading_app_notified_news_ids_v1';
const NOTIFIED_NEWS_TOKENS_KEY = 'trading_app_notified_news_tokens_v1';
const CHANNEL_MACRO_ID = 'macro_alerts';
const CHANNEL_NEWS_ID = 'news_alerts';

// Distinct Android notification groups / iOS threads so Calendar & Favorite News never mix in the shade
const GROUP_MACRO = 'trading_macro_alerts';
const GROUP_NEWS = 'trading_news_alerts';
const GROUP_SYSTEM = 'trading_system_alerts';

const MACRO_ID_BASE = 10000;
const MACRO_ID_MAX = 10200;
const MACRO_SUMMARY_ID = 10999;
const NEWS_ID_BASE = 20000;
const NEWS_ID_SPAN = 4999;
const NEWS_SUMMARY_ID = 29999;
const TEST_ID = 99999;

const NOTIF_SMALL_ICON = 'ic_stat_bell';
const NOTIF_LARGE_ICON = 'ic_notif_bell';
const NOTIF_ICON_COLOR = '#ef4444';
const WEB_NOTIF_ICON = '/notif-bell.png';

interface BackgroundAlertsNativePlugin {
  configure(options: {
    enabled: boolean;
    newsEnabled: boolean;
    language: 'fr' | 'en';
    favoriteRules: Array<{ symbol: string; keywords: string[] }>;
    sourceRules?: Array<{ id: string; label: string; patterns: string[] }>;
    seenKeys?: string[];
    seenTokens?: Array<{ sentAt: number; tokens: string[] }>;
  }): Promise<{ scheduled: boolean }>;
  getSeenSnapshot(): Promise<{
    seenKeys: string[];
    seenTokens: Array<{ sentAt: number; tokens: string[] }>;
  }>;
  showNewsNotification(options: {
    id: number;
    title: string;
    summary: string;
    url: string;
    coverUrl: string;
    language: 'fr' | 'en';
    postSummary: boolean;
  }): Promise<{ shown: boolean }>;
}

const BackgroundAlertsNative = registerPlugin<BackgroundAlertsNativePlugin>('BackgroundAlerts');

function isAppInForeground(): boolean {
  if (typeof document === 'undefined') return false;
  return document.visibilityState === 'visible';
}

const SEEN_TTL_MS = 7 * 24 * 3600_000; // Remember seen articles for 7 days
const SEEN_MAX_ENTRIES = 1200;
const TOKENS_TTL_MS = 48 * 3600_000; // Remember headline token signatures for 48h across restarts
const TOKENS_MAX_ENTRIES = 250;
const NEWS_MAX_AGE_FOR_ALERT_MS = 6 * 3600_000; // Never fire live alerts for articles older than 6h

let channelsReady = false;
let groupListenerAttached = false;
let actionListenerAttached = false;
let lastNotificationLanguage: 'fr' | 'en' = 'fr';
let isSyncingNews = false;
let lastMacroScheduleSignature = '';
let macroSyncInFlight: Promise<number> | null = null;
const memorySeenNewsMap = new Map<string, number>();
let memorySeenLoaded = false;
const memoryRecentSentTokens: Array<{ tokens: Set<string>; sentAt: number }> = [];
let memoryTokensLoaded = false;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  macroEnabled: true,
  macroLeadMinutes: 15,
  newsEnabled: true,
  newsSources: [],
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
      newsSources: sanitizeNewsSources(parsed?.newsSources),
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

const QUOTE_SPAM_REGEX =
  /cours\s+action\s+.*cotation\s+bourse|stock\s+price\s+today|live\s+quote|cotation\s+en\s+direct|\bwarrants?\b|\bdwrt\b|\bboerse\s+(?:stuttgart|frankfurt|xetra)\b|\bturbo\s+(?:call|put|infini|illimit[eé])\b|\bcertificat\s+(?:bonus|discount|capped|turbo|100%)\b|\bbourse\s+direct\b.*\bcotation\b|\s-\s*cotation\s+[a-z0-9]/i;
const ISIN_CODE_REGEX = /(?:^|[^A-Z0-9])[A-Z]{2}[0-9][A-Z0-9]{8}[0-9](?:$|[^A-Z0-9])/;

function cleanHeadline(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/^actualit[eé]s?\s+(?=[A-Z0-9])/i, '')
    .trim();
}

function isQuoteOrWarrantSpam(rawTitle: string): boolean {
  const title = String(rawTitle || '').trim();
  if (!title) return true;
  return QUOTE_SPAM_REGEX.test(title) || ISIN_CODE_REGEX.test(title);
}

function sanitizeHttpUrl(rawUrl?: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function openArticleUrl(rawUrl?: string): void {
  const safeUrl = sanitizeHttpUrl(rawUrl);
  if (!safeUrl || typeof window === 'undefined') return;
  try {
    if (window.electronApp?.openExternal) {
      void window.electronApp.openExternal(safeUrl);
      return;
    }
    const link = document.createElement('a');
    link.href = safeUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch {
    // ignore navigation errors inside restricted webviews
  }
}

const BAD_COVER_REGEX = /pixel|1x1|spacer|favicon|avatar|badge|logo|sprite|\.svg(\?|$)|\.gif(\?|$)/i;

function sanitizeCoverUrl(rawUrl?: string | null): string | null {
  const safe = sanitizeHttpUrl(rawUrl || undefined);
  if (!safe || BAD_COVER_REGEX.test(safe)) return null;
  return safe;
}

function buildBriefSummary(rawSummary?: string, rawTitle?: string, rawSource?: string): string {
  if (!rawSummary || typeof rawSummary !== 'string') return '';
  let summary = rawSummary
    .replace(/<[^>]*>/g, ' ')
    .replace(/^FinancialJuice:\s*/i, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (summary.length < 20) return '';

  const titleNorm = canonicalTitleKey(rawTitle || '');
  const summaryNorm = canonicalTitleKey(summary);
  if (!summaryNorm) return '';

  const sourceNorm = String(rawSource || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (sourceNorm && summaryNorm === sourceNorm) return '';

  if (titleNorm) {
    if (summaryNorm === titleNorm) return '';
    if (summaryNorm.startsWith(titleNorm)) {
      const rem = summaryNorm.slice(titleNorm.length).trim();
      if (!rem || rem === sourceNorm || rem.length < 22) return '';
    }
    const titleTrim = String(rawTitle || '').trim();
    if (titleTrim.length >= 15 && summary.toLowerCase().startsWith(titleTrim.toLowerCase())) {
      const tail = summary.slice(titleTrim.length).replace(/^[\s–—:|\-]+/, '').trim();
      if (tail.length >= 25) summary = tail;
    }
  }

  const maxChars = 180;
  if (summary.length > maxChars) {
    let cut = summary.lastIndexOf(' ', maxChars);
    if (cut < maxChars - 40) cut = maxChars;
    summary = summary.slice(0, cut).replace(/[,;:\s\-]+$/, '') + '…';
  }
  return summary;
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

function loadRecentSentTokens(now: number): void {
  if (memoryTokensLoaded) return;
  memoryTokensLoaded = true;
  try {
    const raw = localStorage.getItem(NOTIFIED_NEWS_TOKENS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const entry of parsed) {
      const sentAt = Number(entry?.sentAt);
      const toks = Array.isArray(entry?.tokens) ? entry.tokens : [];
      if (Number.isFinite(sentAt) && now - sentAt <= TOKENS_TTL_MS && toks.length >= 4) {
        memoryRecentSentTokens.push({ tokens: new Set<string>(toks), sentAt });
      }
    }
  } catch {
    // ignore storage errors
  }
}

function saveRecentSentTokens(now: number): void {
  const valid = memoryRecentSentTokens
    .filter((entry) => now - entry.sentAt <= TOKENS_TTL_MS && entry.tokens.size >= 4)
    .sort((a, b) => b.sentAt - a.sentAt)
    .slice(0, TOKENS_MAX_ENTRIES);

  memoryRecentSentTokens.length = 0;
  memoryRecentSentTokens.push(...valid);

  try {
    localStorage.setItem(
      NOTIFIED_NEWS_TOKENS_KEY,
      JSON.stringify(
        valid.map((entry) => ({
          tokens: Array.from(entry.tokens),
          sentAt: entry.sentAt,
        }))
      )
    );
  } catch {
    // ignore storage errors
  }
}

function isNearDuplicateTokens(candidate: Set<string>, now: number): boolean {
  if (candidate.size < 4) return false;
  loadRecentSentTokens(now);
  for (let i = memoryRecentSentTokens.length - 1; i >= 0; i--) {
    const entry = memoryRecentSentTokens[i];
    if (now - entry.sentAt > TOKENS_TTL_MS) {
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
  if (!Capacitor.isNativePlatform()) return;
  if (!channelsReady) {
    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_MACRO_ID,
        name: 'Calendrier économique (Macro)',
        description: 'Alertes groupées avant les annonces économiques selon les impacts et devises choisis.',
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
  if (!groupListenerAttached) {
    groupListenerAttached = true;
    try {
      await LocalNotifications.addListener('localNotificationReceived', (notif) => {
        if (notif.id === MACRO_SUMMARY_ID || notif.id === NEWS_SUMMARY_ID) return;
        // Never show popup notifications while the app is open in the foreground (except explicit test button)
        if (isAppInForeground() && notif.id !== TEST_ID) {
          setTimeout(() => {
            LocalNotifications.removeDeliveredNotifications({
              notifications: [{ id: notif.id, title: '', body: '' }],
            }).catch(() => {});
          }, 150);
          return;
        }
        const type = notif.extra?.type;
        if (type === 'macro') {
          postGroupSummary('macro', lastNotificationLanguage).catch(() => {});
        } else if (type === 'news') {
          postGroupSummary('news', lastNotificationLanguage).catch(() => {});
        }
      });
    } catch {
      groupListenerAttached = false;
    }
  }
  if (!actionListenerAttached) {
    actionListenerAttached = true;
    try {
      await LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
        const extra = event?.notification?.extra;
        if (extra?.type === 'news' && typeof extra?.url === 'string') {
          openArticleUrl(extra.url);
        }
      });
    } catch {
      actionListenerAttached = false;
    }
  }
}

async function postGroupSummary(kind: 'macro' | 'news', language: 'fr' | 'en' = 'fr'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const isFr = language === 'fr';
  try {
    const isMacro = kind === 'macro';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: isMacro ? MACRO_SUMMARY_ID : NEWS_SUMMARY_ID,
          title: isMacro
            ? isFr
              ? '📅 Calendrier économique'
              : '📅 Economic Calendar'
            : isFr
            ? '📰 Actualités favoris'
            : '📰 Favorite News',
          body: isMacro
            ? isFr
              ? 'Annonces macroéconomiques sélectionnées'
              : 'Selected macroeconomic releases'
            : isFr
            ? 'Actualités récentes liées à vos favoris'
            : 'Latest news matching your favorites',
          summaryText: isMacro
            ? isFr
              ? 'Calendrier'
              : 'Calendar'
            : isFr
            ? 'Actualités'
            : 'News',
          channelId: isMacro ? CHANNEL_MACRO_ID : CHANNEL_NEWS_ID,
          group: isMacro ? GROUP_MACRO : GROUP_NEWS,
          groupSummary: true,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 300) },
          extra: { type: isMacro ? 'macro_summary' : 'news_summary' },
        },
      ],
    });
  } catch {
    // ignore summary schedule errors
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

export async function checkExactAlarmPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return 'unsupported';
  }
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function requestExactAlarmPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return 'unsupported';
  }
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res.exact_alarm === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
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
    ids.push({ id: MACRO_SUMMARY_ID });
    await LocalNotifications.cancel({ notifications: ids });
  } catch {
    // ignore
  }
}

/**
 * Cancels only PENDING (future) macro reminders so already-delivered unread alerts
 * remain cleanly visible in the notification shade until dismissed by the user.
 */
async function cancelPendingMacroNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const toCancel = pending.notifications
      .filter((n) => (n.id >= MACRO_ID_BASE && n.id < MACRO_ID_MAX) || n.id === MACRO_SUMMARY_ID)
      .map((n) => ({ id: n.id }));
    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }
  } catch {
    // ignore
  }
}

const IMPACT_RANK: Record<'FORT' | 'MOYEN' | 'FAIBLE', number> = {
  FORT: 3,
  MOYEN: 2,
  FAIBLE: 1,
};

function findCommonTitlePrefix(titles: string[]): string {
  if (titles.length < 2) return '';
  const splitWords = titles.map((t) => t.trim().split(/\s+/));
  const minWords = Math.min(...splitWords.map((w) => w.length));
  const common: string[] = [];
  for (let i = 0; i < minWords; i++) {
    const candidate = splitWords[0][i];
    const norm = candidate.toLowerCase().replace(/[^a-z0-9&/'-]/g, '');
    if (
      norm &&
      splitWords.every((words) => words[i].toLowerCase().replace(/[^a-z0-9&/'-]/g, '') === norm)
    ) {
      common.push(candidate);
    } else {
      break;
    }
  }
  const joined = common.join(' ').replace(/[-:,;/–—]+$/g, '').trim();
  if (common.length >= 2) return joined;
  if (common.length === 1 && joined.length >= 6) return joined;
  return '';
}

function formatMacroValues(evt: MacroEvent, isFr: boolean): string {
  const details: string[] = [];
  if (evt.forecast && evt.forecast !== '-' && evt.forecast !== 'N/D') {
    details.push(`${isFr ? 'Prév' : 'Fcst'}: ${evt.forecast}`);
  }
  if (evt.previous && evt.previous !== '-' && evt.previous !== 'N/D') {
    details.push(`${isFr ? 'Préc' : 'Prev'}: ${evt.previous}`);
  }
  return details.join(' · ');
}

function stripPrefix(title: string, prefix: string): string {
  if (!prefix) return title;
  const lowerTitle = title.toLowerCase();
  const lowerPrefix = prefix.toLowerCase();
  if (!lowerTitle.startsWith(lowerPrefix)) return title;
  const rest = title.slice(prefix.length).replace(/^[\s\-:,;/–—]+/, '').trim();
  return rest || title;
}

/**
 * Schedules local Android notifications for upcoming macro events matching the user's
 * selected impacts and currencies. Events sharing the exact same currency & release minute
 * (e.g. "7-Year Note Auction" sub-metrics or "S&P/Case-Shiller YoY/MoM") are consolidated
 * into a single clean alert to prevent duplicate notification spam.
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
  lastNotificationLanguage = language;

  const run = async (): Promise<number> => {
    if (!prefs.enabled || !prefs.macroEnabled || selectedImpacts.length === 0) {
      if (lastMacroScheduleSignature !== 'empty') {
        await cancelPendingMacroNotifications();
        lastMacroScheduleSignature = 'empty';
      }
      return 0;
    }

    const now = Date.now();
    const isFr = language === 'fr';
    const horizonMs = 14 * 24 * 3600_000;
    const leadMs = prefs.macroLeadMinutes * 60_000;
    const allowAllCurrencies =
      selectedCurrencies.length === 0 || selectedCurrencies.includes('ALL');

    // Step 1: Group matching events by (currency, rounded release minute) and deduplicate identical titles
    interface MacroBatch {
      batchKey: string;
      currency: string;
      roundedMinute: number;
      triggerAt: number;
      timeLabel: string;
      events: MacroEvent[];
      seenTitles: Set<string>;
    }
    const batches = new Map<string, MacroBatch>();

    for (const evt of events) {
      if (!selectedImpacts.includes(evt.impact)) continue;
      if (!allowAllCurrencies && !selectedCurrencies.includes(evt.currency)) continue;
      const ts = parseEventTimestampMs(evt);
      if (!ts) continue;
      const triggerAt = ts - leadMs;
      if (triggerAt <= now + 15_000 || triggerAt > now + horizonMs) continue;

      const roundedMinute = Math.round(ts / 60_000);
      const batchKey = `${evt.currency}|${roundedMinute}`;
      const titleKey = canonicalTitleKey(evt.event);
      if (!titleKey) continue;

      let batch = batches.get(batchKey);
      if (!batch) {
        batch = {
          batchKey,
          currency: evt.currency,
          roundedMinute,
          triggerAt,
          timeLabel: evt.time,
          events: [],
          seenTitles: new Set<string>(),
        };
        batches.set(batchKey, batch);
      }

      if (!batch.seenTitles.has(titleKey)) {
        batch.seenTitles.add(titleKey);
        batch.events.push(evt);
      }
    }

    const maxSlots = MACRO_ID_MAX - MACRO_ID_BASE;
    const sortedBatches = Array.from(batches.values())
      .sort((a, b) => a.triggerAt - b.triggerAt)
      .slice(0, maxSlots);

    if (!Capacitor.isNativePlatform()) {
      return sortedBatches.length;
    }

    const signature = sortedBatches
      .map(
        (b) =>
          `${b.batchKey}|${b.events.map((e) => canonicalTitleKey(e.event)).sort().join(',')}|${prefs.macroLeadMinutes}|${language}`
      )
      .join('||');

    // Avoid cancelling and re-scheduling identical reminders on every background refresh
    if (signature === lastMacroScheduleSignature) {
      return sortedBatches.length;
    }

    try {
      await ensureNotificationChannels();
      await cancelPendingMacroNotifications();

      if (sortedBatches.length === 0) {
        lastMacroScheduleSignature = signature;
        return 0;
      }

      const usedIds = new Set<number>();
      const allocateMacroId = (key: string): number => {
        let slot = hashString(key) % maxSlots;
        while (usedIds.has(MACRO_ID_BASE + slot)) {
          slot = (slot + 1) % maxSlots;
        }
        const id = MACRO_ID_BASE + slot;
        usedIds.add(id);
        return id;
      };

      const summaryLabel = isFr ? 'Calendrier économique' : 'Economic Calendar';

      const notifications: ScheduleOptions['notifications'] = sortedBatches.map((batch) => {
        // Order events inside the batch by highest impact first
        const ordered = [...batch.events].sort(
          (a, b) => (IMPACT_RANK[b.impact] || 0) - (IMPACT_RANK[a.impact] || 0)
        );
        const topImpact = ordered[0].impact;
        const impactBadge =
          topImpact === 'FORT' ? '🔴' : topImpact === 'MOYEN' ? '🟠' : '🟡';
        const id = allocateMacroId(batch.batchKey);

        if (ordered.length === 1) {
          const evt = ordered[0];
          const title = isFr
            ? `${impactBadge} ${evt.currency} · ${evt.event} (${prefs.macroLeadMinutes} min)`
            : `${impactBadge} ${evt.currency} · ${evt.event} (in ${prefs.macroLeadMinutes}m)`;
          const vals = formatMacroValues(evt, isFr);
          const body = vals
            ? `${vals} (${evt.time} UTC)`
            : isFr
            ? `Calendrier · Annonce ${evt.impact} prévue à ${evt.time} UTC.`
            : `Calendar · ${evt.impact} impact release at ${evt.time} UTC.`;

          return {
            id,
            title,
            body,
            largeBody: body,
            summaryText: summaryLabel,
            smallIcon: NOTIF_SMALL_ICON,
            largeIcon: NOTIF_LARGE_ICON,
            iconColor: NOTIF_ICON_COLOR,
            channelId: CHANNEL_MACRO_ID,
            group: GROUP_MACRO,
            threadIdentifier: GROUP_MACRO,
            autoCancel: true,
            schedule: { at: new Date(batch.triggerAt), allowWhileIdle: true },
            extra: { type: 'macro', eventId: evt.id, batchKey: batch.batchKey },
          };
        }

        // Consolidated notification for 2+ simultaneous releases on the same currency
        const commonPrefix = findCommonTitlePrefix(ordered.map((e) => e.event));
        const countLabel = isFr ? `${ordered.length} annonces` : `${ordered.length} releases`;
        const title = commonPrefix
          ? isFr
            ? `${impactBadge} ${batch.currency} · ${commonPrefix} (${countLabel} · ${prefs.macroLeadMinutes} min)`
            : `${impactBadge} ${batch.currency} · ${commonPrefix} (${countLabel} · ${prefs.macroLeadMinutes}m)`
          : isFr
          ? `${impactBadge} ${batch.currency} · ${countLabel} macro (${prefs.macroLeadMinutes} min)`
          : `${impactBadge} ${batch.currency} · ${countLabel} (${prefs.macroLeadMinutes}m)`;

        const compactNames = ordered.map((e) => stripPrefix(e.event, commonPrefix));
        const body = `${compactNames.slice(0, 3).join(' · ')}${compactNames.length > 3 ? ` (+${compactNames.length - 3})` : ''} (${batch.timeLabel} UTC)`;

        const detailLines = ordered.map((e) => {
          const shortName = stripPrefix(e.event, commonPrefix);
          const vals = formatMacroValues(e, isFr);
          return vals ? `• ${shortName} (${vals})` : `• ${shortName}`;
        });

        const inboxList =
          detailLines.length <= 5
            ? detailLines
            : [
                ...detailLines.slice(0, 4),
                isFr
                  ? `+ ${detailLines.length - 4} autre(s) annonce(s) à ${batch.timeLabel} UTC`
                  : `+ ${detailLines.length - 4} more release(s) at ${batch.timeLabel} UTC`,
              ];

        return {
          id,
          title,
          body,
          largeBody: detailLines.join('\n'),
          inboxList,
          summaryText: summaryLabel,
          smallIcon: NOTIF_SMALL_ICON,
          largeIcon: NOTIF_LARGE_ICON,
          iconColor: NOTIF_ICON_COLOR,
          channelId: CHANNEL_MACRO_ID,
          group: GROUP_MACRO,
          threadIdentifier: GROUP_MACRO,
          autoCancel: true,
          schedule: { at: new Date(batch.triggerAt), allowWhileIdle: true },
          extra: { type: 'macro', eventId: ordered[0].id, batchKey: batch.batchKey },
        };
      });

      // Schedule group summary at the earliest upcoming alert so Android One UI keeps Calendar alerts in their own separate bundle
      const firstBatch = sortedBatches[0];
      notifications.push({
        id: MACRO_SUMMARY_ID,
        title: isFr ? '📅 Calendrier économique' : '📅 Economic Calendar',
        body: isFr
          ? 'Annonces macroéconomiques sélectionnées'
          : 'Selected macroeconomic releases',
        summaryText: isFr ? 'Calendrier' : 'Calendar',
        smallIcon: NOTIF_SMALL_ICON,
        largeIcon: NOTIF_LARGE_ICON,
        iconColor: NOTIF_ICON_COLOR,
        channelId: CHANNEL_MACRO_ID,
        group: GROUP_MACRO,
        groupSummary: true,
        autoCancel: true,
        schedule: { at: new Date(firstBatch.triggerAt), allowWhileIdle: true },
        extra: { type: 'macro_summary' },
      });

      await LocalNotifications.schedule({ notifications });
      lastMacroScheduleSignature = signature;
      return sortedBatches.length;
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

const GOLD_ALIASES = [
  'gold',
  'xau',
  'xauusd',
  'xau/usd',
  'bullion',
  'spot gold',
  'gold price',
  "once d'or",
  "onces d'or",
  "prix de l'or",
  "cours de l'or",
  "marche de l'or",
  "lingot d'or",
  'or physique',
  'or spot',
  'metal jaune',
  'or et argent',
  'or/usd',
];

const SILVER_ALIASES = [
  'silver',
  'xag',
  'xagusd',
  'xag/usd',
  'argent metal',
  'argent-metal',
  'metal argent',
  "once d'argent",
  "onces d'argent",
  "lingot d'argent",
  "prix de l'argent",
  "cours de l'argent",
  "marche de l'argent",
  'or et argent',
];

const OIL_ALIASES = ['wti', 'oil', 'crude', 'brent', 'petrole', 'baril', 'opec', 'opep'];
const DXY_ALIASES = ['dxy', 'usdx', 'dollar index', 'usd index', 'indice dollar', 'greenback', 'us dollar'];
const NASDAQ_ALIASES = ['nasdaq', 'nas100', 'qqq', 'ndx', 'tech stocks'];
const SP500_ALIASES = ['s&p 500', 's&p', 'sp500', 'us500', 'spx', 'spy'];
const DOW_ALIASES = ['dow jones', 'dow', 'us30', 'dji'];

// Keys are normalized (uppercase, no slashes/spaces/hyphens) so XAUUSD, XAU/USD, BTC, BTC/USD all match cleanly
const SYMBOL_ALIASES_NORMALIZED: Record<string, string[]> = {
  XAUUSD: GOLD_ALIASES,
  XAU: GOLD_ALIASES,
  GOLD: GOLD_ALIASES,
  XAGUSD: SILVER_ALIASES,
  XAG: SILVER_ALIASES,
  SILVER: SILVER_ALIASES,
  BTCUSD: ['bitcoin', 'btc'],
  BTC: ['bitcoin', 'btc'],
  ETHUSD: ['ethereum', 'ether', 'eth'],
  ETH: ['ethereum', 'ether', 'eth'],
  SOLUSD: ['solana', 'sol'],
  SOL: ['solana', 'sol'],
  XRPUSD: ['ripple', 'xrp'],
  XRP: ['ripple', 'xrp'],
  WTIUSD: OIL_ALIASES,
  WTI: OIL_ALIASES,
  USOIL: OIL_ALIASES,
  OIL: OIL_ALIASES,
  BRENTUSD: OIL_ALIASES,
  BRENT: OIL_ALIASES,
  NAS100: NASDAQ_ALIASES,
  NDX: NASDAQ_ALIASES,
  NASDAQ: NASDAQ_ALIASES,
  US500: SP500_ALIASES,
  SP500: SP500_ALIASES,
  SPX: SP500_ALIASES,
  US30: DOW_ALIASES,
  DJI: DOW_ALIASES,
  GER40: ['dax', 'ger40', 'dax 40'],
  DAX: ['dax', 'ger40', 'dax 40'],
  FRA40: ['cac 40', 'cac40', 'fra40'],
  CAC40: ['cac 40', 'cac40', 'fra40'],
  UK100: ['ftse 100', 'ftse', 'uk100'],
  JPN225: ['nikkei', 'jp225', 'jpn225'],
  JP225: ['nikkei', 'jp225', 'jpn225'],
  DXY: DXY_ALIASES,
  USDX: DXY_ALIASES,
  EURUSD: ['eur/usd', 'eurusd', 'euro', 'ecb', 'bce'],
  GBPUSD: ['gbp/usd', 'gbpusd', 'pound', 'sterling', 'boe'],
  USDJPY: ['usd/jpy', 'usdjpy', 'yen', 'boj'],
  USDCAD: ['usd/cad', 'usdcad', 'loonie', 'bank of canada', 'boc'],
  AUDUSD: ['aud/usd', 'audusd', 'aussie', 'rba'],
  USDCHF: ['usd/chf', 'usdchf', 'franc suisse', 'snb'],
  NVDA: ['nvidia', 'nvda'],
  AAPL: ['apple', 'aapl'],
  MSFT: ['microsoft', 'msft'],
  TSLA: ['tesla', 'tsla'],
  AMZN: ['amazon', 'amzn'],
  GOOGL: ['google', 'alphabet', 'googl'],
  GOOG: ['google', 'alphabet', 'goog'],
  META: ['meta', 'facebook'],
  AMD: ['amd', 'advanced micro devices'],
  NFLX: ['netflix', 'nflx'],
};

function normalizeSymbolKey(sym: string): string {
  return sym.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeText(input: string): string {
  return ` ${input
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')} `;
}

function getKeywordsForSymbol(sym: string, assets: Asset[]): string[] {
  const normKey = normalizeSymbolKey(sym);
  const upper = sym.toUpperCase();
  const keywords = new Set<string>();
  const preset = SYMBOL_ALIASES_NORMALIZED[normKey];
  if (preset) {
    preset.forEach((k) => keywords.add(normalizeText(k).trim()));
  } else {
    const base = upper.split('/')[0].replace(/[^A-Z0-9]/g, '');
    if (base.length >= 3) keywords.add(base.toLowerCase());
    if (normKey.length >= 3 && normKey !== base) keywords.add(normKey.toLowerCase());
    const foundAsset = assets.find(
      (a) => a.symbol.toUpperCase() === upper || normalizeSymbolKey(a.symbol) === normKey
    );
    if (foundAsset?.name) {
      const cleanName = foundAsset.name
        .split(/[/()]/)[0]
        .trim()
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (cleanName.length >= 3) keywords.add(cleanName);
    }
  }
  return Array.from(keywords).filter((k) => k.length >= 2);
}

function findMatchedFavorites(item: NewsItem, favorites: string[], assets: Asset[]): string[] {
  if (!favorites.length) return [];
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

function getActiveSourceRules(selectedSources?: string[]): NewsSourceOption[] {
  const validIds = new Set(sanitizeNewsSources(selectedSources));
  if (validIds.size === 0) return [];
  return NEWS_NOTIF_SOURCES.filter((s) => validIds.has(s.id));
}

function findMatchedSources(item: NewsItem, sourceRules: NewsSourceOption[]): string[] {
  if (!sourceRules.length) return [];
  const haystack = normalizeText(
    `${item.source || ''} ${(item.authors || []).join(' ')} ${item.url || ''}`
  );
  const hits: string[] = [];
  for (const rule of sourceRules) {
    if (rule.patterns.some((p) => haystack.includes(p))) {
      hits.push(rule.label);
    }
  }
  return hits;
}

/**
 * Syncs News watchlist symbol rules, optional source rules, notification prefs, language, and dedup keys
 * to Android's native JobService so alerts fire even when the app is closed.
 */
export async function syncBackgroundNewsConfig(
  favoriteSymbols: string[],
  assets: Asset[],
  prefs: NotificationPrefs,
  language: 'fr' | 'en' = 'fr'
): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    const now = Date.now();
    loadRecentSentTokens(now);
    const { map: seen } = loadSeenNewsMap();
    const favoriteRules = favoriteSymbols
      .map((symbol) => ({ symbol, keywords: getKeywordsForSymbol(symbol, assets) }))
      .filter((r) => r.keywords.length > 0);
    const sourceRules = getActiveSourceRules(prefs.newsSources).map((s) => ({
      id: s.id,
      label: s.label,
      patterns: s.patterns,
    }));

    await BackgroundAlertsNative.configure({
      enabled: prefs.enabled,
      newsEnabled: prefs.newsEnabled,
      language,
      favoriteRules,
      sourceRules,
      seenKeys: Array.from(seen.keys()).slice(-SEEN_MAX_ENTRIES),
      seenTokens: memoryRecentSentTokens.slice(-TOKENS_MAX_ENTRIES).map((entry) => ({
        sentAt: entry.sentAt,
        tokens: Array.from(entry.tokens),
      })),
    });
  } catch (err) {
    console.warn('Background alerts sync notice:', err);
  }
}

/**
 * Merges seen keys/tokens recorded by the native Android background job while the app was closed
 * so reopening the app never duplicates already-sent notifications.
 */
async function mergeNativeBackgroundSeen(now: number, seen: Map<string, number>): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
  try {
    const snap = await BackgroundAlertsNative.getSeenSnapshot();
    if (Array.isArray(snap?.seenKeys)) {
      for (const k of snap.seenKeys) {
        if (typeof k === 'string' && k && !seen.has(k)) {
          seen.set(k, now);
        }
      }
    }
    if (Array.isArray(snap?.seenTokens)) {
      for (const entry of snap.seenTokens) {
        const sentAt = Number(entry?.sentAt);
        const toks = Array.isArray(entry?.tokens) ? entry.tokens : [];
        if (Number.isFinite(sentAt) && now - sentAt <= TOKENS_TTL_MS && toks.length >= 4) {
          memoryRecentSentTokens.push({ tokens: new Set<string>(toks), sentAt });
        }
      }
    }
  } catch {
    // ignore if older APK lacks BackgroundAlerts plugin
  }
}

/**
 * Checks incoming live news strictly against the user's News watchlist tickers (and any explicitly
 * chosen news sources), updates dedup sets (synced with native Android background JobService),
 * and NEVER shows popup notifications while the app is open in the foreground.
 */
export async function notifyFavoriteNews(
  newsItems: NewsItem[],
  favoriteSymbols: string[],
  assets: Asset[],
  prefs: NotificationPrefs,
  language: 'fr' | 'en' = 'fr'
): Promise<number> {
  if (!newsItems.length || isSyncingNews) return 0;
  lastNotificationLanguage = language;

  isSyncingNews = true;
  try {
    const now = Date.now();
    loadRecentSentTokens(now);
    const { map: seen, isFirstRun } = loadSeenNewsMap();
    await mergeNativeBackgroundSeen(now, seen);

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
      saveRecentSentTokens(now);
      void syncBackgroundNewsConfig(favoriteSymbols, assets, prefs, language);
      return 0;
    }

    const suppressForegroundPopup = isAppInForeground();
    const activeSourceRules = getActiveSourceRules(prefs.newsSources);

    if (
      !prefs.enabled ||
      !prefs.newsEnabled ||
      (favoriteSymbols.length === 0 && activeSourceRules.length === 0) ||
      suppressForegroundPopup
    ) {
      for (const item of newsItems) {
        const { allKeys } = getItemDedupKeys(item);
        allKeys.forEach((k) => seen.set(k, now));
      }
      saveSeenNewsMap(seen);
      saveRecentSentTokens(now);
      void syncBackgroundNewsConfig(favoriteSymbols, assets, prefs, language);
      return 0;
    }

    const newMatches: Array<{ item: NewsItem; labels: string[]; titleKey: string }> = [];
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

      // Skip warrant / ISIN / cotation listing spam
      if (isQuoteOrWarrantSpam(item.title)) continue;

      // Skip near-duplicate syndicated headlines (persisted across app restarts)
      const tokens = tokenizeTitle(item.title);
      if (isNearDuplicateTokens(tokens, now)) continue;

      const tickerHits = findMatchedFavorites(item, favoriteSymbols, assets);
      const sourceHits = findMatchedSources(item, activeSourceRules);
      if (tickerHits.length > 0 || sourceHits.length > 0) {
        if (tokens.size >= 4) {
          memoryRecentSentTokens.push({ tokens, sentAt: now });
        }
        const labels = tickerHits.length > 0 ? tickerHits : sourceHits;
        newMatches.push({ item, labels, titleKey });
      }
    }

    saveSeenNewsMap(seen);
    saveRecentSentTokens(now);
    void syncBackgroundNewsConfig(favoriteSymbols, assets, prefs, language);

    if (newMatches.length === 0) return 0;
    const toSend = newMatches.slice(0, 3);
    const isFr = language === 'fr';

    if (Capacitor.isNativePlatform()) {
      try {
        await ensureNotificationChannels();

        // On Android, prefer native BigPictureStyle helper so cover images render cleanly with no source or subtitle
        if (Capacitor.getPlatform() === 'android') {
          let nativeOk = true;
          let sentCount = 0;
          for (let i = 0; i < toSend.length; i++) {
            const { item, titleKey } = toSend[i];
            const deterministicId = NEWS_ID_BASE + (hashString(titleKey) % NEWS_ID_SPAN);
            const headline = cleanHeadline(item.title);
            const briefSummary = buildBriefSummary(item.summary, headline, item.source);
            const safeUrl = sanitizeHttpUrl(item.url) || '';
            const safeCoverUrl = sanitizeCoverUrl(item.banner_image) || '';
            try {
              const res = await BackgroundAlertsNative.showNewsNotification({
                id: deterministicId,
                title: headline,
                summary: briefSummary,
                url: safeUrl,
                coverUrl: safeCoverUrl,
                language,
                postSummary: i === toSend.length - 1,
              });
              if (res?.shown) sentCount++;
            } catch {
              nativeOk = false;
              break;
            }
          }
          if (nativeOk) return sentCount;
        }

        const notifications: ScheduleOptions['notifications'] = toSend.map(({ item, titleKey }) => {
          // Deterministic ID per article headline prevents Android from stacking duplicates
          const deterministicId = NEWS_ID_BASE + (hashString(titleKey) % NEWS_ID_SPAN);
          const headline = cleanHeadline(item.title);
          const briefSummary = buildBriefSummary(item.summary, headline, item.source);
          const safeUrl = sanitizeHttpUrl(item.url);
          const safeCoverUrl = sanitizeCoverUrl(item.banner_image);
          return {
            id: deterministicId,
            title: headline,
            body: briefSummary,
            largeBody: briefSummary || headline,
            smallIcon: NOTIF_SMALL_ICON,
            largeIcon: NOTIF_LARGE_ICON,
            iconColor: NOTIF_ICON_COLOR,
            channelId: CHANNEL_NEWS_ID,
            group: GROUP_NEWS,
            threadIdentifier: GROUP_NEWS,
            autoCancel: true,
            attachments: safeCoverUrl ? [{ id: 'cover', url: safeCoverUrl }] : undefined,
            schedule: { at: new Date(Date.now() + 800) },
            extra: { type: 'news', url: safeUrl || '' },
          };
        });

        // Separate group summary so Android One UI displays Favorite News apart from Macro Calendar
        notifications.push({
          id: NEWS_SUMMARY_ID,
          title: isFr ? 'Actualités favoris' : 'Favorite News',
          body: isFr ? 'Nouvelles annonces' : 'New announcements',
          smallIcon: NOTIF_SMALL_ICON,
          largeIcon: NOTIF_LARGE_ICON,
          iconColor: NOTIF_ICON_COLOR,
          channelId: CHANNEL_NEWS_ID,
          group: GROUP_NEWS,
          groupSummary: true,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 750) },
          extra: { type: 'news_summary' },
        });

        await LocalNotifications.schedule({ notifications });
        return toSend.length;
      } catch (err) {
        console.warn('Favorite news notification error:', err);
        return 0;
      }
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      toSend.forEach(({ item, titleKey }) => {
        try {
          const headline = cleanHeadline(item.title);
          const briefSummary = buildBriefSummary(item.summary, headline, item.source);
          const safeCoverUrl = sanitizeCoverUrl(item.banner_image);
          const notifOptions: NotificationOptions & { image?: string } = {
            body: briefSummary,
            icon: WEB_NOTIF_ICON,
            tag: `news-${hashString(titleKey)}`,
          };
          if (safeCoverUrl) {
            notifOptions.image = safeCoverUrl;
          }
          const notif = new Notification(headline, notifOptions);
          notif.onclick = () => {
            openArticleUrl(item.url);
            notif.close();
          };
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
      ? 'Calendrier économique et Actualités Favoris sont désormais séparés en 2 groupes distincts.'
      : 'Economic Calendar and Favorite News are now separated into 2 distinct groups.';

  if (Capacitor.isNativePlatform()) {
    await ensureNotificationChannels();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_ID,
          title,
          body,
          smallIcon: NOTIF_SMALL_ICON,
          largeIcon: NOTIF_LARGE_ICON,
          iconColor: NOTIF_ICON_COLOR,
          channelId: CHANNEL_MACRO_ID,
          group: GROUP_SYSTEM,
          threadIdentifier: GROUP_SYSTEM,
          autoCancel: true,
          schedule: { at: new Date(Date.now() + 600) },
          extra: { type: 'test' },
        },
      ],
    });
    return true;
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      new Notification(title, { body, icon: WEB_NOTIF_ICON });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function sendPriceAlertNotification(
  symbol: string,
  condition: 'above' | 'below',
  targetPrice: number,
  currentPrice: number,
  language: 'fr' | 'en' = 'fr'
): Promise<boolean> {
  const isFr = language !== 'en';
  const dirLabel =
    condition === 'above'
      ? isFr
        ? 'a franchi à la hausse'
        : 'crossed above'
      : isFr
      ? 'a franchi à la baisse'
      : 'crossed below';
  const title = isFr ? `🎯 Alerte prix — ${symbol}` : `🎯 Price alert — ${symbol}`;
  const body = isFr
    ? `${symbol} ${dirLabel} ${targetPrice} (cours actuel : ${currentPrice}).`
    : `${symbol} ${dirLabel} ${targetPrice} (live price: ${currentPrice}).`;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNotificationChannels();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2_000_000_000),
            title,
            body,
            smallIcon: NOTIF_SMALL_ICON,
            largeIcon: NOTIF_LARGE_ICON,
            iconColor: NOTIF_ICON_COLOR,
            channelId: CHANNEL_MACRO_ID,
            group: GROUP_SYSTEM,
            threadIdentifier: GROUP_SYSTEM,
            autoCancel: true,
            schedule: { at: new Date(Date.now() + 200) },
            extra: { type: 'price_alert', symbol },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: WEB_NOTIF_ICON });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
