import type { Express } from "express";

const NEWS_CACHE_TTL_MS = 90_000;
const YAHOO_SEARCH_CACHE_TTL_MS = 3 * 60_000;
const OG_HIT_TTL_MS = 6 * 3600_000;
const OG_MISS_TTL_MS = 30 * 60_000;
const OG_CACHE_MAX_SIZE = 600;
const OG_MAX_ENRICH_PER_REQUEST = 24;
const OG_ENRICH_CONCURRENCY = 6;
const OG_MAX_BYTES = 65_536;
const RSS_CONCURRENCY = 32;
const liveNewsCacheByLang: Record<string, { items: any[]; syncedAt: string; timestamp: number }> = {};
const yahooSearchCache = new Map<string, { items: any[]; timestamp: number }>();
const ogImageCache = new Map<string, { url: string | null; expiresAt: number }>();

const OG_ALLOWED_HOSTS = [
  "cnbc.com",
  "cryptoast.fr",
  "finance.yahoo.com",
  "marketwatch.com",
  "wsj.com",
  "ft.com",
  "bbc.com",
  "bbc.co.uk",
  "cointelegraph.com",
  "decrypt.co",
  "journalducoin.com",
  "bitcoinist.com",
  "lapresse.ca",
  "lemonde.fr",
  "lefigaro.fr",
  "bfmtv.com",
  "lalibre.be",
  "ici.radio-canada.ca",
  "tvanouvelles.ca",
];

function isOgAllowedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return OG_ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

function setOgCache(articleUrl: string, imageUrl: string | null): void {
  if (ogImageCache.size >= OG_CACHE_MAX_SIZE) {
    const oldestKey = ogImageCache.keys().next().value;
    if (oldestKey !== undefined) ogImageCache.delete(oldestKey);
  }
  ogImageCache.set(articleUrl, {
    url: imageUrl,
    expiresAt: Date.now() + (imageUrl ? OG_HIT_TTL_MS : OG_MISS_TTL_MS),
  });
}

function extractOgImageFromHtml(html: string): string | null {
  const patterns = [
    /<meta\b[^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image:src|twitter:image)["'][^>]+content=["']([^"']+)["']/i,
    /<meta\b[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image:secure_url|og:image|twitter:image:src|twitter:image)["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (!m?.[1]) continue;
    let url = m[1].replace(/&amp;/g, "&").trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (/content-media\.investing\.com/i.test(url)) continue;
    if (/(pixel|tracker|spacer|1x1|favicon|sad-panda|default[-_]?(?:og|share|social)|placeholder|doubleclick)/i.test(url)) {
      continue;
    }
    if (url.startsWith("http://")) url = url.replace(/^http:\/\//i, "https://");
    return url;
  }
  return null;
}

async function fetchOgImage(articleUrl: string): Promise<string | null> {
  const cached = ogImageCache.get(articleUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }
  if (!isOgAllowedUrl(articleUrl)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(articleUrl, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      setOgCache(articleUrl, null);
      return null;
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.toLowerCase().includes("html")) {
      setOgCache(articleUrl, null);
      return null;
    }

    let html = "";
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let totalBytes = 0;
      while (totalBytes < OG_MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        totalBytes += value.byteLength;
        html += decoder.decode(value, { stream: true });
        const found = extractOgImageFromHtml(html);
        if (found) {
          reader.cancel().catch(() => {});
          setOgCache(articleUrl, found);
          return found;
        }
        if (/<\/head>/i.test(html)) {
          reader.cancel().catch(() => {});
          break;
        }
      }
      html += decoder.decode();
    } else {
      html = (await res.text()).slice(0, OG_MAX_BYTES);
    }

    const imageUrl = extractOgImageFromHtml(html);
    setOgCache(articleUrl, imageUrl);
    return imageUrl;
  } catch {
    setOgCache(articleUrl, null);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let nextIdx = 0;

  async function runWorker(): Promise<void> {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      try {
        const value = await worker(items[idx]);
        results[idx] = { status: "fulfilled", value };
      } catch (reason) {
        results[idx] = { status: "rejected", reason };
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&ndash;/gi, "-")
    .replace(/&mdash;/gi, "—")
    .replace(/&hellip;/gi, "...")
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

function inferNewsSentiment(text: string): {
  label: "Bullish" | "Somewhat-Bullish" | "Neutral" | "Somewhat-Bearish" | "Bearish";
  score: number;
} {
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

  const mediaMatches = block.matchAll(
    /<media:(?:content|thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/gi
  );
  for (const m of mediaMatches) {
    if (m[1]) candidates.push(m[1]);
  }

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
    if (/content-media\.investing\.com/i.test(url)) continue;
    if (/(pixel|tracker|spacer|1x1|feedburner|doubleclick)/i.test(url)) continue;
    if (url.startsWith("http://")) url = url.replace(/^http:\/\//i, "https://");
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
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return new Date(`${s.replace(" ", "T")}Z`);
  }
  return new Date(s);
}

function pickYahooThumbnailUrl(thumbnail: any): string | null {
  const resolutions = Array.isArray(thumbnail?.resolutions) ? thumbnail.resolutions : [];
  if (resolutions.length === 0) return null;
  const usable = resolutions
    .filter((r: any) => typeof r?.url === "string" && /^https?:\/\//i.test(r.url))
    .map((r: any) => ({
      url: String(r.url).replace(/^http:\/\//i, "https://").trim(),
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
      tag: String(r.tag || "").toLowerCase(),
    }))
    .filter((r: any) => !/(pixel|tracker|spacer|1x1|sad-panda)/i.test(r.url));
  if (usable.length === 0) return null;

  const medium = usable
    .filter((r: any) => r.width >= 360 && r.width <= 1600)
    .sort((a: any, b: any) => b.width - a.width);
  if (medium.length > 0) return medium[0].url;

  const original = usable.find((r: any) => r.tag === "original" || r.width >= 400);
  if (original) return original.url;

  const largest = usable.sort((a: any, b: any) => b.width - a.width)[0];
  return largest && largest.width >= 200 ? largest.url : null;
}

function normalizeYahooTicker(sym: string): string {
  const clean = String(sym || "").trim().toUpperCase();
  if (clean === "^GSPC") return "US500";
  if (clean === "^IXIC") return "NAS100";
  if (clean === "^DJI") return "US30";
  if (clean === "^FCHI") return "CAC40";
  if (clean === "^GDAXI") return "GER40";
  if (clean === "CL=F" || clean === "BZ=F") return "OIL";
  if (clean === "GC=F") return "GOLD";
  if (clean === "SI=F") return "SILVER";
  if (clean === "EURUSD=X") return "EUR/USD";
  if (clean === "BTC-USD") return "BTC";
  if (clean === "ETH-USD") return "ETH";
  if (clean === "SOL-USD") return "SOL";
  return clean.replace(/=X$|-USD$/, "");
}

async function fetchYahooSearchNews(
  query: string,
  feedLang: "fr" | "en",
  now: number,
  maxAgeMs: number,
  maxFutureMs: number
): Promise<Array<any>> {
  const cacheKey = `${feedLang}:${query.toLowerCase()}`;
  const cachedEntry = yahooSearchCache.get(cacheKey);
  if (cachedEntry && now - cachedEntry.timestamp < YAHOO_SEARCH_CACHE_TTL_MS) {
    return cachedEntry.items.filter(
      (item) => now - item._pubMs <= maxAgeMs && item._pubMs - now <= maxFutureMs
    );
  }

  const yLang = feedLang === "fr" ? "fr-FR" : "en-US";
  const yRegion = feedLang === "fr" ? "FR" : "US";
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    query
  )}&newsCount=20&quotesCount=0&lang=${yLang}&region=${yRegion}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "application/json",
    },
    signal:
      typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
        ? AbortSignal.timeout(4800)
        : undefined,
  });
  if (!res.ok) {
    return cachedEntry ? cachedEntry.items : [];
  }
  const data = await res.json();
  const news = Array.isArray(data?.news) ? data.news : [];
  const items: Array<any> = [];

  for (const n of news) {
    const title = String(n?.title || "").trim();
    const link = String(n?.link || "").trim();
    const pubSec = Number(n?.providerPublishTime);
    if (!title || !/^https?:\/\//i.test(link) || !Number.isFinite(pubSec) || pubSec <= 0) continue;
    const pubMs = pubSec * 1000;
    if (now - pubMs > maxAgeMs || pubMs - now > maxFutureMs) continue;

    const publisher = String(n?.publisher || "").trim() || (feedLang === "fr" ? "Yahoo Finance FR" : "Yahoo Finance");
    const bannerImage = pickYahooThumbnailUrl(n?.thumbnail);
    const sent = inferNewsSentiment(title);
    const related = Array.isArray(n?.relatedTickers)
      ? n.relatedTickers.map((t: any) => normalizeYahooTicker(String(t))).filter(Boolean)
      : [];
    const detected = detectNewsTickers(title);
    const tickers = Array.from(new Set([...related, ...detected])).slice(0, 6);
    const displaySource = publisher.toLowerCase().includes("yahoo")
      ? publisher
      : `${publisher} · Yahoo Finance`;

    const stableSlug = title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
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
      ticker_sentiment: (tickers.length > 0 ? tickers : ["MARKET"]).map((t) => ({
        ticker: t,
        relevance_score: "0.9",
        ticker_sentiment_score: String(sent.score),
        ticker_sentiment_label: sent.label,
      })),
      _pubMs: pubMs,
    });
  }

  items.sort((a, b) => b._pubMs - a._pubMs);
  const finalItems = items.slice(0, 18);
  if (finalItems.length > 0) {
    yahooSearchCache.set(cacheKey, { items: finalItems, timestamp: now });
  }
  return finalItems;
}

const FRENCH_FEEDS = [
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
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news.rss" },
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_25.rss" },
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_285.rss" },
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_11.rss" },
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_1.rss" },
  { source: "Investing.com FR", url: "https://fr.investing.com/rss/news_301.rss" },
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

const ENGLISH_FEEDS = [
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
  { source: "WSJ Markets", url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain" },
  { source: "Financial Times", url: "https://www.ft.com/rss/home" },
  { source: "MarketWatch", url: "https://feeds.marketwatch.com/marketwatch/topstories/" },
  { source: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { source: "Decrypt", url: "https://decrypt.co/feed" },
  { source: "Bitcoinist", url: "https://bitcoinist.com/feed/" },
];

export function registerNewsRoutes(app: Express): void {
  app.get("/api/news", async (req, res) => {
    const tickersQuery = String(req.query.tickers || "").trim().slice(0, 120);
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const rawLang = String(req.query.lang || "fr").toLowerCase();
    const lang = rawLang === "all" ? "all" : rawLang.startsWith("en") ? "en" : "fr";
    const rawPref = String(req.query.preferredLang || "").toLowerCase();
    const preferredLang: "fr" | "en" =
      rawPref === "en" ? "en" : rawPref === "fr" ? "fr" : lang === "en" ? "en" : "fr";
    const cacheKey = `${lang}:${preferredLang}:${tickersQuery.toLowerCase()}`;
    const now = Date.now();
    const cached = liveNewsCacheByLang[cacheKey];
    if (!forceRefresh && cached && now - cached.timestamp < NEWS_CACHE_TTL_MS && cached.items.length > 0) {
      return res.json({ ...cached, cached: true });
    }

    type FeedEntry = { source: string; url: string; isAggregator?: boolean; feedLang: "fr" | "en" };

    const feeds: FeedEntry[] =
      lang === "all"
        ? [
            ...FRENCH_FEEDS.map((f) => ({ ...f, feedLang: "fr" as const })),
            ...ENGLISH_FEEDS.map((f) => ({ ...f, feedLang: "en" as const })),
          ]
        : lang === "fr"
        ? FRENCH_FEEDS.map((f) => ({ ...f, feedLang: "fr" as const }))
        : ENGLISH_FEEDS.map((f) => ({ ...f, feedLang: "en" as const }));

    if (tickersQuery) {
      const cleanQ = tickersQuery
        .split(",")
        .map((s) => s.replace(/[^A-Za-z0-9._\-/\s]/g, "").trim())
        .filter(Boolean)
        .slice(0, 5)
        .join(" OR ");
      if (cleanQ) {
        if (lang === "fr" || lang === "all") {
          feeds.push({
            source: "Google Actualités",
            isAggregator: true,
            feedLang: "fr",
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(
              `(${cleanQ}) (bourse OR finance OR crypto OR marché) when:1d`
            )}&hl=fr&gl=FR&ceid=FR:fr`,
          });
        }
        if (lang === "en" || lang === "all") {
          feeds.push({
            source: "Google Finance",
            isAggregator: true,
            feedLang: "en",
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(
              `(${cleanQ}) (stock OR market OR crypto) when:1d`
            )}&hl=en-US&gl=US&ceid=US:en`,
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

    const yahooSearchTasks: Array<{ query: string; feedLang: "fr" | "en" }> = [];
    if (lang === "fr" || lang === "all") {
      yahooSearchTasks.push(
        { query: "^FCHI", feedLang: "fr" },
        { query: "NVDA", feedLang: "fr" }
      );
    }
    if (lang === "en" || lang === "all") {
      yahooSearchTasks.push(
        { query: "^GSPC", feedLang: "en" },
        { query: "^IXIC", feedLang: "en" },
        { query: "CL=F", feedLang: "en" },
        { query: "GC=F", feedLang: "en" },
        { query: "EURUSD=X", feedLang: "en" },
        { query: "bitcoin", feedLang: "en" }
      );
    }
    if (tickersQuery) {
      const extraTickers = tickersQuery
        .split(",")
        .map((s) => s.replace(/[^A-Za-z0-9.\-^=]/g, "").trim())
        .filter(Boolean)
        .slice(0, 3);
      for (const t of extraTickers) {
        yahooSearchTasks.push({ query: t, feedLang: preferredLang });
      }
    }

    const [results, yahooResults] = await Promise.all([
      mapWithConcurrency(feeds, RSS_CONCURRENCY, async (feed: FeedEntry) => {
      const fetchRes = await fetch(feed.url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/rss+xml, application/xml, text/xml, */*",
        },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(4000)
            : undefined,
      });
      if (!fetchRes.ok) return [];
      const xml = await fetchRes.text();
      const itemBlocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];

      const parsed = itemBlocks
        .slice(0, 80)
        .map((block) => {
          const rawTitle = extractXmlTag(block, "title");
          const sourceTag = extractXmlTag(block, "source") || feed.source;
          let title = rawTitle
            .replace(/^FinancialJuice:\s*/i, "")
            .replace(/\s*-\s*Google (?:Actualités|News)$/i, "")
            .replace(/^actualit[eé]s?\s+(?=[A-Z0-9])/i, "")
            .trim();
          if (feed.isAggregator && sourceTag && title.endsWith(` - ${sourceTag}`)) {
            title = title.slice(0, -` - ${sourceTag}`.length).trim();
          }
          if (!title || quoteSpamRegex.test(title) || isinCodeRegex.test(title)) return null;

          const link = extractXmlTag(block, "link") || "https://www.google.com/finance";
          const pubDateRaw = extractXmlTag(block, "pubDate");
          const pubDate = parseRssDate(pubDateRaw);
          const pubMs = pubDate.getTime();
          if (Number.isNaN(pubMs)) return null;
          if (now - pubMs > maxAgeMs || pubMs - now > maxFutureMs) return null;

          const timePublished = pubDate.toISOString();
          const rawSummary = extractXmlTag(block, "description")
            .replace(/^FinancialJuice:\s*/i, "")
            .trim();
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
            url: /^https?:\/\//i.test(link) ? link : "https://www.google.com/finance",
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

      parsed.sort((a, b) => b._pubMs - a._pubMs);
      return parsed.slice(0, 18);
      }),
      mapWithConcurrency(yahooSearchTasks, 6, (task) =>
        fetchYahooSearchNews(task.query, task.feedLang, now, maxAgeMs, maxFutureMs)
      ),
    ]);
    const combinedResults = [...yahooResults, ...results];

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
        const segments = parsed.pathname
          .split("/")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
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

    for (const r of combinedResults) {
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
                  (Math.abs(timeDiff) <= 5 * 60_000 &&
                    !existing.banner_image &&
                    Boolean(item.banner_image))));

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
      if (Math.abs(diff) < 60_000) {
        const aPref = a.lang === preferredLang ? 1 : 0;
        const bPref = b.lang === preferredLang ? 1 : 0;
        if (aPref !== bPref) return bPref - aPref;
      }
      return diff;
    });

    const last24h = allItems.filter((item) => now - item._pubMs <= preferredAgeMs);
    if (last24h.length >= 20) {
      allItems = last24h;
    }

    const cleanedItems = allItems.slice(0, 140).map(({ _pubMs, ...rest }) => rest);

    // Attach already-cached OG images immediately; fetch uncached ones in the background so responses stay fast
    const ogTargets: any[] = [];
    for (const item of cleanedItems) {
      if (!item.banner_image && isOgAllowedUrl(item.url)) {
        const cachedOg = ogImageCache.get(item.url);
        if (cachedOg && cachedOg.expiresAt > now) {
          if (cachedOg.url) item.banner_image = cachedOg.url;
        } else if (ogTargets.length < OG_MAX_ENRICH_PER_REQUEST) {
          ogTargets.push(item);
        }
      }
    }

    const payload = {
      items: cleanedItems,
      lang,
      preferredLang,
      syncedAt: new Date().toISOString(),
      timestamp: now,
    };
    if (cleanedItems.length > 0) {
      liveNewsCacheByLang[cacheKey] = payload;
    } else if (cached && cached.items.length > 0) {
      return res.json({ ...cached, cached: true, stale: true });
    }
    res.json({ ...payload, cached: false });

    if (ogTargets.length > 0) {
      void mapWithConcurrency(ogTargets, OG_ENRICH_CONCURRENCY, async (item) => {
        const ogUrl = await fetchOgImage(item.url);
        if (ogUrl) {
          item.banner_image = ogUrl;
        }
      });
    }
  });
}
