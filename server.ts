import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "2mb" }));

// Allow native Capacitor Android/iOS apps (https://localhost, capacitor://localhost) and web previews
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (origin === "capacitor://localhost" ||
      origin === "https://localhost" ||
      origin === "http://localhost" ||
      origin.startsWith("http://localhost:") ||
      origin.endsWith(".run.app"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// Initialize Gemini AI client lazily/safely
let aiClient: GoogleGenAI | null = null;
function getGeminiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("La clé GEMINI_API_KEY est manquante dans les variables d'environnement.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Cache for live economic calendar (Forex Factory + TradingView live actuals)
let cachedFFEvents: any[] | null = null;
let lastFFFetchTime = 0;
let ffCooldownUntil = 0;

let cachedTVEvents: any[] | null = null;
let lastTVFetchTime = 0;

let cachedMergedCalendar: { source: string; syncedAt: string; events: any[] } | null = null;
let lastMergedTime = 0;

function formatTVValue(val: number | null | undefined, unit?: string, scale?: string): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "";
  const num = Number(val);
  let formatted = Math.abs(num) >= 100 ? num.toFixed(1).replace(/\.0$/, "") : Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, "");
  if (scale && !formatted.endsWith(scale)) formatted += scale;
  if (unit && !formatted.endsWith(unit)) {
    formatted += unit === "%" ? "%" : ` ${unit}`;
  }
  return formatted;
}

function normalizeTitleTokens(title: string): string[] {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !["the", "and", "for", "mom", "yoy", "qoq", "index", "rate", "prelim", "final", "flash"].includes(w));
}

function tvCountryToCurrency(ev: any): string {
  if (ev.currency && typeof ev.currency === "string") return ev.currency.toUpperCase();
  const map: Record<string, string> = {
    US: "USD",
    EU: "EUR",
    DE: "EUR",
    FR: "EUR",
    IT: "EUR",
    ES: "EUR",
    GB: "GBP",
    JP: "JPY",
    CA: "CAD",
    AU: "AUD",
    NZ: "NZD",
    CH: "CHF",
    CN: "CNY",
  };
  return map[String(ev.country || "").toUpperCase()] || String(ev.country || "USD").toUpperCase();
}

function mapTVEventToFF(ev: any): any {
  const currency = tvCountryToCurrency(ev);
  const imp = Number(ev.importance);
  const impact = imp >= 1 ? "High" : imp === 0 ? "Medium" : "Low";
  const unit = typeof ev.unit === "string" ? ev.unit : "";
  const scale = typeof ev.scale === "string" ? ev.scale : "";
  return {
    title: String(ev.title || "").trim(),
    country: currency,
    date: String(ev.date || ""),
    impact,
    forecast: formatTVValue(ev.forecast, unit, scale),
    previous: formatTVValue(ev.previous, unit, scale),
    actual: formatTVValue(ev.actual, unit, scale),
    sourceProvider: "tradingview",
  };
}

// Economic calendar endpoint aggregating official Forex Factory feed + TradingView live actuals/future weeks
app.get("/api/economic-calendar", async (req, res) => {
  const now = Date.now();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

  if (!forceRefresh && cachedMergedCalendar && now - lastMergedTime < 60_000 && cachedMergedCalendar.events.length > 0) {
    return res.json({
      source: cachedMergedCalendar.source,
      syncedAt: cachedMergedCalendar.syncedAt,
      events: cachedMergedCalendar.events,
    });
  }

  // 1. Fetch official Forex Factory weekly JSON from FairEconomy (strictly rate-limited: refresh at most every 15 mins unless cooldown expired)
  if ((!cachedFFEvents || now - lastFFFetchTime >= 15 * 60_000) && now >= ffCooldownUntil) {
    const ffUrls = [
      "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
      "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
    ];
    const combinedFF: any[] = [];
    let rateLimited = false;

    for (const url of ffUrls) {
      try {
        const fetchRes = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Accept: "application/json, text/plain, */*",
          },
          signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(5000) : undefined,
        });
        if (fetchRes.status === 429) {
          rateLimited = true;
          break;
        }
        if (fetchRes.ok) {
          const contentType = fetchRes.headers.get("content-type") || "";
          if (contentType.includes("json") || contentType.includes("text/plain")) {
            const json = await fetchRes.json();
            if (Array.isArray(json) && json.length > 0) {
              combinedFF.push(...json);
            }
          }
        }
      } catch {
        // ignore network timeout for optional nextweek
      }
    }

    if (rateLimited) {
      ffCooldownUntil = now + 5 * 60_000;
    }

    if (combinedFF.length > 0) {
      cachedFFEvents = combinedFF;
      lastFFFetchTime = now;
    }
  }

  // 2. Fetch TradingView Economic Calendar (provides live actuals + next week + monthly horizon, cached 2 mins or bypassed on refresh)
  if (forceRefresh || !cachedTVEvents || now - lastTVFetchTime >= 2 * 60_000) {
    try {
      const fromDate = new Date(now - 7 * 24 * 3600_000).toISOString();
      const toDate = new Date(now + 35 * 24 * 3600_000).toISOString();
      const tvUrl = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}&countries=US,EU,DE,FR,GB,JP,CA,AU,NZ,CH,CN`;
      const tvRes = await fetch(tvUrl, {
        headers: {
          Origin: "https://www.tradingview.com",
          Referer: "https://www.tradingview.com/",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "application/json",
        },
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(6000) : undefined,
      });
      if (tvRes.ok) {
        const tvJson: any = await tvRes.json();
        if (Array.isArray(tvJson?.result) && tvJson.result.length > 0) {
          cachedTVEvents = tvJson.result;
          lastTVFetchTime = now;
        }
      }
    } catch (err: any) {
      console.warn("TradingView economic calendar fetch notice:", err?.message || err);
    }
  }

  // 3. Merge official Forex Factory feed with TradingView live actuals + future weeks
  const tvMapped = (cachedTVEvents || []).map(mapTVEventToFF);
  let mergedEvents: any[] = [];
  let sourceLabel = "synchronized_macro_engine";

  if (cachedFFEvents && cachedFFEvents.length > 0) {
    let ffMinMs = Infinity;
    let ffMaxMs = -Infinity;

    const enrichedFF = cachedFFEvents.map((ffEvt) => {
      const ffTimeMs = new Date(ffEvt.date).getTime();
      if (!Number.isNaN(ffTimeMs)) {
        if (ffTimeMs < ffMinMs) ffMinMs = ffTimeMs;
        if (ffTimeMs > ffMaxMs) ffMaxMs = ffTimeMs;
      }

      const ffCurr = String(ffEvt.country || "").toUpperCase();
      const ffTokens = normalizeTitleTokens(String(ffEvt.title || ""));
      let matchedActual = ffEvt.actual ? String(ffEvt.actual) : "";

      if (!matchedActual && tvMapped.length > 0 && !Number.isNaN(ffTimeMs)) {
        let bestScore = 0;
        let bestActual = "";
        for (const tvEvt of tvMapped) {
          if (tvEvt.country !== ffCurr || !tvEvt.actual) continue;
          const tvTimeMs = new Date(tvEvt.date).getTime();
          if (Number.isNaN(tvTimeMs) || Math.abs(tvTimeMs - ffTimeMs) > 20 * 60_000) continue;

          const tvTokens = normalizeTitleTokens(tvEvt.title);
          const overlap = ffTokens.filter((t) => tvTokens.some((tt) => tt.includes(t) || t.includes(tt))).length;
          const prevMatch = ffEvt.previous && tvEvt.previous && ffEvt.previous.replace(/[^0-9.-]/g, "") === tvEvt.previous.replace(/[^0-9.-]/g, "");
          const score = overlap * 2 + (prevMatch ? 2 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestActual = tvEvt.actual;
          }
        }
        if (bestScore >= 2) {
          matchedActual = bestActual;
        }
      }

      return {
        ...ffEvt,
        actual: matchedActual,
        sourceProvider: "forexfactory",
      };
    });

    // Append future events (after the FF week ends) from TradingView so Next Week / Month views are also real
    const extraFutureTV = tvMapped.filter((tvEvt) => {
      const tMs = new Date(tvEvt.date).getTime();
      return !Number.isNaN(tMs) && ffMaxMs > 0 && tMs > ffMaxMs + 12 * 3600_000;
    });

    mergedEvents = [...enrichedFF, ...extraFutureTV];
    sourceLabel = "live_forex_factory";
  } else if (tvMapped.length > 0) {
    mergedEvents = tvMapped;
    sourceLabel = "live_tradingview_calendar";
  }

  if (mergedEvents.length > 0) {
    mergedEvents.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const syncedAt = new Date().toISOString();
    cachedMergedCalendar = { source: sourceLabel, syncedAt, events: mergedEvents };
    lastMergedTime = now;
    return res.json(cachedMergedCalendar);
  }

  res.json({
    source: "synchronized_macro_engine",
    syncedAt: new Date().toISOString(),
    events: [],
  });
});

// Cache for free public market candles & live quotes (Yahoo Finance - zero API keys required)
const publicCandlesCache = new Map<string, { data: any[]; provider: string; timestamp: number }>();
const publicQuotesCache = new Map<string, { data: any; timestamp: number }>();
let fxRatesCache: { rates: Record<string, number>; source: string; updatedAt: string; timestamp: number } | null = null;
let liveNewsCache: { items: any[]; syncedAt: string; timestamp: number } | null = null;

const SERVER_YAHOO_SYMBOL_MAP: Record<string, string> = {
  // Indices
  USDX: "DX-Y.NYB",
  DXY: "DX-Y.NYB",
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

  // Commodities
  "XAU/USD": "GC=F",
  "XAG/USD": "SI=F",
  "WTI/USD": "CL=F",
  "BRENT/USD": "BZ=F",
  COPPER: "HG=F",
  PLATINUM: "PL=F",
  PALLADIUM: "PA=F",
  NATURAL_GAS: "NG=F",
  ALUMINUM: "ALI=F",
  WHEAT: "ZW=F",
  CORN: "ZC=F",
  SOYBEANS: "ZS=F",
  SUGAR: "SB=F",
  COCOA: "CC=F",
  COFFEE: "KC=F",
  URANIUM: "URA",

  // Stocks aliases
  LVMH: "MC.PA",
};

function resolveYahooSymbol(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (SERVER_YAHOO_SYMBOL_MAP[upper]) {
    return SERVER_YAHOO_SYMBOL_MAP[upper];
  }
  if (upper.includes("/")) {
    const [base, quote] = upper.split("/");
    const fiatSet = new Set(["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "MXN", "ZAR", "SEK", "NOK", "TRY", "PLN", "BRL", "INR", "KRW", "HKD", "ILS", "SGD", "CNH"]);
    if (fiatSet.has(base) && fiatSet.has(quote)) {
      return `${base}${quote}=X`;
    }
    return `${base}-${quote}`;
  }
  return upper;
}

const SERVER_YAHOO_TF_MAP: Record<string, { interval: string; range: string; secondsPerBar: number; maxLookbackSec: number }> = {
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
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(4500) : undefined,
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
      const dayMonth = dt.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
      const clock = dt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      candles.push({
        time: t,
        timeStr: timeframe === "1D" ? dt.toLocaleDateString("fr-FR", { month: "short", day: "numeric", year: "numeric" }) : `${dayMonth} ${clock}`,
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

app.get("/api/public-candles", async (req, res) => {
  const symbol = String(req.query.symbol || "BTC/USD").trim();
  const timeframe = String(req.query.timeframe || "15m").trim();
  const beforeSec = req.query.before ? Number(req.query.before) : null;
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

  const cacheKey = `${symbol}:${timeframe}:${beforeSec || "latest"}`;
  const cached = publicCandlesCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.timestamp < (beforeSec ? 60000 : 8000)) {
    return res.json({ provider: cached.provider, candles: cached.data, cached: true });
  }

  const yahooSym = resolveYahooSymbol(symbol);
  const tfConf = SERVER_YAHOO_TF_MAP[timeframe] || { interval: "15m", range: "5d", secondsPerBar: 900, maxLookbackSec: 25 * 86400 };
  const symbolsToTry = symbol === "USDX" || symbol === "DXY" ? [yahooSym, "DX=F", "^NYICDX"] : [yahooSym];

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
        publicCandlesCache.set(cacheKey, { data: candles, provider, timestamp: Date.now() });
        return res.json({ provider, candles });
      }
    }
  }

  return res.status(404).json({ error: "No public candles available for symbol", candles: [] });
});

// Real-time batch quotes endpoint (Stocks, Indices, Forex, Commodities, Cryptos)
app.get("/api/public-quotes", async (req, res) => {
  const symbolsParam = String(req.query.symbols || "").trim();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  const requestedSymbols = symbolsParam
    ? symbolsParam.split(",").map((s) => s.trim()).filter(Boolean)
    : Object.keys(SERVER_YAHOO_SYMBOL_MAP);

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
        const symbolsToTry = sym === "USDX" || sym === "DXY" ? [yahooSym, "DX=F"] : [yahooSym];
        for (const ySym of symbolsToTry) {
          const result = await fetchYahooChartRaw(ySym, "interval=1d&range=5d");
          if (!result) continue;
          const meta = result.meta || {};
          const quoteBlock = result.indicators?.quote?.[0] || {};
          const closes: number[] = (quoteBlock.close || []).filter((v: any) => typeof v === "number" && !Number.isNaN(v) && v > 0);
          const highs: number[] = (quoteBlock.high || []).filter((v: any) => typeof v === "number" && !Number.isNaN(v));
          const lows: number[] = (quoteBlock.low || []).filter((v: any) => typeof v === "number" && !Number.isNaN(v));
          const vols: number[] = (quoteBlock.volume || []).filter((v: any) => typeof v === "number" && !Number.isNaN(v));

          const price = Number(meta.regularMarketPrice || closes[closes.length - 1] || 0);
          if (!price || Number.isNaN(price)) continue;

          const prevClose = Number(meta.chartPreviousClose || meta.previousClose || (closes.length >= 2 ? closes[closes.length - 2] : price));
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
          publicQuotesCache.set(sym, { data: quotePayload, timestamp: Date.now() });
          break;
        }
      })
    );
  }

  res.json({ quotes, syncedAt: new Date().toISOString() });
});

// Real-time FX exchange rates endpoint (USD base)
app.get("/api/fx-rates", async (req, res) => {
  const now = Date.now();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  if (!forceRefresh && fxRatesCache && now - fxRatesCache.timestamp < 5 * 60_000) {
    return res.json(fxRatesCache);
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
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(5000) : undefined,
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
        return res.json(fxRatesCache);
      }
    } catch {
      // try next provider
    }
  }

  if (fxRatesCache) {
    return res.json(fxRatesCache);
  }
  return res.status(503).json({ error: "Taux de change temps réel temporairement indisponibles" });
});

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : "";
}

function inferNewsSentiment(text: string): { label: "Bullish" | "Somewhat-Bullish" | "Neutral" | "Somewhat-Bearish" | "Bearish"; score: number } {
  const lower = text.toLowerCase();
  if (/(surge|jump|soar|rally|record|boom|hausse|bondit|sommet|rebond)/.test(lower)) {
    return { label: "Bullish", score: 0.55 };
  }
  if (/(rise|gain|climb|growth|positive|beat|progresse|croissance|reprise)/.test(lower)) {
    return { label: "Somewhat-Bullish", score: 0.25 };
  }
  if (/(plunge|crash|drop|tumble|selloff|chute|plonge|krach|effondr)/.test(lower)) {
    return { label: "Bearish", score: -0.55 };
  }
  if (/(fall|decline|slip|dip|worry|risk|inflation|baisse|repli|crainte)/.test(lower)) {
    return { label: "Somewhat-Bearish", score: -0.25 };
  }
  return { label: "Neutral", score: 0 };
}

function detectNewsTickers(text: string): string[] {
  const lower = text.toLowerCase();
  const checks: Array<[string, string[]]> = [
    ["BTC", ["bitcoin", "btc"]],
    ["ETH", ["ethereum", "eth"]],
    ["SOL", ["solana"]],
    ["NAS100", ["nasdaq", "nas100", "qqq"]],
    ["US500", ["s&p 500", "s&p500", "sp500", "wall street"]],
    ["US30", ["dow jones", "dow "]],
    ["CAC40", ["cac 40", "cac40", "paris"]],
    ["GER40", ["dax", "francfort", "frankfurt"]],
    ["NVDA", ["nvidia", "nvda"]],
    ["AAPL", ["apple", "aapl"]],
    ["TSLA", ["tesla", "tsla"]],
    ["MSFT", ["microsoft", "msft"]],
    ["AMZN", ["amazon", "amzn"]],
    ["GOOGL", ["google", "alphabet", "googl"]],
    ["META", ["meta", "facebook"]],
    ["EUR/USD", ["eur/usd", "euro", "bce", "ecb"]],
    ["USDX", ["dollar", "fed", "fomc", "powell", "dxy"]],
    ["GOLD", ["gold", "or ", "xau"]],
    ["OIL", ["oil", "pétrole", "crude", "wti", "brent", "opec", "opep"]],
  ];
  const matched = checks.filter(([, words]) => words.some((w) => lower.includes(w))).map(([t]) => t);
  return matched.length > 0 ? matched : ["MARKET"];
}

// Live Financial RSS News Aggregation Endpoint
app.get("/api/news", async (req, res) => {
  const tickersQuery = String(req.query.tickers || "").trim();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  const now = Date.now();
  if (!forceRefresh && !tickersQuery && liveNewsCache && now - liveNewsCache.timestamp < 2 * 60_000 && liveNewsCache.items.length > 0) {
    return res.json(liveNewsCache);
  }

  const feeds = [
    { source: "Google Finance", url: "https://news.google.com/rss/search?q=finance+bourse+march%C3%A9s+crypto+forex&hl=fr&gl=FR&ceid=FR:fr" },
    { source: "Yahoo Finance", url: "https://news.google.com/rss/search?q=yahoo+finance+markets+stocks+fed&hl=en-US&gl=US&ceid=US:en" },
    { source: "CNBC Markets", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664" },
    { source: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
  ];

  if (tickersQuery) {
    const cleanQ = tickersQuery
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(" OR ");
    if (cleanQ) {
      feeds.unshift({
        source: "Google Finance",
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ + " finance stock market")}&hl=en-US&gl=US&ceid=US:en`,
      });
    }
  }

  const results = await Promise.allSettled(
    feeds.map(async (feed) => {
      const fetchRes = await fetch(feed.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "application/rss+xml, application/xml, text/xml, */*",
        },
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(5000) : undefined,
      });
      if (!fetchRes.ok) return [];
      const xml = await fetchRes.text();
      const itemBlocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
      return itemBlocks.slice(0, 15).map((block, idx) => {
        const rawTitle = extractXmlTag(block, "title");
        const title = rawTitle.replace(/ - Google Actualités$/, "").replace(/ - Google News$/, "").trim();
        const link = extractXmlTag(block, "link") || "https://www.google.com/finance";
        const pubDateRaw = extractXmlTag(block, "pubDate");
        const pubDate = new Date(pubDateRaw);
        if (!title || Number.isNaN(pubDate.getTime())) return null;

        const timePublished = pubDate.toISOString().replace(/[-:]/g, "").split(".")[0];
        const summary = extractXmlTag(block, "description").slice(0, 260) || title;
        const sourceTag = extractXmlTag(block, "source") || feed.source;
        const sent = inferNewsSentiment(`${title} ${summary}`);
        const tickers = detectNewsTickers(`${title} ${summary}`);

        return {
          id: `rss-${feed.source.toLowerCase().replace(/\s+/g, "-")}-${idx}-${pubDate.getTime()}`,
          title,
          url: link,
          time_published: timePublished,
          authors: [sourceTag],
          summary,
          banner_image: null,
          source: feed.source,
          overall_sentiment_score: sent.score,
          overall_sentiment_label: sent.label,
          ticker_sentiment: tickers.map((t) => ({
            ticker: t,
            relevance_score: "0.9",
            ticker_sentiment_score: String(sent.score),
            ticker_sentiment_label: sent.label,
          })),
        };
      }).filter(Boolean);
    })
  );

  const allItems: any[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      allItems.push(...r.value);
    }
  }

  allItems.sort((a, b) => (a.time_published < b.time_published ? 1 : -1));
  const payload = { items: allItems, syncedAt: new Date().toISOString(), timestamp: now };
  if (!tickersQuery && allItems.length > 0) {
    liveNewsCache = payload;
  }
  res.json(payload);
});

// AI Market Analysis endpoint (100% live Gemini analysis)
app.post("/api/market-ai-analysis", async (req, res) => {
  const {
    assetSymbol = 'ASSET',
    assetName = 'Actif',
    timeframe = '1h',
    currentPrice = 0,
    priceChange24h = 0,
    rsi,
    macd,
    bollinger,
    ema20,
    ema50,
    ema200,
    supportLevels,
    resistanceLevels,
    fibonacci,
    stochastic,
    trend,
    userNotes
  } = req.body || {};

  try {
    if (!assetSymbol || !currentPrice || Number(currentPrice) <= 0) {
      return res.status(400).json({ error: "Symbole et prix marché en temps réel requis pour l'analyse." });
    }

    const ai = getGeminiClient();

    const prompt = `
Tu es "TraderAI Copilot", un assistant d'analyse technique boursière senior et gestionnaire de risques de niveau Wall Street.
Analyse les données techniques réelles et les indicateurs actuels fournis ci-dessous pour l'actif **${assetName} (${assetSymbol})** sur l'unité de temps **${timeframe}**.

DONNÉES TECHNIQUES ACTUELLES :
- Actif : ${assetName} (${assetSymbol})
- Prix Actuel : $${currentPrice} (${priceChange24h >= 0 ? '+' : ''}${priceChange24h}%)
- Tendance globale identifiée : ${trend || 'Neutra/Mixte'}
- RSI (14) : ${rsi?.value ?? 'N/A'} (Zone : ${rsi?.status ?? 'Neutre'})
- MACD : Ligne = ${macd?.macdLine ?? 'N/A'}, Signal = ${macd?.signalLine ?? 'N/A'}, Histog. = ${macd?.histogram ?? 'N/A'} (${macd?.crossSignal ?? 'Neutre'})
- Bandes de Bollinger : Supérieure = $${bollinger?.upper ?? 'N/A'}, Moyenne = $${bollinger?.middle ?? 'N/A'}, Inférieure = $${bollinger?.lower ?? 'N/A'} (Position : ${bollinger?.position ?? 'N/A'})
- Moyennes Mobiles (EMA) : EMA 20 = $${ema20 ?? 'N/A'}, EMA 50 = $${ema50 ?? 'N/A'}, EMA 200 = $${ema200 ?? 'N/A'}
- Niveaux de Support clés : ${supportLevels ? supportLevels.join(', ') : 'N/A'}
- Niveaux de Résistance clés : ${resistanceLevels ? resistanceLevels.join(', ') : 'N/A'}
- Niveaux Fibonacci : 38.2% ($${fibonacci?.['38.2%'] ?? 'N/A'}), 50% ($${fibonacci?.['50%'] ?? 'N/A'}), 61.8% ($${fibonacci?.['61.8%'] ?? 'N/A'})
- Stochastique %K/%D : ${stochastic?.k ?? 'N/A'} / ${stochastic?.d ?? 'N/A'}
${userNotes ? `- Notes additionnelles du trader : ${userNotes}` : ''}

Consignes impératives :
1. Analyse objectivement la confluence des indicateurs (RSI + MACD + EMA + Bollinger + Supports/Résistances).
2. Fournis un diagnostic clair en Français avec une décision argumentée parmi : [ACHAT FORT / ACHAT PRUDENT / CONSERVATION (NEUTRE) / VENTE PRUDENTE / VENTE FORTE].
3. Donne deux scénarios précis (Long et Short) avec Prix d'entrée suggéré, Stop-Loss et Objectifs de Profit (TP1 & TP2).
4. Évalue le ratio Risque/Rendement (R/R) et la volatilité.
5. Adopte un ton professionnel, structuré, lisible et directement exploitable par un trader actif.

Formate ta réponse de façon très propre et structurée en Markdown avec des sections claires (Bilan Synthétique, Confluence des Indicateurs, Plan de Trade Long, Plan de Trade Short, Avertissement de Risque).
`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Tu es un assistant expert en trading et analyse technique financière. Réponds toujours en Français avec clarté et précision professionnelle.",
        temperature: 0.3,
      },
    });

    const markdownOutput = response.text || "Analyse indisponible pour le moment.";

    let verdictScore = 50;
    let verdictLabel: "STRONG_BUY" | "BUY" | "NEUTRAL" | "SELL" | "STRONG_SELL" = "NEUTRAL";

    if (markdownOutput.includes("ACHAT FORT")) {
      verdictScore = 90;
      verdictLabel = "STRONG_BUY";
    } else if (markdownOutput.includes("ACHAT PRUDENT") || markdownOutput.includes("ACHAT")) {
      verdictScore = 70;
      verdictLabel = "BUY";
    } else if (markdownOutput.includes("VENTE FORTE")) {
      verdictScore = 10;
      verdictLabel = "STRONG_SELL";
    } else if (markdownOutput.includes("VENTE PRUDENTE") || markdownOutput.includes("VENTE")) {
      verdictScore = 30;
      verdictLabel = "SELL";
    }

    res.json({
      markdown: markdownOutput,
      verdictScore,
      verdictLabel,
      generatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error("AI analysis error:", error?.message || error);
    return res.status(503).json({
      error: "L'analyse IA en temps réel est temporairement indisponible. Vérifiez la configuration de GEMINI_API_KEY.",
      details: error?.message || "Service unavailable",
    });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);
  const isHmrDisabled =
    process.env.DISABLE_HMR === "true" || Boolean(process.env.CONTROL_PLANE_PORT);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : { server: httpServer },
        watch: isHmrDisabled ? null : undefined,
      },
      appType: "spa",
    });

    if (isHmrDisabled) {
      app.use("/@vite/client", (req, res, next) => {
        if (req.method !== "GET") return next();
        const origEnd = res.end.bind(res);
        const chunks: Buffer[] = [];
        res.write = ((chunk: unknown) => {
          if (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          return true;
        }) as typeof res.write;
        res.end = ((chunk?: unknown, ...args: unknown[]) => {
          if (chunk && typeof chunk !== "function") {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
          }
          if (chunks.length === 0) {
            return (origEnd as (...a: unknown[]) => typeof res)(chunk, ...args);
          }
          let body = Buffer.concat(chunks).toString("utf8");
          body = body
            .replace(
              "transport.connect(createHMRHandler(handleMessage));",
              "/* HMR disabled: WebSocket connection skipped */"
            )
            .replace(
              'throw new Error("send was called before connect");',
              "return;"
            )
            .replace(
              'throw new Error("invoke was called before connect");',
              "return;"
            )
            .replace(
              "ws.send(JSON.stringify(data));",
              "ws?.send(JSON.stringify(data));"
            );
          res.removeHeader("Content-Length");
          res.setHeader("Content-Length", Buffer.byteLength(body, "utf8"));
          return origEnd(body, "utf8");
        }) as typeof res.end;
        next();
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Serveur de trading démarré sur http://localhost:${PORT}`);
  });
}

startServer();
