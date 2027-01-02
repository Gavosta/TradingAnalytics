import { getApiUrl } from '../utils/apiConfig';
import { nativeFetchYahooChartRaw, shouldUseNativeDirectFeeds } from './nativeApiFallback';

export type ChartRange = '1D' | '5D' | '1M' | '6M' | 'YTD' | '1Y' | '5Y' | 'MAX';

export interface AssetChartPoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface AssetChartData {
  symbol: string;
  yahooSymbol: string;
  name: string;
  currency: string;
  exchange: string;
  range: ChartRange;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  marketTime: number;
  provider: string;
  points: AssetChartPoint[];
  cached?: boolean;
  stale?: boolean;
}

const RANGE_TO_YAHOO: Record<ChartRange, { interval: string; range: string }> = {
  '1D': { interval: '5m', range: '1d' },
  '5D': { interval: '5m', range: '5d' },
  '1M': { interval: '1h', range: '1mo' },
  '6M': { interval: '1d', range: '6mo' },
  YTD: { interval: '1d', range: 'ytd' },
  '1Y': { interval: '1d', range: '1y' },
  '5Y': { interval: '1wk', range: '5y' },
  MAX: { interval: '1mo', range: 'max' },
};

const NATIVE_SYMBOL_MAP: Record<string, string> = {
  US30: '^DJI',
  US500: '^GSPC',
  NAS100: '^IXIC',
  GER40: '^GDAXI',
  CAC40: '^FCHI',
  UK100: '^FTSE',
  JP225: '^N225',
  USDX: 'DX-Y.NYB',
  'XAU/USD': 'GC=F',
  'XAG/USD': 'SI=F',
  'WTI/USD': 'CL=F',
  'BRENT/USD': 'BZ=F',
  'EUR/USD': 'EURUSD=X',
  'GBP/USD': 'GBPUSD=X',
  'USD/JPY': 'JPY=X',
  'USD/CAD': 'CAD=X',
  'AUD/USD': 'AUDUSD=X',
  'USD/CHF': 'CHF=X',
  'BTC/USD': 'BTC-USD',
  'ETH/USD': 'ETH-USD',
  'SOL/USD': 'SOL-USD',
  'UNI/USD': 'UNI7083-USD',
  'GRT/USD': 'GRT6719-USD',
  'TON/USD': 'TON11419-USD',
  'STX/USD': 'STX4847-USD',
  'JUP/USD': 'JUP29210-USD',
  SENSEX: '^BSESN',
  BOVESPA: '^BVSP',
  TWII: '^TWII',
  STI: '^STI',
  AEX: '^AEX',
  BEL20: '^BFX',
  OMX: '^OMX',
  MXX: '^MXX',
  JKSE: '^JKSE',
  SP100: '^OEX',
  MID400: '^MID',
  US10Y: '^TNX',
  US30Y: '^TYX',
  US5Y: '^FVX',
  US13W: '^IRX',
  OATS: 'ZO=F',
  HEATING_OIL: 'HO=F',
  GASOLINE: 'RB=F',
  CATTLE: 'LE=F',
  HOGS: 'HE=F',
};

const FIAT_CODES = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'MXN', 'ZAR', 'SEK', 'NOK',
  'TRY', 'PLN', 'BRL', 'INR', 'KRW', 'HKD', 'ILS', 'SGD', 'CNH', 'CNY', 'DKK', 'HUF',
]);

function resolveNativeYahooSymbol(cleanSym: string): string {
  if (NATIVE_SYMBOL_MAP[cleanSym]) return NATIVE_SYMBOL_MAP[cleanSym];
  if (cleanSym.includes('/')) {
    const [b, q] = cleanSym.split('/');
    if (FIAT_CODES.has(b) && FIAT_CODES.has(q)) return `${b}${q}=X`;
    return `${b}-${q}`;
  }
  if (cleanSym.length === 6 && FIAT_CODES.has(cleanSym.slice(0, 3)) && FIAT_CODES.has(cleanSym.slice(3, 6))) {
    return `${cleanSym}=X`;
  }
  return cleanSym;
}

const clientCache = new Map<string, { data: AssetChartData; ts: number }>();

export function getCachedAssetChart(symbol: string, range: ChartRange): AssetChartData | null {
  const cleanSym = symbol.trim().toUpperCase();
  if (!cleanSym) return null;
  const cached = clientCache.get(`${cleanSym}:${range}`);
  return cached?.data ?? null;
}

export async function fetchAssetChart(
  symbol: string,
  range: ChartRange,
  forceRefresh = false
): Promise<AssetChartData | null> {
  const cleanSym = symbol.trim().toUpperCase();
  if (!cleanSym) return null;

  const key = `${cleanSym}:${range}`;
  const ttlMs = range === '1D' ? 60_000 : 5 * 60_000;
  const cached = clientCache.get(key);
  if (!forceRefresh && cached && Date.now() - cached.ts < ttlMs) {
    return cached.data;
  }

  try {
    if (shouldUseNativeDirectFeeds()) {
      const ySym = resolveNativeYahooSymbol(cleanSym);
      const cfg = RANGE_TO_YAHOO[range];
      const attempts = [{ interval: cfg.interval, range: cfg.range }];
      if (range === '1D') {
        attempts.push({ interval: '5m', range: '5d' });
        attempts.push({ interval: '15m', range: '1mo' });
      } else if (range === '5D') {
        attempts.push({ interval: '15m', range: '5d' });
        attempts.push({ interval: '15m', range: '1mo' });
      }

      for (const attempt of attempts) {
        const result = await nativeFetchYahooChartRaw(ySym, `interval=${attempt.interval}&range=${attempt.range}`);
        if (!result) continue;

        const meta = result.meta || {};
        const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
        const quote = result.indicators?.quote?.[0] || {};
        let points: AssetChartPoint[] = [];
        for (let i = 0; i < timestamps.length; i++) {
          const t = timestamps[i];
          const c = quote.close?.[i];
          if (!t || c == null || Number.isNaN(Number(c)) || Number(c) <= 0) continue;
          const closeNum = Number(c);
          points.push({
            time: Number(t),
            open: quote.open?.[i] != null ? Number(quote.open[i]) : closeNum,
            high: quote.high?.[i] != null ? Number(quote.high[i]) : closeNum,
            low: quote.low?.[i] != null ? Number(quote.low[i]) : closeNum,
            close: closeNum,
            volume: Math.round(Number(quote.volume?.[i]) || 0),
          });
        }
        if (points.length < 2) continue;

        let prevBeforeSlice: number | null = null;
        const isFallback =
          (range === '1D' && attempt.range !== '1d') ||
          (range === '5D' && attempt.range !== '5d');

        if (range === '1D' && attempt.range !== '1d') {
          const lastDt = new Date(points[points.length - 1].time * 1000).toISOString().slice(0, 10);
          const firstIdx = points.findIndex(
            (p) => new Date(p.time * 1000).toISOString().slice(0, 10) === lastDt
          );
          if (firstIdx >= 0 && points.length - firstIdx >= 2) {
            prevBeforeSlice = firstIdx > 0 ? points[firstIdx - 1].close : null;
            points = points.slice(firstIdx);
          }
        } else if (range === '5D' && attempt.range === '1mo') {
          const cutoff = points[points.length - 1].time - 5 * 86400;
          const firstIdx = points.findIndex((p) => p.time >= cutoff);
          if (firstIdx >= 0 && points.length - firstIdx >= 2) {
            prevBeforeSlice = firstIdx > 0 ? points[firstIdx - 1].close : null;
            points = points.slice(firstIdx);
          }
        }

        const last = points[points.length - 1];
        const price = Number(meta.regularMarketPrice) > 0 ? Number(meta.regularMarketPrice) : last.close;
        const prev =
          range === '1D' && !isFallback && Number(meta.chartPreviousClose) > 0
            ? Number(meta.chartPreviousClose)
            : range === '1D' && Number(meta.previousClose) > 0
            ? Number(meta.previousClose)
            : isFallback && prevBeforeSlice && prevBeforeSlice > 0
            ? prevBeforeSlice
            : !isFallback && Number(meta.chartPreviousClose) > 0
            ? Number(meta.chartPreviousClose)
            : points[0].close;

        const payload: AssetChartData = {
          symbol: cleanSym,
          yahooSymbol: ySym,
          name: String(meta.longName || meta.shortName || cleanSym)
            .replace(/\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{2,4}\b/gi, '')
            .trim(),
          currency: String(meta.currency || 'USD'),
          exchange: String(meta.exchangeName || ''),
          range,
          price,
          previousClose: prev,
          change: price - prev,
          changePct: prev > 0 ? ((price - prev) / prev) * 100 : 0,
          marketTime: Number(meta.regularMarketTime) || last.time,
          provider: 'Yahoo Finance',
          points,
        };
        clientCache.set(key, { data: payload, ts: Date.now() });
        return payload;
      }
      return cached?.data ?? null;
    }

    const params = new URLSearchParams({ symbol: cleanSym, range });
    if (forceRefresh) params.set('refresh', '1');
    const res = await fetch(getApiUrl(`/api/asset-chart?${params.toString()}`), {
      cache: 'no-store',
      signal:
        typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
          ? AbortSignal.timeout(8000)
          : undefined,
    });
    if (!res.ok) return cached?.data ?? null;
    const data = (await res.json()) as AssetChartData;
    if (!Array.isArray(data?.points) || data.points.length < 2) {
      return cached?.data ?? null;
    }
    clientCache.set(key, { data, ts: Date.now() });
    return data;
  } catch {
    return cached?.data ?? null;
  }
}
