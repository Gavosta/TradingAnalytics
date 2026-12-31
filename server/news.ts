import type { Express } from "express";

const NEWS_CACHE_TTL_MS = 45_000;
const RSS_CONCURRENCY = 8;
const liveNewsCacheByLang: Record<string, { items: any[]; syncedAt: string; timestamp: number }> = {};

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

    const results = await mapWithConcurrency(feeds, RSS_CONCURRENCY, async (feed: FeedEntry) => {
      const fetchRes = await fetch(feed.url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/rss+xml, application/xml, text/xml, */*",
        },
        signal:
          typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
            ? AbortSignal.timeout(4800)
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
    });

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
  });
}
