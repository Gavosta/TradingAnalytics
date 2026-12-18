/**
 * Unified Public API Endpoint & Key Resolver Service
 * 100% Open, Free & Keyless by default (Binance Public, Yahoo Finance Public,
 * Kraken Public, FairEconomy Forex Factory, TradingView Calendar, RSS Feeds,
 * Open ER-API FX, and TwelveData official public 'demo' endpoint).
 * No user configuration or private API key is required.
 */

export type ApiKeyProvider =
  | 'finnhubKey'
  | 'twelveDataKey'
  | 'polygonKey'
  | 'newsApiKey'
  | 'geminiKey';

export interface ApiKeyConfig {
  finnhubKey: string;
  twelveDataKey: string;
  polygonKey: string;
  newsApiKey: string;
  geminiKey: string;
  [key: string]: string;
}

export const OPEN_PUBLIC_ENDPOINTS = {
  binanceRest: 'https://api.binance.com/api/v3',
  binanceWs: 'wss://stream.binance.com:9443/ws',
  krakenRest: 'https://api.kraken.com/0/public',
  yahooCandles: '/api/public-candles',
  yahooQuotes: '/api/public-quotes',
  economicCalendar: '/api/economic-calendar',
  forexFactoryDirect: 'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
  liveNews: '/api/news',
  fxRates: '/api/fx-rates',
  twelveDataDemoKey: 'demo',
} as const;

const STORAGE_KEY = 'trading_suite_api_keys_v1';

export const PUBLIC_FREE_KEY_MARKERS = new Set([
  'public_free_open',
  'public_rss_free',
  'public_open_access',
  'free_public_feed',
  'pk_public_demo',
  'public_news_stream',
  OPEN_PUBLIC_ENDPOINTS.yahooQuotes,
  OPEN_PUBLIC_ENDPOINTS.liveNews,
  OPEN_PUBLIC_ENDPOINTS.binanceRest,
]);

// Legacy non-public keys that are automatically replaced with open public defaults
const LEGACY_NON_PUBLIC_KEYS = [
  'c1562v748v6og402e1og',
  'sandbox_c8e9f2iad3icg3g4g0h0',
  'cu9r9ohr01ql1923q480cu9r9ohr01ql1923q48g',
  '8a93e3b9f6974261895a129035650125',
  '2a93f7b9f6974261895a129035650129',
  'O347gJzT9Wj4Fh1P97sJz9_demo',
];

export function isPublicFreeMarker(key: string): boolean {
  if (!key) return true;
  const trimmed = key.trim();
  return PUBLIC_FREE_KEY_MARKERS.has(trimmed) || trimmed.startsWith('http') || trimmed.startsWith('/api/');
}

function sanitizeStoredValue(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (LEGACY_NON_PUBLIC_KEYS.some((legacy) => trimmed.includes(legacy))) {
    return fallback;
  }
  return trimmed;
}

const rateLimitedKeys = new Map<string, number>();

export function getStoredApiKeys(): ApiKeyConfig {
  const defaults: ApiKeyConfig = {
    finnhubKey: (import.meta.env.VITE_FINNHUB_API_KEY || '').trim() || OPEN_PUBLIC_ENDPOINTS.yahooQuotes,
    twelveDataKey: (import.meta.env.VITE_TWELVEDATA_API_KEY || '').trim() || OPEN_PUBLIC_ENDPOINTS.twelveDataDemoKey,
    polygonKey: (import.meta.env.VITE_POLYGON_API_KEY || '').trim() || OPEN_PUBLIC_ENDPOINTS.binanceRest,
    newsApiKey: (import.meta.env.VITE_MARKETAUX_API_KEY || '').trim() || OPEN_PUBLIC_ENDPOINTS.liveNews,
    geminiKey: '',
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        finnhubKey: sanitizeStoredValue(parsed.finnhubKey, defaults.finnhubKey),
        twelveDataKey: sanitizeStoredValue(parsed.twelveDataKey, defaults.twelveDataKey),
        polygonKey: sanitizeStoredValue(parsed.polygonKey, defaults.polygonKey),
        newsApiKey: sanitizeStoredValue(parsed.newsApiKey, defaults.newsApiKey),
        geminiKey: sanitizeStoredValue(parsed.geminiKey, defaults.geminiKey),
      };
    }
  } catch (err) {
    console.warn('Failed to load API config from localStorage:', err);
  }

  return defaults;
}

export function saveApiKeys(config: Partial<ApiKeyConfig>): void {
  try {
    const current = getStoredApiKeys();
    const updated = { ...current, ...config };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    rateLimitedKeys.clear();
    window.dispatchEvent(new Event('api_keys_updated'));
  } catch (err) {
    console.error('Failed to save API config:', err);
  }
}

export function getApiKey(provider: keyof ApiKeyConfig, allowPublicMarker = false): string {
  const keysConfig = getStoredApiKeys();
  const rawValue = keysConfig[provider] || '';
  if (!rawValue) return '';

  const candidates = rawValue
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0 && (allowPublicMarker || !isPublicFreeMarker(k)));

  const now = Date.now();
  for (const candidate of candidates) {
    const blockUntil = rateLimitedKeys.get(candidate);
    if (!blockUntil || now > blockUntil) {
      return candidate;
    }
  }

  return '';
}

export function markKeyRateLimited(provider: keyof ApiKeyConfig, key: string, durationMs = 180000): void {
  if (!key || isPublicFreeMarker(key)) return;
  rateLimitedKeys.set(key, Date.now() + durationMs);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('api_key_rate_limited', {
      detail: { provider, key }
    }));
  }
}
