import { Candle, Timeframe } from '../types';
import { getApiUrl } from '../utils/apiConfig';
import { fetchBinanceCandles, toBinancePair } from './realtimeMarket';
import { fetchYahooFinanceCandles, resolveClientYahooSymbol } from './yahooFinance';
import { fetchNativePublicQuotes, shouldUseNativeDirectFeeds } from './nativeApiFallback';

export interface UnifiedCandleResult {
  candles: Candle[];
  provider: string;
  isFailover: boolean;
}

export interface LiveQuoteResult {
  symbol: string;
  price: number;
  change24h: number;
  change24hAmount: number;
  high24h: number;
  low24h: number;
  volume24h: string;
  marketTime?: number;
  provider?: string;
}

const KRAKEN_PAIR_MAP: Record<string, string> = {
  'BTC/USD': 'XXBTZUSD',
  'ETH/USD': 'XETHZUSD',
  'SOL/USD': 'SOLUSD',
  'XRP/USD': 'XXRPZUSD',
  'DOGE/USD': 'XDGUSD',
  'ADA/USD': 'ADAUSD',
  'AVAX/USD': 'AVAXUSD',
  'LINK/USD': 'LINKUSD',
  'DOT/USD': 'DOTUSD',
  'XAU/USD': 'PAXGUSD',
  'EUR/USD': 'ZEURZUSD',
  'GBP/USD': 'ZGBPZUSD',
  'USD/JPY': 'ZUSDZJPY',
  'AUD/USD': 'AUDUSD',
  'USD/CAD': 'ZUSDZCAD',
};

const KRAKEN_INTERVAL_MAP: Record<Timeframe, number> = {
  '1m': 1,
  '5m': 5,
  '15m': 15,
  '1h': 60,
  '4h': 240,
  '1D': 1440,
};

/**
 * Fetch real historical candles from Kraken Public REST API (100% Free, Open, Keyless)
 */
async function fetchKrakenPublicCandles(
  symbol: string,
  timeframe: Timeframe,
  beforeUnixSec?: number
): Promise<Candle[] | null> {
  const pair = KRAKEN_PAIR_MAP[symbol];
  if (!pair) return null;

  const interval = KRAKEN_INTERVAL_MAP[timeframe] || 15;
  try {
    let url = `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${interval}`;
    if (beforeUnixSec && Number.isFinite(beforeUnixSec)) {
      const lookbackSec = 300 * interval * 60;
      url += `&since=${Math.max(0, Math.floor(beforeUnixSec) - lookbackSec)}`;
    }
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.error?.length > 0 || !json?.result) return null;

    const pairKey = Object.keys(json.result).find((k) => k !== 'last');
    if (!pairKey || !Array.isArray(json.result[pairKey])) return null;

    let rows = json.result[pairKey];
    if (beforeUnixSec && Number.isFinite(beforeUnixSec)) {
      rows = rows.filter((r: any) => Number(r[0]) < beforeUnixSec);
    }

    const candles: Candle[] = rows.slice(-400).map((row: any) => {
      const time = Number(row[0]);
      const dt = new Date(time * 1000);
      const dayMonth = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      const clock = dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const timeStr = timeframe === '1D'
        ? dt.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' })
        : `${dayMonth} ${clock}`;

      return {
        time,
        timeStr,
        open: parseFloat(row[1]),
        high: parseFloat(row[2]),
        low: parseFloat(row[3]),
        close: parseFloat(row[4]),
        volume: Math.round(parseFloat(row[6]) || 0),
      };
    });

    return candles.length > 0 ? candles : null;
  } catch {
    return null;
  }
}

export type FeedSourceType = 'tradingview' | 'binance' | 'multiexchange';

/**
 * Main Unified Candle Fetcher - 100% Real-Time Market Data (Zero synthetic/generic candles)
 */
export async function fetchUnifiedCandles(
  symbol: string,
  timeframe: Timeframe = '15m',
  _unusedCurrentPrice?: number,
  _unusedDecimals = 2,
  feedSource: FeedSourceType = 'multiexchange',
  forceRefresh = false
): Promise<UnifiedCandleResult> {
  const isBinanceSupported = Boolean(toBinancePair(symbol));

  // 1. Try Binance Public API (100% free, open, real-time, no key required)
  if (isBinanceSupported && (feedSource === 'binance' || feedSource === 'multiexchange' || feedSource === 'tradingview')) {
    const binanceCandles = await fetchBinanceCandles(symbol, timeframe, 500);
    if (binanceCandles && binanceCandles.length > 0) {
      return {
        candles: binanceCandles,
        provider: 'Binance Public API (Temps Réel)',
        isFailover: false,
      };
    }
  }

  // 2. Try Yahoo Finance Public Chart API (keyless via /api/public-candles + direct fallback)
  const yahooCandles = await fetchYahooFinanceCandles(symbol, timeframe, undefined, forceRefresh);
  if (yahooCandles && yahooCandles.length > 0) {
    return {
      candles: yahooCandles,
      provider: 'Yahoo Finance Public API (Temps Réel)',
      isFailover: false,
    };
  }

  // 3. Try Kraken Public API (100% free, open, keyless)
  const krakenCandles = await fetchKrakenPublicCandles(symbol, timeframe);
  if (krakenCandles && krakenCandles.length > 0) {
    return {
      candles: krakenCandles,
      provider: 'Kraken Public API (Temps Réel)',
      isFailover: false,
    };
  }

  return {
    candles: [],
    provider: 'Flux temps réel indisponible',
    isFailover: true,
  };
}

/**
 * Batch fetch real-time market quotes from open public Yahoo Finance proxy
 */
export async function fetchPublicQuotes(
  symbols: string[],
  forceRefresh = false
): Promise<Record<string, LiveQuoteResult>> {
  if (!symbols || symbols.length === 0) return {};
  if (shouldUseNativeDirectFeeds()) {
    try {
      return (await fetchNativePublicQuotes(symbols, resolveClientYahooSymbol, forceRefresh)) as Record<
        string,
        LiveQuoteResult
      >;
    } catch {
      return {};
    }
  }
  try {
    const chunkSize = 35;
    const merged: Record<string, LiveQuoteResult> = {};
    for (let i = 0; i < symbols.length; i += chunkSize) {
      const slice = symbols.slice(i, i + chunkSize);
      const url = getApiUrl(
        `/api/public-quotes?symbols=${encodeURIComponent(slice.join(','))}${forceRefresh ? '&refresh=1' : ''}`
      );
      const res = await fetch(url, {
        cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined,
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.quotes && typeof json.quotes === 'object') {
          Object.assign(merged, json.quotes);
        }
      }
    }
    return merged;
  } catch {
    return {};
  }
}
