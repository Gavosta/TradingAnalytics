import { Candle, Timeframe } from '../types';
import { getApiUrl } from '../utils/apiConfig';
import { nativeFetchYahooChartRaw, shouldUseNativeDirectFeeds } from './nativeApiFallback';

const YAHOO_SYMBOL_MAP: Record<string, string> = {
  USDX: 'DX-Y.NYB',
  DXY: 'DX-Y.NYB',
  DX: 'DX-Y.NYB',
  'DX1!': 'DX-Y.NYB',
  NAS100: 'NQ=F',
  US30: 'YM=F',
  US500: 'ES=F',
  GER40: '^GDAXI',
  CAC40: '^FCHI',
  UK100: '^FTSE',
  JP225: '^N225',
  JPN225: '^N225',
  TSX: '^GSPTSE',
  HSI: '^HSI',
  RUT2000: '^RUT',
  SX5E: '^STOXX50E',
  SXXP: '^STOXX',
  ASX200: '^AXJO',
  VIX: '^VIX',
  IBEX35: '^IBEX',
  FTSEMIB: 'FTSEMIB.MI',
  SMI20: '^SSMI',
  KOSPI: '^KS11',
  NIFTY50: '^NSEI',
  'XAU/USD': 'GC=F',
  XAUUSD: 'GC=F',
  XAU: 'GC=F',
  GOLD: 'GC=F',
  'XAG/USD': 'SI=F',
  XAGUSD: 'SI=F',
  XAG: 'SI=F',
  SILVER: 'SI=F',
  ARGENT: 'SI=F',
  'WTI/USD': 'CL=F',
  WTIUSD: 'CL=F',
  WTI: 'CL=F',
  USOIL: 'CL=F',
  OIL: 'CL=F',
  CRUDE: 'CL=F',
  PETROLE: 'CL=F',
  'BRENT/USD': 'BZ=F',
  BRENTUSD: 'BZ=F',
  BRENT: 'BZ=F',
  UKOIL: 'BZ=F',
  COPPER: 'HG=F',
  CUIVRE: 'HG=F',
  'XCU/USD': 'HG=F',
  XCUUSD: 'HG=F',
  XCU: 'HG=F',
  PLATINUM: 'PL=F',
  PLATINE: 'PL=F',
  'XPT/USD': 'PL=F',
  XPTUSD: 'PL=F',
  XPT: 'PL=F',
  PALLADIUM: 'PA=F',
  'XPD/USD': 'PA=F',
  XPDUSD: 'PA=F',
  XPD: 'PA=F',
  NATURAL_GAS: 'NG=F',
  NATGAS: 'NG=F',
  NGAS: 'NG=F',
  GAZ: 'NG=F',
  GAZ_NATUREL: 'NG=F',
  ALUMINUM: 'ALI=F',
  ALUMINIUM: 'ALI=F',
  WHEAT: 'ZW=F',
  BLE: 'ZW=F',
  CORN: 'ZC=F',
  MAIS: 'ZC=F',
  SOYBEANS: 'ZS=F',
  SOYBEAN: 'ZS=F',
  SOJA: 'ZS=F',
  SUGAR: 'SB=F',
  SUCRE: 'SB=F',
  COCOA: 'CC=F',
  CACAO: 'CC=F',
  COFFEE: 'KC=F',
  CAFE: 'KC=F',
  URANIUM: 'URA',
  LVMH: 'MC.PA',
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

export function resolveClientYahooSymbol(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (YAHOO_SYMBOL_MAP[upper]) return YAHOO_SYMBOL_MAP[upper];
  if (upper.includes('/')) {
    const [base, quote] = upper.split('/');
    const fiatSet = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'MXN', 'ZAR', 'SEK', 'NOK', 'TRY', 'PLN', 'BRL', 'INR', 'KRW', 'HKD', 'ILS', 'SGD', 'CNH', 'CNY', 'DKK', 'HUF', 'CZK', 'THB', 'TWD', 'IDR', 'PHP', 'MYR', 'CLP', 'COP', 'SAR', 'AED']);
    if (fiatSet.has(base) && fiatSet.has(quote)) return `${base}${quote}=X`;
    return `${base}-${quote}`;
  }
  return upper;
}

const TIMEFRAME_MAP: Record<Timeframe, { interval: string; range: string; secondsPerBar: number }> = {
  '1m': { interval: '1m', range: '1d', secondsPerBar: 60 },
  '5m': { interval: '5m', range: '5d', secondsPerBar: 300 },
  '15m': { interval: '15m', range: '5d', secondsPerBar: 900 },
  '1h': { interval: '60m', range: '1mo', secondsPerBar: 3600 },
  '4h': { interval: '60m', range: '3mo', secondsPerBar: 3600 },
  '1D': { interval: '1d', range: '2y', secondsPerBar: 86400 },
};

/**
 * Fetch real historical candles from Yahoo Finance public chart API (keyless & free)
 */
export async function fetchYahooFinanceCandles(
  symbol: string,
  timeframe: Timeframe = '15m',
  beforeUnixSec?: number,
  forceRefresh = false
): Promise<Candle[] | null> {
  if (!shouldUseNativeDirectFeeds()) {
    try {
      let query = `/api/public-candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`;
      if (beforeUnixSec && Number.isFinite(beforeUnixSec)) {
        query += `&before=${Math.floor(beforeUnixSec)}`;
      }
      if (forceRefresh) {
        query += `&refresh=1`;
      }
      const proxyUrl = getApiUrl(query);
      const proxyRes = await fetch(proxyUrl, {
        cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(6000) : undefined,
      });
      if (proxyRes.ok) {
        const json = await proxyRes.json();
        if (Array.isArray(json?.candles) && json.candles.length > 0) {
          return json.candles;
        }
      }
    } catch {
      // Try direct public endpoint if server proxy unavailable
    }
  }

  const yahooSymbol = resolveClientYahooSymbol(symbol);
  const tfConf = TIMEFRAME_MAP[timeframe] || { interval: '15m', range: '5d', secondsPerBar: 900 };
  const symbolsToTry = yahooSymbol === 'DX-Y.NYB' ? [yahooSymbol, 'DX=F', '^NYICDX'] : [yahooSymbol];

  let queryParams = `interval=${tfConf.interval}&range=${tfConf.range}`;
  if (beforeUnixSec && Number.isFinite(beforeUnixSec)) {
    const period2 = Math.floor(beforeUnixSec) - 1;
    const period1 = Math.max(0, period2 - 400 * tfConf.secondsPerBar);
    queryParams = `interval=${tfConf.interval}&period1=${period1}&period2=${period2}`;
  }

  if (shouldUseNativeDirectFeeds()) {
    for (const sym of symbolsToTry) {
      const result = await nativeFetchYahooChartRaw(sym, queryParams);
      if (result) {
        const parsed = parseYahooResponse({ chart: { result: [result] } }, timeframe);
        if (parsed && parsed.length > 0) {
          return beforeUnixSec ? parsed.filter((c) => c.time < beforeUnixSec) : parsed;
        }
      }
    }
    return null;
  }

  for (const sym of symbolsToTry) {
    for (const host of ['query1.finance.yahoo.com', 'query2.finance.yahoo.com']) {
      try {
        const url = `https://${host}/v8/finance/chart/${encodeURIComponent(sym)}?${queryParams}`;
        const res = await fetch(url);
        if (res.ok) {
          const parsed = parseYahooResponse(await res.json(), timeframe);
          if (parsed && parsed.length > 0) {
            return beforeUnixSec ? parsed.filter((c) => c.time < beforeUnixSec) : parsed;
          }
        }
      } catch {
        // Continue to next host/symbol attempt
      }
    }
  }

  return null;
}

function parseYahooResponse(data: any, timeframe: Timeframe): Candle[] | null {
  try {
    const result = data?.chart?.result?.[0];
    if (!result) return null;

    const timestamps: number[] = result.timestamp || [];
    const quote = result.indicators?.quote?.[0] || {};
    const opens: (number | null)[] = quote.open || [];
    const highs: (number | null)[] = quote.high || [];
    const lows: (number | null)[] = quote.low || [];
    const closes: (number | null)[] = quote.close || [];
    const volumes: (number | null)[] = quote.volume || [];

    if (timestamps.length === 0 || closes.length === 0) return null;

    const candles: Candle[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const time = timestamps[i];
      const open = opens[i];
      const high = highs[i];
      const low = lows[i];
      const close = closes[i];
      const volume = volumes[i] || 0;

      if (
        time &&
        open !== null && open !== undefined &&
        high !== null && high !== undefined &&
        low !== null && low !== undefined &&
        close !== null && close !== undefined &&
        !isNaN(close) && close > 0
      ) {
        const dt = new Date(time * 1000);
        const dayMonth = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
        const clock = dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const timeStr = timeframe === '1D'
          ? dt.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' })
          : `${dayMonth} ${clock}`;

        candles.push({
          time,
          timeStr,
          open: Number(open.toFixed(5)),
          high: Number(high.toFixed(5)),
          low: Number(low.toFixed(5)),
          close: Number(close.toFixed(5)),
          volume: Math.round(volume),
        });
      }
    }

    return candles.length > 0 ? candles : null;
  } catch {
    return null;
  }
}
