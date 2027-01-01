import { Candle, Timeframe } from '../types';

/**
 * Symbol mapping to Binance USDT pairs for Crypto and Commodities
 */
const BINANCE_PAIR_MAP: Record<string, string> = {
  'BTC/USD': 'BTCUSDT',
  'ETH/USD': 'ETHUSDT',
  'SOL/USD': 'SOLUSDT',
  'XRP/USD': 'XRPUSDT',
  'DOGE/USD': 'DOGEUSDT',
  'BNB/USD': 'BNBUSDT',
  'ADA/USD': 'ADAUSDT',
  'AVAX/USD': 'AVAXUSDT',
  'LINK/USD': 'LINKUSDT',
  'DOT/USD': 'DOTUSDT',
  'SUI/USD': 'SUIUSDT',
  'PEPE/USD': 'PEPEUSDT',
  'SHIB/USD': 'SHIBUSDT',
  'NEAR/USD': 'NEARUSDT',
  'INJ/USD': 'INJUSDT',
  'RENDER/USD': 'RENDERUSDT',
  'TAO/USD': 'TAOUSDT',
  'APT/USD': 'APTUSDT',
  'ARB/USD': 'ARBUSDT',
  'OP/USD': 'OPUSDT',
  'AAVE/USD': 'AAVEUSDT',
  'FET/USD': 'FETUSDT',
  'XLM/USD': 'XLMUSDT',
  'HBAR/USD': 'HBARUSDT',
  'XAU/USD': 'PAXGUSDT', // PAX Gold tracks Gold spot price
  'BTC': 'BTCUSDT',
  'ETH': 'ETHUSDT',
  'SOL': 'SOLUSDT',
  'XRP': 'XRPUSDT',
  'DOGE': 'DOGEUSDT',
  'BNB': 'BNBUSDT',
  'ADA': 'ADAUSDT',
  'AVAX': 'AVAXUSDT',
  'LINK': 'LINKUSDT',
  'XAU': 'PAXGUSDT',
  'PAXG': 'PAXGUSDT',
};

const KNOWN_BINANCE_FIAT_PREFIXES = new Set([
  'EUR', 'GBP', 'AUD', 'NZD', 'USD', 'CAD', 'CHF', 'JPY',
]);

export function toBinancePair(symbol: string, category?: string): string | null {
  const upper = symbol.trim().toUpperCase();
  if (BINANCE_PAIR_MAP[upper]) return BINANCE_PAIR_MAP[upper];
  if (upper.endsWith('USDT')) return upper;

  if (upper.includes('/USD')) {
    const base = upper.split('/')[0];
    if (!KNOWN_BINANCE_FIAT_PREFIXES.has(base) && base !== 'XAG' && base !== 'WTI' && base !== 'BRENT') {
      return `${base}USDT`;
    }
  }
  if (category === 'crypto' && !upper.includes('/')) {
    return `${upper}USDT`;
  }
  return null;
}

const BINANCE_INTERVAL_MAP: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1D': '1d',
};

const BINANCE_COOLDOWN_MS = 30 * 60_000;
let binanceBlockedUntil = 0;

function isBinanceBlocked(): boolean {
  return Date.now() < binanceBlockedUntil;
}

function markBinanceBlocked(): void {
  binanceBlockedUntil = Date.now() + BINANCE_COOLDOWN_MS;
}

/**
 * Fetch real historical candles from Binance REST API (100% Free, Open, Keyless)
 * Supports pagination via endTimeSec (exclusive upper timestamp in Unix seconds)
 */
export async function fetchBinanceCandles(
  symbol: string,
  timeframe: Timeframe,
  limit = 500,
  endTimeSec?: number
): Promise<Candle[] | null> {
  if (isBinanceBlocked()) return null;
  const binanceSymbol = toBinancePair(symbol);
  if (!binanceSymbol) {
    return null;
  }

  const interval = BINANCE_INTERVAL_MAP[timeframe] || '15m';

  try {
    let url = `https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&limit=${limit}`;
    if (endTimeSec && Number.isFinite(endTimeSec)) {
      url += `&endTime=${Math.floor(endTimeSec) * 1000 - 1}`;
    }

    const res = await fetch(url);
    if (!res.ok) {
      if (res.status === 451 || res.status === 403) markBinanceBlocked();
      return null;
    }

    const rawData = await res.json();
    if (!Array.isArray(rawData) || rawData.length === 0) return null;

    const candles: Candle[] = rawData.map((item: any) => {
      const openTimeMs = item[0];
      const open = parseFloat(item[1]);
      const high = parseFloat(item[2]);
      const low = parseFloat(item[3]);
      const close = parseFloat(item[4]);
      const volume = parseFloat(item[5]);

      const dt = new Date(openTimeMs);
      const dayMonth = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      const clock = dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const timeStr = timeframe === '1D'
        ? dt.toLocaleDateString('fr-FR', { month: 'short', day: 'numeric', year: 'numeric' })
        : `${dayMonth} ${clock}`;

      return {
        time: Math.floor(openTimeMs / 1000),
        timeStr,
        open,
        high,
        low,
        close,
        volume,
      };
    });

    return candles;
  } catch {
    return null;
  }
}

/**
 * Fetch 24-hour live market ticker statistics for all crypto assets from Binance
 */
export async function fetchBinance24hTickers(): Promise<Record<string, {
  price: number;
  change24h: number;
  change24hAmount: number;
  high24h: number;
  low24h: number;
  volume24h: string;
}> | null> {
  if (isBinanceBlocked()) return null;
  try {
    const res = await fetch('https://api.binance.com/api/v3/ticker/24hr');
    if (!res.ok) {
      if (res.status === 451 || res.status === 403) markBinanceBlocked();
      return null;
    }
    const data = await res.json();
    if (!Array.isArray(data)) return null;

    const resultMap: Record<string, {
      price: number;
      change24h: number;
      change24hAmount: number;
      high24h: number;
      low24h: number;
      volume24h: string;
    }> = {};

    data.forEach((item: any) => {
      const price = parseFloat(item.lastPrice);
      const change24h = parseFloat(item.priceChangePercent);
      const change24hAmount = parseFloat(item.priceChange || '0');
      const high24h = parseFloat(item.highPrice);
      const low24h = parseFloat(item.lowPrice);
      const quoteVol = parseFloat(item.quoteVolume);

      let volFormatted = `$${(quoteVol / 1e9).toFixed(1)}B`;
      if (quoteVol < 1e9) {
        volFormatted = `$${(quoteVol / 1e6).toFixed(1)}M`;
      }

      resultMap[item.symbol] = {
        price,
        change24h,
        change24hAmount,
        high24h,
        low24h,
        volume24h: volFormatted,
      };
    });

    return resultMap;
  } catch {
    markBinanceBlocked();
    return null;
  }
}

/**
 * Connect to Binance WebSocket for continuous sub-second real-time streaming updates
 */
export function connectBinanceStream(
  symbol: string,
  timeframe: Timeframe,
  onTick: (candle: Candle, livePrice: number) => void
): () => void {
  if (isBinanceBlocked()) {
    return () => {};
  }
  const rawSymbol = toBinancePair(symbol);
  if (!rawSymbol) {
    return () => {};
  }

  const binanceSymbol = rawSymbol.toLowerCase();
  const interval = BINANCE_INTERVAL_MAP[timeframe] || '15m';

  const wsUrl = `wss://stream.binance.com:9443/ws/${binanceSymbol}@kline_${interval}`;
  let ws: WebSocket | null = null;
  let isClosed = false;

  try {
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      if (isClosed && ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };

    ws.onmessage = (event) => {
      if (isClosed) return;
      try {
        const msg = JSON.parse(event.data);
        if (msg.e === 'kline' && msg.k) {
          const k = msg.k;
          const openTimeMs = k.t;
          const open = parseFloat(k.o);
          const high = parseFloat(k.h);
          const low = parseFloat(k.l);
          const close = parseFloat(k.c);
          const volume = parseFloat(k.v);

          const dt = new Date(openTimeMs);
          const dayMonth = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
          const clock = dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          const timeStr = `${dayMonth} ${clock}`;

          const candle: Candle = {
            time: Math.floor(openTimeMs / 1000),
            timeStr,
            open,
            high,
            low,
            close,
            volume,
          };

          onTick(candle, close);
        }
      } catch (e) {
        console.error('Binance WebSocket message parse error:', e);
      }
    };

    ws.onerror = () => {
      // Silently handle connection drops; real-time polling takes over
    };
  } catch {
    // WebSocket blocked or offline
  }

  return () => {
    isClosed = true;
    if (ws) {
      const socket = ws;
      ws = null;

      try {
        if (socket.readyState === WebSocket.OPEN) {
          socket.onopen = null;
          socket.onmessage = null;
          socket.onerror = null;
          socket.onclose = null;
          socket.close(1000, 'Unsubscribe');
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => {
            try {
              socket.close(1000, 'Unsubscribe');
            } catch {
              // ignore
            }
          };
          socket.onerror = () => {};
          socket.onclose = null;
          socket.onmessage = null;
        } else {
          socket.onopen = null;
          socket.onmessage = null;
          socket.onerror = null;
          socket.onclose = null;
        }
      } catch {
        // ignore
      }
    }
  };
}
