import { Asset, Candle, Timeframe } from '../types';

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
  'BTCUSDT': 'BTCUSDT',
  'ETHUSDT': 'ETHUSDT',
  'SOLUSDT': 'SOLUSDT',
  'XRPUSDT': 'XRPUSDT',
  'DOGEUSDT': 'DOGEUSDT',
  'BNBUSDT': 'BNBUSDT',
  'ADAUSDT': 'ADAUSDT',
  'AVAXUSDT': 'AVAXUSDT',
  'LINKUSDT': 'LINKUSDT',
};

/**
 * Map application timeframes to Binance kline intervals
 */
const BINANCE_INTERVAL_MAP: Record<Timeframe, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1D': '1d',
};

/**
 * Fetch real historical candles from Binance REST API (Free, CORS-friendly, No Key required)
 */
export async function fetchBinanceCandles(
  symbol: string,
  timeframe: Timeframe,
  limit = 500
): Promise<Candle[] | null> {
  const binanceSymbol = BINANCE_PAIR_MAP[symbol] || (symbol.endsWith('USDT') ? symbol : null);
  if (!binanceSymbol) {
    return null;
  }

  const interval = BINANCE_INTERVAL_MAP[timeframe] || '15m';

  try {
    const url = `https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) return null;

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
  high24h: number;
  low24h: number;
  volume24h: string;
}> | null> {
  try {
    const res = await fetch('https://api.binance.com/api/v3/ticker/24hr');
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;

    const resultMap: Record<string, {
      price: number;
      change24h: number;
      high24h: number;
      low24h: number;
      volume24h: string;
    }> = {};

    data.forEach((item: any) => {
      const price = parseFloat(item.lastPrice);
      const change24h = parseFloat(item.priceChangePercent);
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
        high24h,
        low24h,
        volume24h: volFormatted,
      };
    });

    return resultMap;
  } catch (err) {
    console.warn('Failed to fetch Binance 24h tickers:', err);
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
  const rawSymbol = BINANCE_PAIR_MAP[symbol] || (symbol.endsWith('USDT') ? symbol : null);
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
      // Silently handle connection drops; real-time fallback polling takes over
    };
  } catch (e) {
    // Graceful fallback
  }

  // Return unsubscribe cleanup function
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
          // If still connecting, wait for open before closing to prevent "WebSocket closed without opened"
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
