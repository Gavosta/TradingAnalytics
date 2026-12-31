import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { NewsItem } from '../types';
import { deduplicateNewsWithLanguagePriority } from '../utils/newsDedup';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Returns true inside a standalone native Capacitor app (Android/iOS)
 * when no external VITE_API_BASE_URL backend is configured.
 * Uses CapacitorHttp directly (never globally patched) so Firebase Auth & Google Drive OAuth stay untouched.
 */
export function shouldUseNativeDirectFeeds(): boolean {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim();
  return Capacitor.isNativePlatform() && !baseUrl;
}

async function nativeGetText(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6000
): Promise<{ ok: boolean; status: number; text: string }> {
  try {
    const res = await CapacitorHttp.get({
      url,
      headers: { 'User-Agent': DEFAULT_UA, ...headers },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      responseType: 'text',
    });
    const text = typeof res.data === 'string' ? res.data : res.data != null ? JSON.stringify(res.data) : '';
    return { ok: res.status >= 200 && res.status < 300, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: '' };
  }
}

async function nativeGetJson<T = any>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 6000
): Promise<{ ok: boolean; status: number; data: T | null }> {
  try {
    const res = await CapacitorHttp.get({
      url,
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json', ...headers },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    const ok = res.status >= 200 && res.status < 300;
    if (!ok) return { ok: false, status: res.status, data: null };
    if (typeof res.data === 'string') {
      try {
        return { ok: true, status: res.status, data: JSON.parse(res.data) as T };
      } catch {
        return { ok: false, status: res.status, data: null };
      }
    }
    return { ok: true, status: res.status, data: (res.data ?? null) as T | null };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

// ---------------------------------------------------------------------------
// 1. Yahoo Finance Public Quotes & Charts (native HTTP bypasses WebView CORS)
// ---------------------------------------------------------------------------
export async function nativeFetchYahooChartRaw(yahooSym: string, queryParams: string): Promise<any | null> {
  for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSym)}?${queryParams}`;
    const res = await nativeGetJson<any>(url, {}, 5500);
    const result = res.ok ? res.data?.chart?.result?.[0] : null;
    if (result) return result;
  }
  return null;
}

const nativeQuotesCache = new Map<string, { data: any; timestamp: number }>();

export async function fetchNativePublicQuotes(
  symbols: string[],
  resolveYahooSymbol: (symbol: string) => string,
  forceRefresh = false
): Promise<Record<string, any>> {
  const now = Date.now();
  const quotes: Record<string, any> = {};
  const missing: string[] = [];

  for (const sym of symbols) {
    const cached = nativeQuotesCache.get(sym);
    if (!forceRefresh && cached && now - cached.timestamp < 8000) {
      quotes[sym] = cached.data;
    } else {
      missing.push(sym);
    }
  }

  const concurrency = 8;
  for (let i = 0; i < missing.length; i += concurrency) {
    const batch = missing.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (sym) => {
        const yahooSym = resolveYahooSymbol(sym);
        const symbolsToTry = yahooSym === 'DX-Y.NYB' ? [yahooSym, 'DX=F'] : [yahooSym];
        for (const ySym of symbolsToTry) {
          const result = await nativeFetchYahooChartRaw(ySym, 'interval=1d&range=5d');
          if (!result) continue;
          const meta = result.meta || {};
          const quoteBlock = result.indicators?.quote?.[0] || {};
          const closes: number[] = (quoteBlock.close || []).filter(
            (v: any) => typeof v === 'number' && !Number.isNaN(v) && v > 0
          );
          const highs: number[] = (quoteBlock.high || []).filter(
            (v: any) => typeof v === 'number' && !Number.isNaN(v)
          );
          const lows: number[] = (quoteBlock.low || []).filter(
            (v: any) => typeof v === 'number' && !Number.isNaN(v)
          );
          const vols: number[] = (quoteBlock.volume || []).filter(
            (v: any) => typeof v === 'number' && !Number.isNaN(v)
          );

          const price = Number(meta.regularMarketPrice || closes[closes.length - 1] || 0);
          if (!price || Number.isNaN(price)) continue;

          const prevClose = Number(
            meta.chartPreviousClose ||
              meta.previousClose ||
              (closes.length >= 2 ? closes[closes.length - 2] : price)
          );
          const changeAmount = price - prevClose;
          const changePct = prevClose > 0 ? (changeAmount / prevClose) * 100 : 0;
          const high24h = Number(meta.regularMarketDayHigh || highs[highs.length - 1] || price);
          const low24h = Number(meta.regularMarketDayLow || lows[lows.length - 1] || price);
          const rawVol = Number(meta.regularMarketVolume || vols[vols.length - 1] || 0);

          let volume24h = 'Live';
          if (rawVol >= 1e9) volume24h = `$${(rawVol / 1e9).toFixed(1)}B`;
          else if (rawVol >= 1e6) volume24h = `$${(rawVol / 1e6).toFixed(1)}M`;
          else if (rawVol >= 1e3) volume24h = `${(rawVol / 1e3).toFixed(1)}K`;

          const quotePayload = {
            symbol: sym,
            price,
            change24h: Number(changePct.toFixed(2)),
            change24hAmount: Number(changeAmount.toFixed(5)),
            high24h,
            low24h,
            volume24h,
            marketTime: meta.regularMarketTime || Math.floor(Date.now() / 1000),
            provider: 'Yahoo Finance Real-Time',
          };
          quotes[sym] = quotePayload;
          nativeQuotesCache.set(sym, { data: quotePayload, timestamp: Date.now() });
          break;
        }
      })
    );
  }

  return quotes;
}

// ---------------------------------------------------------------------------
// 2. Real-Time FX Exchange Rates (USD base)
// ---------------------------------------------------------------------------
let nativeFxCache: { rates: Record<string, number>; source: string; updatedAt: string; timestamp: number } | null =
  null;

export async function fetchNativeFxRates(
  forceRefresh = false
): Promise<{ rates: Record<string, number>; source: string; updatedAt: string } | null> {
  const now = Date.now();
  if (!forceRefresh && nativeFxCache && now - nativeFxCache.timestamp < 5 * 60_000) {
    return nativeFxCache;
  }

  const providers = [
    {
      name: 'Open ER-API (Live FX)',
      url: 'https://open.er-api.com/v6/latest/USD',
      extract: (json: any) => json?.rates,
    },
    {
      name: 'Frankfurter ECB (Live FX)',
      url: 'https://api.frankfurter.app/latest?from=USD',
      extract: (json: any) => ({ USD: 1.0, ...(json?.rates || {}) }),
    },
  ];

  for (const p of providers) {
    const res = await nativeGetJson<any>(p.url, {}, 5500);
    if (!res.ok || !res.data) continue;
    const rates = p.extract(res.data);
    if (rates && typeof rates.EUR === 'number') {
      nativeFxCache = {
        rates: { USD: 1.0, ...rates },
        source: p.name,
        updatedAt: new Date().toISOString(),
        timestamp: now,
      };
      return nativeFxCache;
    }
  }

  return nativeFxCache;
}

// ---------------------------------------------------------------------------
// 3. Economic Calendar (Official Forex Factory + TradingView Live Actuals)
// ---------------------------------------------------------------------------
let nativeCachedFF: any[] | null = null;
let nativeLastFFTime = 0;
let nativeFFCooldownUntil = 0;
let nativeCachedTV: any[] | null = null;
let nativeLastTVTime = 0;
let nativeCachedMerged: { source: string; syncedAt: string; events: any[] } | null = null;
let nativeLastMergedTime = 0;

function formatTVValue(val: number | null | undefined, unit?: string, scale?: string): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '';
  const num = Number(val);
  let formatted =
    Math.abs(num) >= 100
      ? num.toFixed(1).replace(/\.0$/, '')
      : Number.isInteger(num)
      ? String(num)
      : num.toFixed(2).replace(/0$/, '');
  if (scale && !formatted.endsWith(scale)) formatted += scale;
  if (unit && !formatted.endsWith(unit)) {
    formatted += unit === '%' ? '%' : ` ${unit}`;
  }
  return formatted;
}

function normalizeTitleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length > 2 &&
        !['the', 'and', 'for', 'mom', 'yoy', 'qoq', 'index', 'rate', 'prelim', 'final', 'flash'].includes(w)
    );
}

function tvCountryToCurrency(ev: any): string {
  if (ev.currency && typeof ev.currency === 'string') return ev.currency.toUpperCase();
  const map: Record<string, string> = {
    US: 'USD',
    EU: 'EUR',
    DE: 'EUR',
    FR: 'EUR',
    IT: 'EUR',
    ES: 'EUR',
    GB: 'GBP',
    JP: 'JPY',
    CA: 'CAD',
    AU: 'AUD',
    NZ: 'NZD',
    CH: 'CHF',
    CN: 'CNY',
  };
  return map[String(ev.country || '').toUpperCase()] || String(ev.country || 'USD').toUpperCase();
}

function mapTVEventToFF(ev: any): any {
  const currency = tvCountryToCurrency(ev);
  const imp = Number(ev.importance);
  const impact = imp >= 1 ? 'High' : imp === 0 ? 'Medium' : 'Low';
  const unit = typeof ev.unit === 'string' ? ev.unit : '';
  const scale = typeof ev.scale === 'string' ? ev.scale : '';
  return {
    title: String(ev.title || '').trim(),
    country: currency,
    date: String(ev.date || ''),
    impact,
    forecast: formatTVValue(ev.forecast, unit, scale),
    previous: formatTVValue(ev.previous, unit, scale),
    actual: formatTVValue(ev.actual, unit, scale),
    sourceProvider: 'tradingview',
  };
}

export async function fetchNativeEconomicCalendar(
  forceRefresh = false
): Promise<{ source: string; syncedAt: string; events: any[] }> {
  const now = Date.now();
  if (!forceRefresh && nativeCachedMerged && now - nativeLastMergedTime < 20_000 && nativeCachedMerged.events.length > 0) {
    return nativeCachedMerged;
  }

  const ffStaleThreshold = forceRefresh ? 5 * 60_000 : 15 * 60_000;
  if ((!nativeCachedFF || now - nativeLastFFTime >= ffStaleThreshold) && now >= nativeFFCooldownUntil) {
    const ffUrls = [
      'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
      'https://nfs.faireconomy.media/ff_calendar_nextweek.json',
    ];
    const combinedFF: any[] = [];
    for (let i = 0; i < ffUrls.length; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 300));
      const res = await nativeGetJson<any[]>(ffUrls[i], {}, 6000);
      if (res.status === 429) {
        nativeFFCooldownUntil = now + 5 * 60_000;
        break;
      }
      if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
        combinedFF.push(...res.data);
      }
    }
    if (combinedFF.length > 0) {
      nativeCachedFF = combinedFF;
      nativeLastFFTime = now;
    }
  }

  if (forceRefresh || !nativeCachedTV || now - nativeLastTVTime >= 2 * 60_000) {
    const fromDate = new Date(now - 7 * 24 * 3600_000).toISOString();
    const toDate = new Date(now + 35 * 24 * 3600_000).toISOString();
    const tvUrl = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}&countries=US,EU,DE,FR,GB,JP,CA,AU,NZ,CH,CN`;
    const tvRes = await nativeGetJson<any>(
      tvUrl,
      { Origin: 'https://www.tradingview.com', Referer: 'https://www.tradingview.com/' },
      6500
    );
    if (tvRes.ok && Array.isArray(tvRes.data?.result) && tvRes.data.result.length > 0) {
      nativeCachedTV = tvRes.data.result;
      nativeLastTVTime = now;
    }
  }

  const tvMapped = (nativeCachedTV || []).map(mapTVEventToFF);
  let mergedEvents: any[] = [];
  let sourceLabel = 'synchronized_macro_engine';

  if (nativeCachedFF && nativeCachedFF.length > 0) {
    let ffMaxMs = -Infinity;
    const enrichedFF = nativeCachedFF.map((ffEvt) => {
      const ffTimeMs = new Date(ffEvt.date).getTime();
      if (!Number.isNaN(ffTimeMs) && ffTimeMs > ffMaxMs) ffMaxMs = ffTimeMs;

      const ffCurr = String(ffEvt.country || '').toUpperCase();
      const ffTokens = normalizeTitleTokens(String(ffEvt.title || ''));
      let matchedActual = ffEvt.actual ? String(ffEvt.actual) : '';

      if (!matchedActual && tvMapped.length > 0 && !Number.isNaN(ffTimeMs)) {
        let bestScore = 0;
        let bestActual = '';
        for (const tvEvt of tvMapped) {
          if (tvEvt.country !== ffCurr || !tvEvt.actual) continue;
          const tvTimeMs = new Date(tvEvt.date).getTime();
          if (Number.isNaN(tvTimeMs) || Math.abs(tvTimeMs - ffTimeMs) > 20 * 60_000) continue;
          const tvTokens = normalizeTitleTokens(tvEvt.title);
          const overlap = ffTokens.filter((t) => tvTokens.some((tt) => tt.includes(t) || t.includes(tt))).length;
          const prevMatch =
            ffEvt.previous &&
            tvEvt.previous &&
            String(ffEvt.previous).replace(/[^0-9.-]/g, '') === String(tvEvt.previous).replace(/[^0-9.-]/g, '');
          const score = overlap * 2 + (prevMatch ? 2 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestActual = tvEvt.actual;
          }
        }
        if (bestScore >= 2) matchedActual = bestActual;
      }

      return { ...ffEvt, actual: matchedActual, sourceProvider: 'forexfactory' };
    });

    const extraFutureTV = tvMapped.filter((tvEvt) => {
      const tMs = new Date(tvEvt.date).getTime();
      return !Number.isNaN(tMs) && ffMaxMs > 0 && tMs > ffMaxMs + 12 * 3600_000;
    });

    mergedEvents = [...enrichedFF, ...extraFutureTV];
    sourceLabel = 'live_forex_factory';
  } else if (tvMapped.length > 0) {
    mergedEvents = tvMapped;
    sourceLabel = 'live_tradingview_calendar';
  }

  if (mergedEvents.length > 0) {
    mergedEvents = mergedEvents
      .map((evt) => {
        const dt = new Date(evt.date);
        if (Number.isNaN(dt.getTime())) return null;
        return { ...evt, date: dt.toISOString() };
      })
      .filter(Boolean);
    mergedEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const syncedAt = new Date().toISOString();
    nativeCachedMerged = { source: sourceLabel, syncedAt, events: mergedEvents };
    nativeLastMergedTime = now;
    return nativeCachedMerged;
  }

  return { source: 'synchronized_macro_engine', syncedAt: new Date().toISOString(), events: [] };
}

// ---------------------------------------------------------------------------
// 4. Financial RSS News Aggregator (FR / EN / ALL)
// ---------------------------------------------------------------------------
const nativeNewsCacheByKey: Record<string, { items: NewsItem[]; lang: string; syncedAt: string; timestamp: number }> =
  {};

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;|&#160;|&#xA0;/gi, ' ')
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, '-')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '...')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : '';
}

function extractXmlImage(block: string): string | null {
  const candidates: string[] = [];

  for (const m of block.matchAll(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/gi)) {
    if (m[1]) candidates.push(m[1]);
  }
  for (const m of block.matchAll(/<enclosure\b([^>]*)>/gi)) {
    const attrs = m[1] || '';
    const urlMatch = attrs.match(/\burl=["']([^"']+)["']/i);
    if (!urlMatch?.[1]) continue;
    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    if ((typeMatch && /^image\//i.test(typeMatch[1])) || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(urlMatch[1])) {
      candidates.push(urlMatch[1]);
    }
  }
  const decodedBlock = block
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
  for (const m of decodedBlock.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    if (m[1]) candidates.push(m[1]);
  }

  for (const raw of candidates) {
    let url = raw.replace(/&amp;/g, '&').trim();
    if (/^https?%3A%2F%2F/i.test(url)) {
      try {
        url = decodeURIComponent(url);
      } catch {
        continue;
      }
    }
    if (!/^https?:\/\//i.test(url)) continue;
    if (/content-media\.investing\.com/i.test(url)) continue;
    if (/(pixel|tracker|spacer|1x1|feedburner|doubleclick)/i.test(url)) continue;
    if (url.startsWith('http://')) url = url.replace(/^http:\/\//i, 'https://');
    if (/ichef\.bbci\.co\.uk\/ace\/standard\/240\//i.test(url)) {
      url = url.replace(/\/ace\/standard\/240\//i, '/ace/standard/800/');
    }
    return url;
  }
  return null;
}

function inferNewsSentiment(text: string): {
  label: 'Bullish' | 'Somewhat-Bullish' | 'Neutral' | 'Somewhat-Bearish' | 'Bearish';
  score: number;
} {
  const lower = text.toLowerCase();
  if (/(surge|jump|soar|rally|record|boom|hausse|bondit|sommet|rebond)/.test(lower)) {
    return { label: 'Bullish', score: 0.55 };
  }
  if (/(rise|gain|climb|growth|positive|beat|progresse|croissance|reprise)/.test(lower)) {
    return { label: 'Somewhat-Bullish', score: 0.25 };
  }
  if (/(plunge|crash|drop|tumble|selloff|chute|plonge|krach|effondr)/.test(lower)) {
    return { label: 'Bearish', score: -0.55 };
  }
  if (/(fall|decline|slip|dip|worry|risk|inflation|baisse|repli|crainte)/.test(lower)) {
    return { label: 'Somewhat-Bearish', score: -0.25 };
  }
  return { label: 'Neutral', score: 0 };
}

function detectNewsTickers(text: string): string[] {
  const lower = text.toLowerCase();
  const checks: Array<[string, string[]]> = [
    ['BTC', ['bitcoin', 'btc']],
    ['ETH', ['ethereum', 'eth']],
    ['SOL', ['solana']],
    ['NAS100', ['nasdaq', 'nas100', 'qqq']],
    ['US500', ['s&p 500', 's&p500', 'sp500', 'wall street']],
    ['US30', ['dow jones', 'dow ']],
    ['CAC40', ['cac 40', 'cac40', 'paris']],
    ['GER40', ['dax', 'francfort', 'frankfurt']],
    ['NVDA', ['nvidia', 'nvda']],
    ['AAPL', ['apple', 'aapl']],
    ['TSLA', ['tesla', 'tsla']],
    ['MSFT', ['microsoft', 'msft']],
    ['AMZN', ['amazon', 'amzn']],
    ['GOOGL', ['google', 'alphabet', 'googl']],
    ['META', ['meta', 'facebook']],
    ['EUR/USD', ['eur/usd', 'euro', 'bce', 'ecb']],
    ['USDX', ['dollar', 'fed', 'fomc', 'powell', 'dxy']],
    ['GOLD', ['gold', 'or ', 'xau']],
    ['OIL', ['oil', 'pétrole', 'crude', 'wti', 'brent', 'opec', 'opep']],
  ];
  const matched = checks.filter(([, words]) => words.some((w) => lower.includes(w))).map(([t]) => t);
  return matched.length > 0 ? matched : ['MARKET'];
}

function parseRssDate(raw: string): Date {
  const s = (raw || '').trim();
  if (!s) return new Date(NaN);
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return new Date(`${s.replace(' ', 'T')}Z`);
  }
  return new Date(s);
}

function pickYahooThumbnailUrl(thumbnail: any): string | null {
  const resolutions = Array.isArray(thumbnail?.resolutions) ? thumbnail.resolutions : [];
  if (resolutions.length === 0) return null;
  const usable = resolutions
    .filter((r: any) => typeof r?.url === 'string' && /^https?:\/\//i.test(r.url))
    .map((r: any) => ({
      url: String(r.url).replace(/^http:\/\//i, 'https://').trim(),
      width: Number(r.width) || 0,
      tag: String(r.tag || '').toLowerCase(),
    }))
    .filter((r: any) => !/(pixel|tracker|spacer|1x1|sad-panda)/i.test(r.url));
  if (usable.length === 0) return null;
  const medium = usable.filter((r: any) => r.width >= 360 && r.width <= 1600).sort((a: any, b: any) => b.width - a.width);
  if (medium.length > 0) return medium[0].url;
  const original = usable.find((r: any) => r.tag === 'original' || r.width >= 400);
  if (original) return original.url;
  const largest = usable.sort((a: any, b: any) => b.width - a.width)[0];
  return largest && largest.width >= 200 ? largest.url : null;
}

function normalizeYahooTicker(sym: string): string {
  const clean = String(sym || '').trim().toUpperCase();
  if (clean === '^GSPC') return 'US500';
  if (clean === '^IXIC') return 'NAS100';
  if (clean === '^DJI') return 'US30';
  if (clean === '^FCHI') return 'CAC40';
  if (clean === '^GDAXI') return 'GER40';
  if (clean === 'CL=F' || clean === 'BZ=F') return 'OIL';
  if (clean === 'GC=F') return 'GOLD';
  if (clean === 'SI=F') return 'SILVER';
  if (clean === 'EURUSD=X') return 'EUR/USD';
  if (clean === 'BTC-USD') return 'BTC';
  if (clean === 'ETH-USD') return 'ETH';
  if (clean === 'SOL-USD') return 'SOL';
  return clean.replace(/=X$|-USD$/, '');
}

async function fetchNativeYahooSearchNews(
  query: string,
  feedLang: 'fr' | 'en',
  now: number,
  maxAgeMs: number,
  maxFutureMs: number
): Promise<Array<NewsItem & { _pubMs: number }>> {
  const yLang = feedLang === 'fr' ? 'fr-FR' : 'en-US';
  const yRegion = feedLang === 'fr' ? 'FR' : 'US';
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    query
  )}&newsCount=20&quotesCount=0&lang=${yLang}&region=${yRegion}`;
  const res = await nativeGetJson<any>(url, {}, 5500);
  if (!res.ok || !Array.isArray(res.data?.news)) return [];
  const items: Array<NewsItem & { _pubMs: number }> = [];
  for (const n of res.data.news) {
    const title = String(n?.title || '').trim();
    const link = String(n?.link || '').trim();
    const pubSec = Number(n?.providerPublishTime);
    if (!title || !/^https?:\/\//i.test(link) || !Number.isFinite(pubSec) || pubSec <= 0) continue;
    const pubMs = pubSec * 1000;
    if (now - pubMs > maxAgeMs || pubMs - now > maxFutureMs) continue;
    const publisher = String(n?.publisher || '').trim() || (feedLang === 'fr' ? 'Yahoo Finance FR' : 'Yahoo Finance');
    const bannerImage = pickYahooThumbnailUrl(n?.thumbnail);
    const sent = inferNewsSentiment(title);
    const related = Array.isArray(n?.relatedTickers)
      ? n.relatedTickers.map((t: any) => normalizeYahooTicker(String(t))).filter(Boolean)
      : [];
    const tickers = Array.from(new Set([...related, ...detectNewsTickers(title)])).slice(0, 6);
    const displaySource = publisher.toLowerCase().includes('yahoo') ? publisher : `${publisher} · Yahoo Finance`;
    const stableSlug = title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 48);
    items.push({
      id: `yf-${n?.uuid || `${stableSlug}-${Math.floor(pubMs / 60000)}`}`,
      title,
      url: link,
      time_published: new Date(pubMs).toISOString(),
      authors: [publisher],
      summary: title,
      banner_image: bannerImage,
      source: displaySource,
      lang: feedLang,
      overall_sentiment_score: sent.score,
      overall_sentiment_label: sent.label,
      ticker_sentiment: (tickers.length > 0 ? tickers : ['MARKET']).map((t) => ({
        ticker: t,
        relevance_score: '0.9',
        ticker_sentiment_score: String(sent.score),
        ticker_sentiment_label: sent.label,
      })),
      _pubMs: pubMs,
    });
  }
  items.sort((a, b) => b._pubMs - a._pubMs);
  return items.slice(0, 18);
}

export async function fetchNativeNews(options: {
  lang?: string;
  preferredLang?: 'fr' | 'en';
  tickers?: string;
  forceRefresh?: boolean;
} = {}): Promise<{ items: NewsItem[]; lang: string; syncedAt: string }> {
  const rawLang = String(options.lang || 'fr').toLowerCase();
  const lang = rawLang === 'all' ? 'all' : rawLang.startsWith('en') ? 'en' : 'fr';
  const preferredLang: 'fr' | 'en' =
    options.preferredLang === 'en' ? 'en' : options.preferredLang === 'fr' ? 'fr' : lang === 'en' ? 'en' : 'fr';
  const tickersQuery = String(options.tickers || '').trim();
  const cacheKey = `${lang}:${preferredLang}:${tickersQuery.toLowerCase()}`;
  const now = Date.now();
  const cached = nativeNewsCacheByKey[cacheKey];

  if (!options.forceRefresh && cached && now - cached.timestamp < 30_000 && cached.items.length > 0) {
    return cached;
  }

  const frenchFeeds: Array<{ source: string; url: string; isAggregator?: boolean }> = [
    {
      source: 'Yahoo Finance FR',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=site:fr.finance.yahoo.com+(bourse+OR+march%C3%A9s+OR+bitcoin+OR+forex+OR+cac+OR+or)+when:2d&hl=fr&gl=FR&ceid=FR:fr',
    },
    {
      source: 'MSN Finance FR',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=site:msn.com+(bourse+OR+finance+OR+march%C3%A9s+OR+%C3%A9conomie+OR+bitcoin+OR+forex)+when:2d&hl=fr&gl=FR&ceid=FR:fr',
    },
    {
      source: 'Google Actualités FR',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=(site:fr.investing.com+OR+site:lesechos.fr+OR+site:bfmtv.com+OR+site:zonebourse.com+OR+site:boursorama.com)+when:1d&hl=fr&gl=FR&ceid=FR:fr',
    },
    {
      source: 'Google Actualités Marchés',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=(bourse+OR+nasdaq+OR+cac40+OR+bitcoin+OR+forex+OR+or+OR+p%C3%A9trole+OR+fed+OR+bce+OR+trump)+when:6h&hl=fr&gl=FR&ceid=FR:fr',
    },
    {
      source: 'Google Actualités CA',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=(bourse+OR+march%C3%A9s+OR+%C3%A9conomie+OR+bitcoin+OR+dollar)+when:1d&hl=fr&gl=CA&ceid=CA:fr',
    },
    {
      source: 'Google Actualités Crypto',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=(bitcoin+OR+ethereum+OR+crypto+OR+solana)+when:1d&hl=fr&gl=FR&ceid=FR:fr',
    },
    { source: 'Investing.com FR', url: 'https://fr.investing.com/rss/news.rss' },
    { source: 'Investing.com FR', url: 'https://fr.investing.com/rss/news_25.rss' },
    { source: 'Investing.com FR', url: 'https://fr.investing.com/rss/news_11.rss' },
    { source: 'Investing.com FR', url: 'https://fr.investing.com/rss/news_1.rss' },
    { source: 'Cointelegraph FR', url: 'https://fr.cointelegraph.com/rss' },
    { source: 'Cryptoast', url: 'https://cryptoast.fr/feed/' },
    { source: 'Journal du Coin', url: 'https://journalducoin.com/feed/' },
    { source: 'Radio-Canada Éco', url: 'https://ici.radio-canada.ca/rss/4169' },
    { source: 'La Presse Affaires', url: 'https://www.lapresse.ca/affaires/rss' },
    { source: 'BFM Économie', url: 'https://www.bfmtv.com/rss/economie/' },
  ];

  const englishFeeds: Array<{ source: string; url: string; isAggregator?: boolean }> = [
    {
      source: 'Yahoo Finance',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=site:finance.yahoo.com+(markets+OR+stocks+OR+forex+OR+fed+OR+bitcoin)+when:1d&hl=en-US&gl=US&ceid=US:en',
    },
    {
      source: 'MSN Money',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=site:msn.com/en-us/money+(stocks+OR+markets+OR+fed+OR+forex+OR+bitcoin)+when:2d&hl=en-US&gl=US&ceid=US:en',
    },
    {
      source: 'Google Finance',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=(stock+market+OR+forex+OR+bitcoin+OR+fed+OR+nasdaq)+when:6h&hl=en-US&gl=US&ceid=US:en',
    },
    { source: 'CNBC', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114' },
    { source: 'CNBC World', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362' },
    {
      source: 'Reuters',
      isAggregator: true,
      url: 'https://news.google.com/rss/search?q=site:reuters.com+(markets+OR+stocks+OR+economy+OR+fed+OR+oil+OR+gold)+when:1d&hl=en-US&gl=US&ceid=US:en',
    },
    { source: 'FinancialJuice', url: 'https://www.financialjuice.com/feed.ashx?xy=rss' },
    { source: 'Investing.com', url: 'https://www.investing.com/rss/news.rss' },
    { source: 'Investing.com', url: 'https://www.investing.com/rss/news_25.rss' },
    { source: 'MarketWatch', url: 'https://feeds.marketwatch.com/marketwatch/topstories/' },
    { source: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml' },
    { source: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
    { source: 'Decrypt', url: 'https://decrypt.co/feed' },
  ];

  type NativeFeedEntry = { source: string; url: string; isAggregator?: boolean; feedLang: 'fr' | 'en' };
  const feeds: NativeFeedEntry[] =
    lang === 'all'
      ? [
          ...frenchFeeds.map((f) => ({ ...f, feedLang: 'fr' as const })),
          ...englishFeeds.map((f) => ({ ...f, feedLang: 'en' as const })),
        ]
      : lang === 'fr'
      ? frenchFeeds.map((f) => ({ ...f, feedLang: 'fr' as const }))
      : englishFeeds.map((f) => ({ ...f, feedLang: 'en' as const }));

  if (tickersQuery) {
    const cleanQ = tickersQuery
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(' OR ');
    if (cleanQ) {
      if (lang === 'fr' || lang === 'all') {
        feeds.push({
          source: 'Google Actualités',
          isAggregator: true,
          feedLang: 'fr',
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${cleanQ}) (bourse OR finance OR crypto OR marché) when:1d`)}&hl=fr&gl=FR&ceid=FR:fr`,
        });
      }
      if (lang === 'en' || lang === 'all') {
        feeds.push({
          source: 'Google Finance',
          isAggregator: true,
          feedLang: 'en',
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${cleanQ}) (stock OR market OR crypto) when:1d`)}&hl=en-US&gl=US&ceid=US:en`,
        });
      }
    }
  }

  const maxAgeMs = 48 * 3600_000;
  const preferredAgeMs = 24 * 3600_000;
  const maxFutureMs = 2 * 60_000;
  const quoteSpamRegex =
    /cours\s+action\s+.*cotation\s+bourse|stock\s+price\s+today|live\s+quote|cotation\s+en\s+direct|\bwarrants?\b|\bdwrt\b|\bboerse\s+(?:stuttgart|frankfurt|xetra)\b|\bturbo\s+(?:call|put|infini|illimit[eé])\b|\bcertificat\s+(?:bonus|discount|capped|turbo|100%)\b|\bbourse\s+direct\b.*\bcotation\b|\s-\s*cotation\s+[a-z0-9]/i;
  const isinCodeRegex = /(?:^|[^A-Z0-9])[A-Z]{2}[0-9][A-Z0-9]{8}[0-9](?:$|[^A-Z0-9])/;

  const yahooSearchTasks: Array<{ query: string; feedLang: 'fr' | 'en' }> = [];
  if (lang === 'fr' || lang === 'all') {
    yahooSearchTasks.push({ query: '^FCHI', feedLang: 'fr' }, { query: 'NVDA', feedLang: 'fr' });
  }
  if (lang === 'en' || lang === 'all') {
    yahooSearchTasks.push(
      { query: '^GSPC', feedLang: 'en' },
      { query: '^IXIC', feedLang: 'en' },
      { query: 'CL=F', feedLang: 'en' },
      { query: 'GC=F', feedLang: 'en' },
      { query: 'EURUSD=X', feedLang: 'en' },
      { query: 'bitcoin', feedLang: 'en' }
    );
  }
  if (tickersQuery) {
    tickersQuery
      .split(',')
      .map((s) => s.replace(/[^A-Za-z0-9.\-^=]/g, '').trim())
      .filter(Boolean)
      .slice(0, 3)
      .forEach((t) => yahooSearchTasks.push({ query: t, feedLang: preferredLang }));
  }

  const [yahooResults, results] = await Promise.all([
    Promise.allSettled(
      yahooSearchTasks.map((task) => fetchNativeYahooSearchNews(task.query, task.feedLang, now, maxAgeMs, maxFutureMs))
    ),
    Promise.allSettled(
      feeds.map(async (feed) => {
      const res = await nativeGetText(
        feed.url,
        { Accept: 'application/rss+xml, application/xml, text/xml, */*' },
        5500
      );
      if (!res.ok || !res.text) return [];
      const itemBlocks = res.text.match(/<item[\s\S]*?<\/item>/gi) || [];

      const parsed = itemBlocks
        .slice(0, 60)
        .map((block, idx) => {
          const rawTitle = extractXmlTag(block, 'title');
          const sourceTag = extractXmlTag(block, 'source') || feed.source;
          let title = rawTitle
            .replace(/^FinancialJuice:\s*/i, '')
            .replace(/\s*-\s*Google (?:Actualités|News)$/i, '')
            .replace(/^actualit[eé]s?\s+(?=[A-Z0-9])/i, '')
            .trim();
          if (feed.isAggregator && sourceTag && title.endsWith(` - ${sourceTag}`)) {
            title = title.slice(0, -` - ${sourceTag}`.length).trim();
          }
          if (!title || quoteSpamRegex.test(title) || isinCodeRegex.test(title)) return null;

          const link = extractXmlTag(block, 'link') || 'https://www.google.com/finance';
          const pubDate = parseRssDate(extractXmlTag(block, 'pubDate'));
          const pubMs = pubDate.getTime();
          if (Number.isNaN(pubMs) || now - pubMs > maxAgeMs || pubMs - now > maxFutureMs) return null;

          const rawSummary = extractXmlTag(block, 'description').replace(/^FinancialJuice:\s*/i, '').trim();
          const summary = (rawSummary && rawSummary.length > 15 ? rawSummary : title).slice(0, 260);
          const sent = inferNewsSentiment(`${title} ${summary}`);
          const tickers = detectNewsTickers(`${title} ${summary}`);
          const displaySource = feed.isAggregator && sourceTag ? sourceTag : feed.source;

          const stableSlug = title
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .slice(0, 48);

          return {
            id: `rss-${stableSlug}-${Math.floor(pubMs / 60000)}`,
            title,
            url: link,
            time_published: pubDate.toISOString(),
            authors: [sourceTag],
            summary,
            banner_image: extractXmlImage(block),
            source: displaySource,
            lang: feed.feedLang,
            overall_sentiment_score: sent.score,
            overall_sentiment_label: sent.label,
            ticker_sentiment: tickers.map((t) => ({
              ticker: t,
              relevance_score: '0.9',
              ticker_sentiment_score: String(sent.score),
              ticker_sentiment_label: sent.label,
            })),
            _pubMs: pubMs,
          };
        })
        .filter(Boolean) as Array<NewsItem & { _pubMs: number }>;

      parsed.sort((a, b) => b._pubMs - a._pubMs);
      return parsed.slice(0, 18);
      })
    ),
  ]);

  const flatItems: Array<NewsItem & { _pubMs: number }> = [];
  for (const r of [...yahooResults, ...results]) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      flatItems.push(...r.value);
    }
  }

  let allItems = deduplicateNewsWithLanguagePriority(flatItems, preferredLang, (item) => item._pubMs);
  allItems.sort((a, b) => {
    const diff = b._pubMs - a._pubMs;
    if (Math.abs(diff) < 60_000) {
      const aPref = a.lang === preferredLang ? 1 : 0;
      const bPref = b.lang === preferredLang ? 1 : 0;
      if (aPref !== bPref) return bPref - aPref;
    }
    return diff;
  });
  const last24h = allItems.filter((item) => now - item._pubMs <= preferredAgeMs);
  if (last24h.length >= 20) allItems = last24h;

  const cleanedItems: NewsItem[] = allItems.slice(0, 120).map(({ _pubMs: _ignored, ...rest }) => rest);
  const payload = { items: cleanedItems, lang, syncedAt: new Date().toISOString(), timestamp: now };
  if (cleanedItems.length > 0) {
    nativeNewsCacheByKey[cacheKey] = payload;
  }
  return { items: cleanedItems, lang, syncedAt: payload.syncedAt };
}
