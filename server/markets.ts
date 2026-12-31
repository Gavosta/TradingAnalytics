import type { Express } from "express";

const MAX_CANDLES_CACHE_ENTRIES = 250;
const MAX_QUOTES_CACHE_ENTRIES = 400;
const MAX_QUOTES_PER_REQUEST = 60;
const SYMBOL_ALLOWED_REGEX = /^[A-Z0-9._^=\-/!]{1,24}$/;

const publicCandlesCache = new Map<string, { data: any[]; provider: string; timestamp: number }>();
const publicQuotesCache = new Map<string, { data: any; timestamp: number }>();
let fxRatesCache: {
  rates: Record<string, number>;
  source: string;
  updatedAt: string;
  timestamp: number;
} | null = null;
let fearGreedCache: {
  value: number;
  classification: string;
  updatedAt: string;
  source: string;
  timestamp: number;
} | null = null;

function setBoundedMap<T extends { timestamp: number }>(
  map: Map<string, T>,
  key: string,
  value: T,
  maxEntries: number
): void {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

export function evictStaleMarketCaches(): void {
  const now = Date.now();
  for (const [k, v] of publicCandlesCache.entries()) {
    if (now - v.timestamp > 10 * 60_000) publicCandlesCache.delete(k);
  }
  for (const [k, v] of publicQuotesCache.entries()) {
    if (now - v.timestamp > 5 * 60_000) publicQuotesCache.delete(k);
  }
}

const SERVER_YAHOO_SYMBOL_MAP: Record<string, string> = {
  USDX: "DX-Y.NYB",
  DXY: "DX-Y.NYB",
  DX: "DX-Y.NYB",
  "DX1!": "DX-Y.NYB",
  NAS100: "NQ=F",
  US30: "YM=F",
  US500: "ES=F",
  GER40: "^GDAXI",
  CAC40: "^FCHI",
  UK100: "^FTSE",
  JP225: "^N225",
  JPN225: "^N225",
  TSX: "^GSPTSE",
  HSI: "^HSI",
  RUT2000: "^RUT",
  SX5E: "^STOXX50E",
  SXXP: "^STOXX",
  ASX200: "^AXJO",
  VIX: "^VIX",
  IBEX35: "^IBEX",
  FTSEMIB: "FTSEMIB.MI",
  SMI20: "^SSMI",
  KOSPI: "^KS11",
  NIFTY50: "^NSEI",
  "XAU/USD": "GC=F",
  XAUUSD: "GC=F",
  XAU: "GC=F",
  GOLD: "GC=F",
  "XAG/USD": "SI=F",
  XAGUSD: "SI=F",
  XAG: "SI=F",
  SILVER: "SI=F",
  ARGENT: "SI=F",
  "WTI/USD": "CL=F",
  WTIUSD: "CL=F",
  WTI: "CL=F",
  USOIL: "CL=F",
  OIL: "CL=F",
  CRUDE: "CL=F",
  PETROLE: "CL=F",
  "BRENT/USD": "BZ=F",
  BRENTUSD: "BZ=F",
  BRENT: "BZ=F",
  UKOIL: "BZ=F",
  COPPER: "HG=F",
  CUIVRE: "HG=F",
  "XCU/USD": "HG=F",
  XCUUSD: "HG=F",
  XCU: "HG=F",
  PLATINUM: "PL=F",
  PLATINE: "PL=F",
  "XPT/USD": "PL=F",
  XPTUSD: "PL=F",
  XPT: "PL=F",
  PALLADIUM: "PA=F",
  "XPD/USD": "PA=F",
  XPDUSD: "PA=F",
  XPD: "PA=F",
  NATURAL_GAS: "NG=F",
  NATGAS: "NG=F",
  NGAS: "NG=F",
  GAZ: "NG=F",
  GAZ_NATUREL: "NG=F",
  ALUMINUM: "ALI=F",
  ALUMINIUM: "ALI=F",
  WHEAT: "ZW=F",
  BLE: "ZW=F",
  CORN: "ZC=F",
  MAIS: "ZC=F",
  SOYBEANS: "ZS=F",
  SOYBEAN: "ZS=F",
  SOJA: "ZS=F",
  SUGAR: "SB=F",
  SUCRE: "SB=F",
  COCOA: "CC=F",
  CACAO: "CC=F",
  COFFEE: "KC=F",
  CAFE: "KC=F",
  URANIUM: "URA",
  LVMH: "MC.PA",
};

const FIAT_SET = new Set([
  "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "MXN", "ZAR", "SEK", "NOK",
  "TRY", "PLN", "BRL", "INR", "KRW", "HKD", "ILS", "SGD", "CNH", "CNY", "DKK", "HUF",
  "CZK", "THB", "TWD", "IDR", "PHP", "MYR", "CLP", "COP", "SAR", "AED",
]);

function resolveYahooSymbol(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (SERVER_YAHOO_SYMBOL_MAP[upper]) {
    return SERVER_YAHOO_SYMBOL_MAP[upper];
  }
  if (upper.includes("/")) {
    const [base, quote] = upper.split("/");
    if (FIAT_SET.has(base) && FIAT_SET.has(quote)) {
      return `${base}${quote}=X`;
    }
    return `${base}-${quote}`;
  }
  return upper;
}

const SERVER_YAHOO_TF_MAP: Record<
  string,
  { interval: string; range: string; secondsPerBar: number; maxLookbackSec: number }
> = {
  "1m": { interval: "1m", range: "1d", secondsPerBar: 60, maxLookbackSec: 5 * 86400 },
  "5m": { interval: "5m", range: "5d", secondsPerBar: 300, maxLookbackSec: 25 * 86400 },
  "15m": { interval: "15m", range: "5d", secondsPerBar: 900, maxLookbackSec: 25 * 86400 },
  "1h": { interval: "60m", range: "1mo", secondsPerBar: 3600, maxLookbackSec: 180 * 86400 },
  "4h": { interval: "60m", range: "3mo", secondsPerBar: 3600, maxLookbackSec: 365 * 86400 },
  "1D": { interval: "1d", range: "2y", secondsPerBar: 86400, maxLookbackSec: 5 * 365 * 86400 },
};

async function fetchYahooChartRaw(yahooSym: string, queryParams: string): Promise<any | null> {
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSym)}?${queryParams}`;
      const fetchRes = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "application/json",
        },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(4500)
            : undefined,
      });
      if (!fetchRes.ok) continue;
      const json: any = await fetchRes.json();
      const result = json?.chart?.result?.[0];
      if (result) return result;
    } catch {
      // try next host
    }
  }
  return null;
}

function parseYahooCandlesFromResult(result: any, timeframe: string): any[] {
  const timestamps: number[] = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0] || {};
  const candles: any[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    const t = timestamps[i];
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    const v = quote.volume?.[i] ?? 0;
    if (t && o != null && h != null && l != null && c != null && !Number.isNaN(c) && c > 0) {
      const dt = new Date(t * 1000);
      const dayMonth = dt.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const clock = dt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      candles.push({
        time: t,
        timeStr:
          timeframe === "1D"
            ? dt.toLocaleDateString("fr-FR", { month: "short", day: "numeric", year: "numeric" })
            : `${dayMonth} ${clock}`,
        open: Number(Number(o).toFixed(5)),
        high: Number(Number(h).toFixed(5)),
        low: Number(Number(l).toFixed(5)),
        close: Number(Number(c).toFixed(5)),
        volume: Math.round(Number(v) || 0),
      });
    }
  }
  return candles;
}

function sanitizeSymbol(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || !SYMBOL_ALLOWED_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function registerMarketRoutes(app: Express): void {
  app.get("/api/public-candles", async (req, res) => {
    const rawSymbol = String(req.query.symbol || "BTC/USD");
    const symbol = sanitizeSymbol(rawSymbol);
    if (!symbol) {
      return res.status(400).json({ error: "Symbole invalide", candles: [] });
    }
    const timeframe = String(req.query.timeframe || "15m").trim();
    const beforeSec = req.query.before ? Number(req.query.before) : null;
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

    const cacheKey = `${symbol}:${timeframe}:${beforeSec || "latest"}`;
    const cached = publicCandlesCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.timestamp < (beforeSec ? 60000 : 8000)) {
      return res.json({ provider: cached.provider, candles: cached.data, cached: true });
    }

    const yahooSym = resolveYahooSymbol(symbol);
    const tfConf = SERVER_YAHOO_TF_MAP[timeframe] || {
      interval: "15m",
      range: "5d",
      secondsPerBar: 900,
      maxLookbackSec: 25 * 86400,
    };
    const symbolsToTry = yahooSym === "DX-Y.NYB" ? [yahooSym, "DX=F", "^NYICDX"] : [yahooSym];

    let queryParams = `interval=${tfConf.interval}&range=${tfConf.range}`;
    if (beforeSec && Number.isFinite(beforeSec) && beforeSec > 0) {
      const period2 = Math.floor(beforeSec) - 1;
      const windowBars = Math.min(400 * tfConf.secondsPerBar, tfConf.maxLookbackSec);
      const period1 = Math.max(0, period2 - windowBars);
      queryParams = `interval=${tfConf.interval}&period1=${period1}&period2=${period2}`;
    }

    for (const sym of symbolsToTry) {
      const result = await fetchYahooChartRaw(sym, queryParams);
      if (result) {
        let candles = parseYahooCandlesFromResult(result, timeframe);
        if (beforeSec && Number.isFinite(beforeSec)) {
          candles = candles.filter((c) => c.time < beforeSec);
        }
        if (candles.length > 0) {
          const provider = "Yahoo Finance Public API (Libre)";
          setBoundedMap(
            publicCandlesCache,
            cacheKey,
            { data: candles, provider, timestamp: Date.now() },
            MAX_CANDLES_CACHE_ENTRIES
          );
          return res.json({ provider, candles, cached: false });
        }
      }
    }

    return res.status(404).json({ error: "No public candles available for symbol", candles: [] });
  });

  // Real-time batch quotes endpoint (bounded to MAX_QUOTES_PER_REQUEST unique sanitized symbols)
  app.get("/api/public-quotes", async (req, res) => {
    const symbolsParam = String(req.query.symbols || "").trim();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

    const rawList = symbolsParam
      ? symbolsParam.split(",").map(sanitizeSymbol).filter((s): s is string => Boolean(s))
      : Object.keys(SERVER_YAHOO_SYMBOL_MAP);

    const uniqueSymbols = Array.from(new Set(rawList));
    const truncated = uniqueSymbols.length > MAX_QUOTES_PER_REQUEST;
    const requestedSymbols = uniqueSymbols.slice(0, MAX_QUOTES_PER_REQUEST);

    const now = Date.now();
    const quotes: Record<string, any> = {};
    const missing: string[] = [];

    for (const sym of requestedSymbols) {
      const cached = publicQuotesCache.get(sym);
      if (!forceRefresh && cached && now - cached.timestamp < 5000) {
        quotes[sym] = cached.data;
      } else {
        missing.push(sym);
      }
    }

    const concurrency = 10;
    for (let i = 0; i < missing.length; i += concurrency) {
      const batch = missing.slice(i, i + concurrency);
      await Promise.all(
        batch.map(async (sym) => {
          const yahooSym = resolveYahooSymbol(sym);
          const symbolsToTry = yahooSym === "DX-Y.NYB" ? [yahooSym, "DX=F"] : [yahooSym];
          for (const ySym of symbolsToTry) {
            const result = await fetchYahooChartRaw(ySym, "interval=1d&range=5d");
            if (!result) continue;
            const meta = result.meta || {};
            const quoteBlock = result.indicators?.quote?.[0] || {};
            const closes: number[] = (quoteBlock.close || []).filter(
              (v: any) => typeof v === "number" && !Number.isNaN(v) && v > 0
            );
            const highs: number[] = (quoteBlock.high || []).filter(
              (v: any) => typeof v === "number" && !Number.isNaN(v)
            );
            const lows: number[] = (quoteBlock.low || []).filter(
              (v: any) => typeof v === "number" && !Number.isNaN(v)
            );
            const vols: number[] = (quoteBlock.volume || []).filter(
              (v: any) => typeof v === "number" && !Number.isNaN(v)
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

            let volume24h = "Live";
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
              provider: "Yahoo Finance Real-Time",
            };
            quotes[sym] = quotePayload;
            setBoundedMap(
              publicQuotesCache,
              sym,
              { data: quotePayload, timestamp: Date.now() },
              MAX_QUOTES_CACHE_ENTRIES
            );
            break;
          }
        })
      );
    }

    res.json({
      quotes,
      syncedAt: new Date().toISOString(),
      requestedCount: requestedSymbols.length,
      truncated,
    });
  });

  app.get("/api/fx-rates", async (req, res) => {
    const now = Date.now();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    if (!forceRefresh && fxRatesCache && now - fxRatesCache.timestamp < 5 * 60_000) {
      return res.json({ ...fxRatesCache, cached: true });
    }

    const providers = [
      {
        name: "Open ER-API (Live FX)",
        url: "https://open.er-api.com/v6/latest/USD",
        extract: (json: any) => json?.rates,
      },
      {
        name: "Frankfurter ECB (Live FX)",
        url: "https://api.frankfurter.app/latest?from=USD",
        extract: (json: any) => ({ USD: 1.0, ...(json?.rates || {}) }),
      },
    ];

    for (const p of providers) {
      try {
        const fetchRes = await fetch(p.url, {
          headers: { Accept: "application/json" },
          signal:
            typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
              ? AbortSignal.timeout(5000)
              : undefined,
        });
        if (!fetchRes.ok) continue;
        const json: any = await fetchRes.json();
        const rates = p.extract(json);
        if (rates && typeof rates.EUR === "number") {
          fxRatesCache = {
            rates: { USD: 1.0, ...rates },
            source: p.name,
            updatedAt: new Date().toISOString(),
            timestamp: now,
          };
          return res.json({ ...fxRatesCache, cached: false });
        }
      } catch {
        // try next provider
      }
    }

    if (fxRatesCache) {
      return res.json({ ...fxRatesCache, cached: true, stale: true });
    }
    return res
      .status(503)
      .json({ error: "Taux de change temps réel temporairement indisponibles" });
  });

  app.get("/api/fear-greed", async (req, res) => {
    const now = Date.now();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    if (!forceRefresh && fearGreedCache && now - fearGreedCache.timestamp < 10 * 60_000) {
      return res.json({
        value: fearGreedCache.value,
        classification: fearGreedCache.classification,
        updatedAt: fearGreedCache.updatedAt,
        source: fearGreedCache.source,
        cached: true,
      });
    }

    try {
      const fetchRes = await fetch("https://api.alternative.me/fng/?limit=1", {
        headers: { Accept: "application/json" },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(5000)
            : undefined,
      });
      if (fetchRes.ok) {
        const json: any = await fetchRes.json();
        const entry = json?.data?.[0];
        const parsedVal = Number(entry?.value);
        if (Number.isFinite(parsedVal) && parsedVal >= 0 && parsedVal <= 100) {
          const classification =
            typeof entry?.value_classification === "string"
              ? entry.value_classification.slice(0, 40)
              : "Neutral";
          const tsSec = Number(entry?.timestamp);
          const updatedAt =
            Number.isFinite(tsSec) && tsSec > 0
              ? new Date(tsSec * 1000).toISOString()
              : new Date().toISOString();
          fearGreedCache = {
            value: Math.round(parsedVal),
            classification,
            updatedAt,
            source: "Alternative.me",
            timestamp: now,
          };
          return res.json({
            value: fearGreedCache.value,
            classification: fearGreedCache.classification,
            updatedAt: fearGreedCache.updatedAt,
            source: fearGreedCache.source,
            cached: false,
          });
        }
      }
    } catch {
      // Fall back to stale cache if available
    }

    if (fearGreedCache) {
      return res.json({
        value: fearGreedCache.value,
        classification: fearGreedCache.classification,
        updatedAt: fearGreedCache.updatedAt,
        source: fearGreedCache.source,
        cached: true,
        stale: true,
      });
    }
    return res.status(503).json({ error: "Fear & Greed Index temporairement indisponible" });
  });
}
