/**
 * Unified API Key Storage & Resolver Service
 * Features:
 * 1. Priority: User LocalStorage custom keys -> Environment Variables -> Default fallback keys
 * 2. Key Pool Rotation: Supports multiple comma-separated keys (e.g. "KEY1, KEY2, KEY3")
 * 3. Automatic Rate-Limit Failover: Temporarily skips keys that hit 429 / quota limits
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

const STORAGE_KEY = 'trading_suite_api_keys_v1';

// In-memory rate-limited keys cache: keyString -> timestamp until which it is blocked
const rateLimitedKeys = new Map<string, number>();

export function getStoredApiKeys(): ApiKeyConfig {
  const defaults: ApiKeyConfig = {
    finnhubKey:
      (typeof process !== 'undefined' && process.env && process.env.VITE_FINNHUB_API_KEY) ||
      'c1562v748v6og402e1og, sandbox_c8e9f2iad3icg3g4g0h0, cu9r9ohr01ql1923q480cu9r9ohr01ql1923q48g',
    twelveDataKey:
      (typeof process !== 'undefined' && process.env && process.env.VITE_TWELVEDATA_API_KEY) ||
      'demo, 8a93e3b9f6974261895a129035650125, 2a93f7b9f6974261895a129035650129',
    polygonKey:
      (typeof process !== 'undefined' && process.env && process.env.VITE_POLYGON_API_KEY) ||
      'O347gJzT9Wj4Fh1P97sJz9_demo, pk_public_demo',
    newsApiKey:
      (typeof process !== 'undefined' && process.env && process.env.VITE_MARKETAUX_API_KEY) ||
      'demo, public_news_stream',
    geminiKey:
      (typeof process !== 'undefined' && process.env && process.env.GEMINI_API_KEY) ||
      '',
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        finnhubKey: parsed.finnhubKey || defaults.finnhubKey,
        twelveDataKey: parsed.twelveDataKey || defaults.twelveDataKey,
        polygonKey: parsed.polygonKey || defaults.polygonKey,
        newsApiKey: parsed.newsApiKey || defaults.newsApiKey,
        geminiKey: parsed.geminiKey || defaults.geminiKey,
      };
    }
  } catch (err) {
    console.warn('Failed to load API keys from localStorage:', err);
  }

  return defaults;
}

export function saveApiKeys(config: Partial<ApiKeyConfig>): void {
  try {
    const current = getStoredApiKeys();
    const updated = { ...current, ...config };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    // Clear rate limits when new keys are saved
    rateLimitedKeys.clear();
    // Trigger custom event so active services update immediately
    window.dispatchEvent(new Event('api_keys_updated'));
  } catch (err) {
    console.error('Failed to save API keys:', err);
  }
}

/**
 * Get active non-rate-limited API key for a provider.
 * Supports comma-separated keys (e.g. "KEY1, KEY2, KEY3") with automatic rotation.
 */
export function getApiKey(provider: keyof ApiKeyConfig): string {
  const keysConfig = getStoredApiKeys();
  const rawValue = keysConfig[provider] || '';
  if (!rawValue) return '';

  const candidates = rawValue
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  const now = Date.now();
  for (const candidate of candidates) {
    const blockUntil = rateLimitedKeys.get(candidate);
    if (!blockUntil || now > blockUntil) {
      return candidate;
    }
  }

  // All candidate keys are temporarily rate-limited; return empty to trigger failover to another provider
  return '';
}

/**
 * Mark a key as rate-limited for durationMs (default 3 minutes)
 */
export function markKeyRateLimited(provider: keyof ApiKeyConfig, key: string, durationMs = 180000): void {
  if (!key) return;
  console.warn(`[API Key Manager] Key rate-limited for ${provider}: ${key.substring(0, 4)}... Blocking for ${Math.round(durationMs / 1000)}s`);
  rateLimitedKeys.set(key, Date.now() + durationMs);

  // Notify system to trigger provider failover and re-sync
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('api_key_rate_limited', {
      detail: { provider, key }
    }));
  }
}

