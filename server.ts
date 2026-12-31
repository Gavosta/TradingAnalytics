import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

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
const FF_DISK_CACHE_PATH = "/tmp/ff_calendar_cache.json";
let cachedFFEvents: any[] | null = null;
let lastFFFetchTime = 0;
let ffCooldownUntil = 0;

try {
  if (fs.existsSync(FF_DISK_CACHE_PATH)) {
    const raw = JSON.parse(fs.readFileSync(FF_DISK_CACHE_PATH, "utf8"));
    if (Array.isArray(raw?.events) && raw.events.length > 0 && Date.now() - Number(raw.savedAt || 0) < 48 * 3600_000) {
      cachedFFEvents = raw.events;
      lastFFFetchTime = Number(raw.savedAt || 0);
    }
  }
} catch {
  // ignore corrupted disk cache
}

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

  if (!forceRefresh && cachedMergedCalendar && now - lastMergedTime < 20_000 && cachedMergedCalendar.events.length > 0) {
    return res.json({
      source: cachedMergedCalendar.source,
      syncedAt: cachedMergedCalendar.syncedAt,
      events: cachedMergedCalendar.events,
    });
  }

  // 1. Fetch official Forex Factory weekly JSON from FairEconomy (refresh every 15m auto, or 5m on explicit refresh unless rate-limited)
  const ffStaleThreshold = forceRefresh ? 5 * 60_000 : 15 * 60_000;
  if ((!cachedFFEvents || now - lastFFFetchTime >= ffStaleThreshold) && now >= ffCooldownUntil) {
    const ffUrls = [
      "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
      "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
    ];
    const combinedFF: any[] = [];
    let rateLimited = false;
    let retryAfterMs = 5 * 60_000;

    for (let i = 0; i < ffUrls.length; i++) {
      const url = ffUrls[i];
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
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
          const retryHeader = Number(fetchRes.headers.get("retry-after"));
          if (!Number.isNaN(retryHeader) && retryHeader > 0) {
            retryAfterMs = Math.min(retryHeader * 1000, 15 * 60_000);
          }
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
      ffCooldownUntil = now + retryAfterMs;
    }

    if (combinedFF.length > 0) {
      cachedFFEvents = combinedFF;
      lastFFFetchTime = now;
      try {
        fs.writeFileSync(FF_DISK_CACHE_PATH, JSON.stringify({ savedAt: now, events: combinedFF }));
      } catch {
        // ignore disk write issues
      }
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
    mergedEvents = mergedEvents
      .map((evt) => {
        const dt = new Date(evt.date);
        if (Number.isNaN(dt.getTime())) return null;
        return { ...evt, date: dt.toISOString() };
      })
      .filter(Boolean);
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
const MAX_CANDLES_CACHE_ENTRIES = 250;
const MAX_QUOTES_CACHE_ENTRIES = 400;
const publicCandlesCache = new Map<string, { data: any[]; provider: string; timestamp: number }>();
const publicQuotesCache = new Map<string, { data: any; timestamp: number }>();
let fxRatesCache: { rates: Record<string, number>; source: string; updatedAt: string; timestamp: number } | null = null;
let fearGreedCache: { value: number; classification: string; updatedAt: string; source: string; timestamp: number } | null = null;
const liveNewsCacheByLang: Record<string, { items: any[]; syncedAt: string; timestamp: number }> = {};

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

// Periodically evict stale cache entries to keep memory usage flat
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of publicCandlesCache.entries()) {
    if (now - v.timestamp > 10 * 60_000) publicCandlesCache.delete(k);
  }
  for (const [k, v] of publicQuotesCache.entries()) {
    if (now - v.timestamp > 5 * 60_000) publicQuotesCache.delete(k);
  }
  for (const [k, v] of aiRateLimitMap.entries()) {
    if (v.resetAt <= now) aiRateLimitMap.delete(k);
  }
}, 5 * 60_000).unref();

// Lightweight per-IP sliding-window rate limiter for AI endpoint (protects Gemini quota)
const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX_REQUESTS = 10;
const MAX_RATE_LIMIT_KEYS = 2000;
const aiRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkAiRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = (ip || "unknown").slice(0, 64);
  const existing = aiRateLimitMap.get(key);
  if (!existing || existing.resetAt <= now) {
    if (aiRateLimitMap.size >= MAX_RATE_LIMIT_KEYS) {
      const oldestKey = aiRateLimitMap.keys().next().value;
      if (oldestKey !== undefined) aiRateLimitMap.delete(oldestKey);
    }
    aiRateLimitMap.set(key, { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= AI_RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

const SERVER_YAHOO_SYMBOL_MAP: Record<string, string> = {
  // Indices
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

  // Commodities (FR/EN + broker/ISO aliases)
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
    const fiatSet = new Set(["USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "MXN", "ZAR", "SEK", "NOK", "TRY", "PLN", "BRL", "INR", "KRW", "HKD", "ILS", "SGD", "CNH", "CNY", "DKK", "HUF", "CZK", "THB", "TWD", "IDR", "PHP", "MYR", "CLP", "COP", "SAR", "AED"]);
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
        setBoundedMap(publicCandlesCache, cacheKey, { data: candles, provider, timestamp: Date.now() }, MAX_CANDLES_CACHE_ENTRIES);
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
        const symbolsToTry = yahooSym === "DX-Y.NYB" ? [yahooSym, "DX=F"] : [yahooSym];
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
          setBoundedMap(publicQuotesCache, sym, { data: quotePayload, timestamp: Date.now() }, MAX_QUOTES_CACHE_ENTRIES);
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

// Live Fear & Greed Index endpoint (Alternative.me public feed, cached 10 min)
app.get("/api/fear-greed", async (req, res) => {
  const now = Date.now();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  if (!forceRefresh && fearGreedCache && now - fearGreedCache.timestamp < 10 * 60_000) {
    return res.json({
      value: fearGreedCache.value,
      classification: fearGreedCache.classification,
      updatedAt: fearGreedCache.updatedAt,
      source: fearGreedCache.source,
    });
  }

  try {
    const fetchRes = await fetch("https://api.alternative.me/fng/?limit=1", {
      headers: { Accept: "application/json" },
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(5000) : undefined,
    });
    if (fetchRes.ok) {
      const json: any = await fetchRes.json();
      const entry = json?.data?.[0];
      const parsedVal = Number(entry?.value);
      if (Number.isFinite(parsedVal) && parsedVal >= 0 && parsedVal <= 100) {
        const classification = typeof entry?.value_classification === "string"
          ? entry.value_classification.slice(0, 40)
          : "Neutral";
        const tsSec = Number(entry?.timestamp);
        const updatedAt = Number.isFinite(tsSec) && tsSec > 0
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
    });
  }
  return res.status(503).json({ error: "Fear & Greed Index temporairement indisponible" });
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
    ["USDX", ["dollar", "dollar index", "fed", "fomc", "powell", "dxy", "usdx"]],
    ["GOLD", ["gold", "or ", "xau", "xauusd"]],
    ["SILVER", ["silver", "argent", "xag", "xagusd"]],
    ["COPPER", ["copper", "cuivre", "xcu", "xcuusd"]],
    ["PLATINUM", ["platinum", "platine", "xpt", "xptusd"]],
    ["PALLADIUM", ["palladium", "xpd", "xpdusd"]],
    ["NATURAL_GAS", ["natural gas", "gaz naturel", "natgas", "ngas", "lng", "gnl"]],
    ["ALUMINUM", ["aluminum", "aluminium"]],
    ["OIL", ["oil", "pétrole", "petrole", "crude", "wti", "usoil", "ukoil", "brent", "opec", "opep"]],
    ["WHEAT", ["wheat", "blé"]],
    ["CORN", ["corn", "maïs"]],
    ["SOYBEANS", ["soybean", "soybeans", "soja"]],
    ["COCOA", ["cocoa", "cacao"]],
    ["COFFEE", ["coffee", "café"]],
    ["SUGAR", ["sugar", "sucre"]],
    ["URANIUM", ["uranium"]],
  ];
  const matched = checks.filter(([, words]) => words.some((w) => lower.includes(w))).map(([t]) => t);
  return matched.length > 0 ? matched : ["MARKET"];
}

function extractXmlImage(block: string): string | null {
  const candidates: string[] = [];

  // 1. media:content / media:thumbnail url attributes
  const mediaMatches = block.matchAll(/<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/gi);
  for (const m of mediaMatches) {
    if (m[1]) candidates.push(m[1]);
  }

  // 2. enclosure url attribute (prefer image types)
  const encMatches = block.matchAll(/<enclosure\b([^>]*)>/gi);
  for (const m of encMatches) {
    const attrs = m[1] || "";
    const urlMatch = attrs.match(/\burl=["']([^"']+)["']/i);
    if (!urlMatch?.[1]) continue;
    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    const isImg =
      (typeMatch && /^image\//i.test(typeMatch[1])) ||
      /\.(jpe?g|png|webp|avif)(\?|$)/i.test(urlMatch[1]);
    if (isImg) candidates.push(urlMatch[1]);
  }

  // 3. <img> inside description or content:encoded (raw or HTML-escaped)
  const decodedBlock = block
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
  const imgMatches = decodedBlock.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi);
  for (const m of imgMatches) {
    if (m[1]) candidates.push(m[1]);
  }

  for (const raw of candidates) {
    let url = raw.replace(/&amp;/g, "&").trim();
    if (/^https?%3A%2F%2F/i.test(url)) {
      try {
        url = decodeURIComponent(url);
      } catch {
        continue;
      }
    }
    if (!/^https?:\/\//i.test(url)) continue;
    // Skip known hotlink-blocked or tiny tracker pixels
    if (/content-media\.investing\.com/i.test(url)) continue;
    if (/(pixel|tracker|spacer|1x1|feedburner|doubleclick)/i.test(url)) continue;
    // Upgrade HTTP to HTTPS if possible for mixed-content safety
    if (url.startsWith("http://")) url = url.replace(/^http:\/\//i, "https://");
    // Upgrade BBC small thumbnails to crisp 800px images
    if (/ichef\.bbci\.co\.uk\/ace\/standard\/240\//i.test(url)) {
      url = url.replace(/\/ace\/standard\/240\//i, "/ace/standard/800/");
    }
    return url;
  }

  return null;
}

function parseRssDate(raw: string): Date {
  const s = (raw || "").trim();
  if (!s) return new Date(NaN);
  // Treat timezone-less "YYYY-MM-DD HH:mm:ss" as UTC
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return new Date(`${s.replace(" ", "T")}Z`);
  }
  return new Date(s);
}

// Live Financial RSS News Aggregation Endpoint (Ultra-fresh, Language-aware: FR / EN / ALL)
app.get("/api/news", async (req, res) => {
  const tickersQuery = String(req.query.tickers || "").trim();
  const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
  const rawLang = String(req.query.lang || "fr").toLowerCase();
  const lang = rawLang === "all" ? "all" : rawLang.startsWith("en") ? "en" : "fr";
  const rawPref = String(req.query.preferredLang || "").toLowerCase();
  const preferredLang: "fr" | "en" =
    rawPref === "en" ? "en" : rawPref === "fr" ? "fr" : lang === "en" ? "en" : "fr";
  const cacheKey = `${lang}:${preferredLang}:${tickersQuery.toLowerCase()}`;
  const now = Date.now();
  const cached = liveNewsCacheByLang[cacheKey];
  if (!forceRefresh && cached && now - cached.timestamp < 30_000 && cached.items.length > 0) {
    return res.json(cached);
  }

  const frenchFeeds = [
    // Ultra-fast breaking French financial & macro aggregators (often < 15 min old)
    {
      source: "Yahoo Finance FR",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=site:fr.finance.yahoo.com+(bourse+OR+march%C3%A9s+OR+bitcoin+OR+forex+OR+cac+OR+or)+when:2d&hl=fr&gl=FR&ceid=FR:fr",
    },
    {
      source: "MSN Finance FR",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=site:msn.com+(bourse+OR+finance+OR+march%C3%A9s+OR+%C3%A9conomie+OR+bitcoin+OR+forex)+when:2d&hl=fr&gl=FR&ceid=FR:fr",
    },
    {
      source: "Google Actualités FR",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=(site:fr.investing.com+OR+site:lesechos.fr+OR+site:bfmtv.com+OR+site:zonebourse.com+OR+site:boursorama.com)+when:1d&hl=fr&gl=FR&ceid=FR:fr",
    },
    {
      source: "Google Actualités Marchés",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=(bourse+OR+nasdaq+OR+cac40+OR+bitcoin+OR+forex+OR+or+OR+p%C3%A9trole+OR+fed+OR+bce+OR+trump)+when:6h&hl=fr&gl=FR&ceid=FR:fr",
    },
    {
      source: "Google Actualités CA",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=(bourse+OR+march%C3%A9s+OR+%C3%A9conomie+OR+bitcoin+OR+dollar)+when:1d&hl=fr&gl=CA&ceid=CA:fr",
    },
    {
      source: "Google Actualités Crypto",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=(bitcoin+OR+ethereum+OR+crypto+OR+solana)+when:1d&hl=fr&gl=FR&ceid=FR:fr",
    },
    // Investing.com FR direct feeds (real-time with images)
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news.rss" },
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_25.rss" },
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_285.rss" },
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_11.rss" },
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_1.rss" },
    { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_301.rss" },
    // Major French financial & crypto outlets
    { source: "Cointelegraph FR", url: "https://fr.cointelegraph.com/rss" },
    { source: "Cryptoast", url: "https://cryptoast.fr/feed/" },
    { source: "Journal du Coin", url: "https://journalducoin.com/feed/" },
    { source: "Radio-Canada Éco", url: "https://ici.radio-canada.ca/rss/4169" },
    { source: "La Presse Affaires", url: "https://www.lapresse.ca/affaires/rss" },
    { source: "TVA Argent", url: "https://www.tvanouvelles.ca/argent/rss.xml" },
    { source: "Le Monde Éco", url: "https://www.lemonde.fr/economie/rss_full.xml" },
    { source: "Le Figaro Éco", url: "https://www.lefigaro.fr/rss/figaro_economie.xml" },
    { source: "BFM Économie", url: "https://www.bfmtv.com/rss/economie/" },
    { source: "BFM Entreprises", url: "https://www.bfmtv.com/rss/economie/entreprises/" },
    { source: "La Libre Éco", url: "https://www.lalibre.be/arc/outboundfeeds/rss/section/economie/?outputType=xml" },
  ];

  const englishFeeds = [
    // Ultra-fast global breaking wires (often < 10 min old)
    { source: "Yahoo Finance", url: "https://finance.yahoo.com/news/rssindex" },
    {
      source: "Yahoo Finance",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=site:finance.yahoo.com+(markets+OR+stocks+OR+forex+OR+fed+OR+bitcoin)+when:1d&hl=en-US&gl=US&ceid=US:en",
    },
    {
      source: "MSN Money",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=site:msn.com/en-us/money+(stocks+OR+markets+OR+fed+OR+forex+OR+bitcoin)+when:2d&hl=en-US&gl=US&ceid=US:en",
    },
    { source: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114" },
    { source: "CNBC World", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362" },
    { source: "Bloomberg Markets", url: "https://feeds.bloomberg.com/markets/news.rss" },
    {
      source: "Reuters",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=site:reuters.com+(markets+OR+stocks+OR+economy+OR+fed+OR+oil+OR+gold)+when:1d&hl=en-US&gl=US&ceid=US:en",
    },
    { source: "FinancialJuice", url: "https://www.financialjuice.com/feed.ashx?xy=rss" },
    { source: "Investing.com", url: "https://www.investing.com/rss/news.rss" },
    { source: "Investing.com", url: "https://www.investing.com/rss/news_25.rss" },
    { source: "Investing.com", url: "https://www.investing.com/rss/news_11.rss" },
    { source: "Investing.com", url: "https://www.investing.com/rss/news_1.rss" },
    {
      source: "Google Finance",
      isAggregator: true,
      url: "https://news.google.com/rss/search?q=(stock+market+OR+forex+OR+bitcoin+OR+fed+OR+nasdaq)+when:6h&hl=en-US&gl=US&ceid=US:en",
    },
    // Major financial & crypto publications
    { source: "WSJ Markets", url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain" },
    { source: "Financial Times", url: "https://www.ft.com/rss/home" },
    { source: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/" },
    { source: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
    { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
    { source: "Decrypt", url: "https://decrypt.co/feed" },
    { source: "Bitcoinist", url: "https://bitcoinist.com/feed/" },
  ];

  type FeedEntry = { source: string; url: string; isAggregator?: boolean; feedLang: "fr" | "en" };

  const feeds: FeedEntry[] =
    lang === "all"
      ? [
          ...frenchFeeds.map((f) => ({ ...f, feedLang: "fr" as const })),
          ...englishFeeds.map((f) => ({ ...f, feedLang: "en" as const })),
        ]
      : lang === "fr"
      ? frenchFeeds.map((f) => ({ ...f, feedLang: "fr" as const }))
      : englishFeeds.map((f) => ({ ...f, feedLang: "en" as const }));

  if (tickersQuery) {
    const cleanQ = tickersQuery
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5)
      .join(" OR ");
    if (cleanQ) {
      if (lang === "fr" || lang === "all") {
        feeds.push({
          source: "Google Actualités",
          isAggregator: true,
          feedLang: "fr",
          url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${cleanQ}) (bourse OR finance OR crypto OR marché) when:1d`)}&hl=fr&gl=FR&ceid=FR:fr`,
        });
      }
      if (lang === "en" || lang === "all") {
        feeds.push({
          source: "Google Finance",
          isAggregator: true,
          feedLang: "en",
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

  const results = await Promise.allSettled(
    feeds.map(async (feed: FeedEntry) => {
      const fetchRes = await fetch(feed.url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/rss+xml, application/xml, text/xml, */*",
        },
        signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(4800) : undefined,
      });
      if (!fetchRes.ok) return [];
      const xml = await fetchRes.text();
      const itemBlocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

      const parsed = itemBlocks
        .slice(0, 80)
        .map((block, idx) => {
          const rawTitle = extractXmlTag(block, "title");
          const sourceTag = extractXmlTag(block, "source") || feed.source;
          let title = rawTitle
            .replace(/^FinancialJuice:\s*/i, "")
            .replace(/\s*-\s*Google (?:Actualités|News)$/i, "")
            .replace(/^actualit[eé]s?\s+(?=[A-Z0-9])/i, "")
            .trim();
          if (feed.isAggregator && sourceTag && title.endsWith(` - ${sourceTag}`)) {
            title = title.slice(0, -(` - ${sourceTag}`).length).trim();
          }
          if (!title || quoteSpamRegex.test(title) || isinCodeRegex.test(title)) return null;

          const link = extractXmlTag(block, "link") || "https://www.google.com/finance";
          const pubDateRaw = extractXmlTag(block, "pubDate");
          const pubDate = parseRssDate(pubDateRaw);
          const pubMs = pubDate.getTime();
          if (Number.isNaN(pubMs)) return null;
          // Reject stale articles (> 48h old) and invalid future timestamps
          if (now - pubMs > maxAgeMs || pubMs - now > maxFutureMs) return null;

          const timePublished = pubDate.toISOString();
          const rawSummary = extractXmlTag(block, "description").replace(/^FinancialJuice:\s*/i, "").trim();
          const summary = (rawSummary && rawSummary.length > 15 ? rawSummary : title).slice(0, 260);
          const bannerImage = extractXmlImage(block);
          const sent = inferNewsSentiment(`${title} ${summary}`);
          const tickers = detectNewsTickers(`${title} ${summary}`);
          const displaySource = feed.isAggregator && sourceTag ? sourceTag : feed.source;

          const stableSlug = title
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 48);

          return {
            id: `rss-${stableSlug}-${Math.floor(pubMs / 60000)}`,
            title,
            url: link,
            time_published: timePublished,
            authors: [sourceTag],
            summary,
            banner_image: bannerImage,
            source: displaySource,
            lang: feed.feedLang,
            overall_sentiment_score: sent.score,
            overall_sentiment_label: sent.label,
            ticker_sentiment: tickers.map((t) => ({
              ticker: t,
              relevance_score: "0.9",
              ticker_sentiment_score: String(sent.score),
              ticker_sentiment_label: sent.label,
            })),
            _pubMs: pubMs,
          };
        })
        .filter(Boolean) as Array<any>;

      // Sort strictly newest-first BEFORE limiting per feed so Google News never drops the newest items
      parsed.sort((a, b) => b._pubMs - a._pubMs);
      return parsed.slice(0, 18);
    })
  );

  const serverGenericWords = new Set([
    "les", "des", "une", "sur", "pour", "par", "avec", "dans", "plus", "son", "ses",
    "aux", "est", "sont", "qui", "que", "mais", "pas", "chez", "apres", "avant",
    "entre", "vers", "the", "and", "for", "with", "from", "that", "this", "into",
    "over", "after", "amid", "what", "here", "today", "news",
  ]);
  const getImgKey = (url?: string | null): string => {
    if (!url || typeof url !== "string") return "";
    try {
      const parsed = new URL(url.trim());
      const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      const pathname = parsed.pathname.replace(/\/+$/, "").toLowerCase();
      if (!host || !pathname || pathname.length < 12) return "";
      if (/(default|placeholder|logo|avatar|1x1|favicon)/i.test(pathname)) return "";
      return `img:${host}${pathname}`;
    } catch {
      return "";
    }
  };
  const getSlugKey = (url?: string): string => {
    if (!url || typeof url !== "string") return "";
    try {
      const parsed = new URL(url.trim());
      const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
      if (host.includes("news.google.")) return "";
      const segments = parsed.pathname.split("/").map((s) => s.trim().toLowerCase()).filter(Boolean);
      const last = segments[segments.length - 1] || "";
      if (last.length >= 18 && (last.match(/-/g) || []).length >= 2) {
        return `slug:${last.replace(/\.(html?|php|aspx)$/i, "")}`;
      }
      return "";
    } catch {
      return "";
    }
  };
  const getTokens = (title: string): Set<string> => {
    const words = String(title || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !serverGenericWords.has(w));
    return new Set(words);
  };
  const nearDup = (a: Set<string>, b: Set<string>): boolean => {
    const minLen = Math.min(a.size, b.size);
    if (minLen < 4) return false;
    let overlap = 0;
    a.forEach((tok) => {
      if (b.has(tok)) overlap++;
    });
    return overlap / minLen >= 0.78;
  };

  const kept: Array<{ item: any; keys: string[]; tokens: Set<string> }> = [];
  const keyToIdx = new Map<string, number>();
  const registerKeys = (idx: number, keys: string[]) => {
    for (const k of keys) {
      if (k && !keyToIdx.has(k)) keyToIdx.set(k, idx);
    }
  };

  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      for (const item of r.value) {
        const titleKey = item.title
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .slice(0, 42);
        if (!titleKey) continue;
        const keys = [`t:${titleKey}`, getImgKey(item.banner_image), getSlugKey(item.url)].filter(Boolean);
        const tokens = getTokens(item.title);

        let matchIdx: number | undefined;
        for (const k of keys) {
          const found = keyToIdx.get(k);
          if (found !== undefined) {
            matchIdx = found;
            break;
          }
        }
        if (matchIdx === undefined && tokens.size >= 4) {
          for (let i = 0; i < kept.length; i++) {
            if (kept[i].item.lang === item.lang && nearDup(tokens, kept[i].tokens)) {
              matchIdx = i;
              break;
            }
          }
        }

        if (matchIdx === undefined) {
          const idx = kept.length;
          kept.push({ item, keys, tokens });
          registerKeys(idx, keys);
        } else {
          const existingEntry = kept[matchIdx];
          const existing = existingEntry.item;
          const candPref = item.lang === preferredLang;
          const existPref = existing.lang === preferredLang;
          const timeDiff = item._pubMs - existing._pubMs;
          const shouldReplace =
            (candPref && !existPref) ||
            (candPref === existPref &&
              (timeDiff > 5 * 60_000 ||
                (Math.abs(timeDiff) <= 5 * 60_000 && !existing.banner_image && Boolean(item.banner_image))));

          const mergedKeys = Array.from(new Set([...existingEntry.keys, ...keys]));
          if (shouldReplace) {
            kept[matchIdx] = {
              item: { ...item, banner_image: item.banner_image || existing.banner_image },
              keys: mergedKeys,
              tokens,
            };
          } else {
            if (!existing.banner_image && item.banner_image) {
              existing.banner_image = item.banner_image;
            }
            existingEntry.keys = mergedKeys;
          }
          registerKeys(matchIdx, mergedKeys);
        }
      }
    }
  }

  let allItems = kept.map((k) => k.item);
  allItems.sort((a, b) => {
    const diff = b._pubMs - a._pubMs;
    // Within the same minute, place the user's preferred language first
    if (Math.abs(diff) < 60_000) {
      const aPref = a.lang === preferredLang ? 1 : 0;
      const bPref = b.lang === preferredLang ? 1 : 0;
      if (aPref !== bPref) return bPref - aPref;
    }
    return diff;
  });

  // Prefer articles from the last 24h whenever there are plenty of fresh items
  const last24h = allItems.filter((item) => now - item._pubMs <= preferredAgeMs);
  if (last24h.length >= 20) {
    allItems = last24h;
  }

  const cleanedItems = allItems.slice(0, 140).map(({ _pubMs, ...rest }) => rest);
  const payload = { items: cleanedItems, lang, preferredLang, syncedAt: new Date().toISOString(), timestamp: now };
  if (cleanedItems.length > 0) {
    liveNewsCacheByLang[cacheKey] = payload;
  }
  res.json(payload);
});

// AI Market Analysis endpoint (100% live Gemini analysis, rate-limited)
app.post("/api/market-ai-analysis", async (req, res) => {
  const clientIp =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : req.socket.remoteAddress) || "unknown";
  const rate = checkAiRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    return res.status(429).json({
      error: `Trop de requêtes d'analyse IA. Veuillez patienter ${rate.retryAfterSec}s.`,
    });
  }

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
    const cleanSymbol = String(assetSymbol || '').trim().slice(0, 24);
    const cleanName = String(assetName || '').trim().slice(0, 60);
    const cleanTimeframe = String(timeframe || '1h').trim().slice(0, 10);
    const cleanNotes = userNotes ? String(userNotes).trim().slice(0, 500) : '';
    const numericPrice = Number(currentPrice);

    if (!cleanSymbol || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({ error: "Symbole et prix marché en temps réel requis pour l'analyse." });
    }

    const ai = getGeminiClient();

    const prompt = `
Tu es "TraderAI Copilot", un assistant d'analyse technique boursière senior et gestionnaire de risques de niveau Wall Street.
Analyse les données techniques réelles et les indicateurs actuels fournis ci-dessous pour l'actif **${cleanName} (${cleanSymbol})** sur l'unité de temps **${cleanTimeframe}**.

DONNÉES TECHNIQUES ACTUELLES :
- Actif : ${cleanName} (${cleanSymbol})
- Prix Actuel : $${numericPrice} (${priceChange24h >= 0 ? '+' : ''}${priceChange24h}%)
- Tendance globale identifiée : ${trend || 'Neutra/Mixte'}
- RSI (14) : ${rsi?.value ?? 'N/A'} (Zone : ${rsi?.status ?? 'Neutre'})
- MACD : Ligne = ${macd?.macdLine ?? 'N/A'}, Signal = ${macd?.signalLine ?? 'N/A'}, Histog. = ${macd?.histogram ?? 'N/A'} (${macd?.crossSignal ?? 'Neutre'})
- Bandes de Bollinger : Supérieure = $${bollinger?.upper ?? 'N/A'}, Moyenne = $${bollinger?.middle ?? 'N/A'}, Inférieure = $${bollinger?.lower ?? 'N/A'} (Position : ${bollinger?.position ?? 'N/A'})
- Moyennes Mobiles (EMA) : EMA 20 = $${ema20 ?? 'N/A'}, EMA 50 = $${ema50 ?? 'N/A'}, EMA 200 = $${ema200 ?? 'N/A'}
- Niveaux de Support clés : ${Array.isArray(supportLevels) ? supportLevels.slice(0, 6).join(', ') : 'N/A'}
- Niveaux de Résistance clés : ${Array.isArray(resistanceLevels) ? resistanceLevels.slice(0, 6).join(', ') : 'N/A'}
- Niveaux Fibonacci : 38.2% ($${fibonacci?.['38.2%'] ?? 'N/A'}), 50% ($${fibonacci?.['50%'] ?? 'N/A'}), 61.8% ($${fibonacci?.['61.8%'] ?? 'N/A'})
- Stochastique %K/%D : ${stochastic?.k ?? 'N/A'} / ${stochastic?.d ?? 'N/A'}
${cleanNotes ? `- Notes additionnelles du trader : ${cleanNotes}` : ''}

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
    const { createServer: createViteServer } = await import("vite");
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
    const distPath = process.env.DIST_PATH
      ? path.resolve(process.env.DIST_PATH)
      : path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Serveur de trading démarré sur http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  });
}

startServer();
