import { Candle, Timeframe } from '../types';

/**
 * Yahoo Finance Symbol Mapping for Real Exchange Data
 */
const YAHOO_SYMBOL_MAP: Record<string, string> = {
  // Indices
  'USDX': 'DX-Y.NYB',
  'DXY': 'DX-Y.NYB',
  'NAS100': 'NQ=F',
  'US30': 'YM=F',
  'US500': 'ES=F',
  'GER40': '^GDAXI',
  'UK100': '^FTSE',
  'JP225': '^N225',

  // Commodities
  'XAU/USD': 'GC=F',
  'XAG/USD': 'SI=F',
  'WTI/USD': 'CL=F',

  // Forex
  'EUR/USD': 'EURUSD=X',
  'GBP/USD': 'GBPUSD=X',
  'USD/JPY': 'JPY=X',
  'AUD/USD': 'AUDUSD=X',
  'USD/CAD': 'CAD=X',

  // Crypto
  'BTC/USD': 'BTC-USD',
  'ETH/USD': 'ETH-USD',
  'SOL/USD': 'SOL-USD',

  // Stocks
  'NVDA': 'NVDA',
  'AAPL': 'AAPL',
  'TSLA': 'TSLA',
  'MSFT': 'MSFT',
  'AMZN': 'AMZN',
  'GOOGL': 'GOOGL',
  'META': 'META',
};

const TIMEFRAME_MAP: Record<Timeframe, { interval: string; range: string }> = {
  '1m': { interval: '1m', range: '1d' },
  '5m': { interval: '5m', range: '5d' },
  '15m': { interval: '15m', range: '5d' },
  '1h': { interval: '60m', range: '1mo' },
  '4h': { interval: '60m', range: '3mo' },
  '1D': { interval: '1d', range: '1y' },
};

/**
 * Fetch real historical candles from Yahoo Finance chart API
 */
export async function fetchYahooFinanceCandles(
  symbol: string,
  timeframe: Timeframe = '15m'
): Promise<Candle[] | null> {
  const yahooSymbol = YAHOO_SYMBOL_MAP[symbol] || symbol.replace('/', '').toUpperCase();
  const { interval, range } = TIMEFRAME_MAP[timeframe] || { interval: '15m', range: '5d' };

  const symbolsToTry = (symbol === 'USDX' || symbol === 'DXY')
    ? [yahooSymbol, 'DX=F', '^NYICDX']
    : [yahooSymbol];

  for (const sym of symbolsToTry) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${interval}&range=${range}`;

    try {
      const res = await fetch(url);
      if (res.ok) {
        const parsed = parseYahooResponse(await res.json(), timeframe);
        if (parsed && parsed.length > 0) return parsed;
      }
      // Try proxy if direct fails
      const corsProxyUrl = `https://corsproxy.io/?${encodeURIComponent(url)}`;
      const proxyRes = await fetch(corsProxyUrl);
      if (proxyRes.ok) {
        const parsed = parseYahooResponse(await proxyRes.json(), timeframe);
        if (parsed && parsed.length > 0) return parsed;
      }
    } catch {
      try {
        const url2 = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${interval}&range=${range}`;
        const res2 = await fetch(url2);
        if (res2.ok) {
          const parsed = parseYahooResponse(await res2.json(), timeframe);
          if (parsed && parsed.length > 0) return parsed;
        }
      } catch {
        // Continue to next symbol attempt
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
      const volume = volumes[i] || 1000;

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
          open: Number(open.toFixed(4)),
          high: Number(high.toFixed(4)),
          low: Number(low.toFixed(4)),
          close: Number(close.toFixed(4)),
          volume: Math.round(volume),
        });
      }
    }

    return candles.length > 0 ? candles : null;
  } catch {
    return null;
  }
}
