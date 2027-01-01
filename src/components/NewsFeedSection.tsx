import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  RefreshCw,
  Search,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Filter,
  Check,
  Sparkles,
  Clock,
  Radio,
  X,
  Tag,
  Layers,
  Flame,
  Star,
} from 'lucide-react';
import { NewsItem } from '../types';
import { getApiUrl } from '../utils/apiConfig';
import { fetchNativeNews, shouldUseNativeDirectFeeds } from '../services/nativeApiFallback';
import { formatNewsTimeWithOffset, parseNewsTimestampToMs } from '../utils/timezone';
import { translateNewsItem, translateSentimentLabel } from '../utils/newsTranslator';
import { deduplicateNewsWithLanguagePriority, inferItemLang } from '../utils/newsDedup';

interface NewsFeedSectionProps {
  selectedTickers?: string[];
  onUpdateSelectedTickers?: (tickers: string[]) => void;
  newsSource?: 'forexfactory' | 'yahoo' | 'all';
  onUpdateNewsSource?: (source: 'forexfactory' | 'yahoo' | 'all') => void;
}

export interface InstrumentItem {
  symbol: string;
  name: string;
  category: 'Indices' | 'Actions' | 'Crypto' | 'Forex & Matières Premières';
}

export const ALL_MARKET_INSTRUMENTS: InstrumentItem[] = [
  // Indices
  { symbol: 'NAS100', name: 'Nasdaq 100 (US Tech)', category: 'Indices' },
  { symbol: 'US500', name: 'S&P 500 (US 500)', category: 'Indices' },
  { symbol: 'US30', name: 'Dow Jones Industrial 30', category: 'Indices' },
  { symbol: 'GER40', name: 'DAX 40 Allemagne', category: 'Indices' },
  { symbol: 'FRA40', name: 'CAC 40 France', category: 'Indices' },
  { symbol: 'UK100', name: 'FTSE 100 Londres', category: 'Indices' },
  { symbol: 'JPN225', name: 'Nikkei 225 Japon', category: 'Indices' },
  { symbol: 'USDX', name: 'Dollar Index (DXY)', category: 'Indices' },

  // Actions / Stocks
  { symbol: 'NVDA', name: 'NVIDIA Corp', category: 'Actions' },
  { symbol: 'AAPL', name: 'Apple Inc', category: 'Actions' },
  { symbol: 'TSLA', name: 'Tesla Inc', category: 'Actions' },
  { symbol: 'MSFT', name: 'Microsoft Corp', category: 'Actions' },
  { symbol: 'GOOGL', name: 'Alphabet / Google', category: 'Actions' },
  { symbol: 'AMZN', name: 'Amazon.com Inc', category: 'Actions' },
  { symbol: 'META', name: 'Meta Platforms (Facebook)', category: 'Actions' },
  { symbol: 'NFLX', name: 'Netflix Inc', category: 'Actions' },
  { symbol: 'AMD', name: 'Advanced Micro Devices', category: 'Actions' },
  { symbol: 'DIS', name: 'Walt Disney Co', category: 'Actions' },
  { symbol: 'BAC', name: 'Bank of America', category: 'Actions' },
  { symbol: 'JPM', name: 'JPMorgan Chase & Co', category: 'Actions' },

  // Cryptomonnaies
  { symbol: 'BTC', name: 'Bitcoin (BTC/USD)', category: 'Crypto' },
  { symbol: 'ETH', name: 'Ethereum (ETH/USD)', category: 'Crypto' },
  { symbol: 'SOL', name: 'Solana (SOL/USD)', category: 'Crypto' },
  { symbol: 'XRP', name: 'Ripple (XRP/USD)', category: 'Crypto' },
  { symbol: 'ADA', name: 'Cardano (ADA/USD)', category: 'Crypto' },
  { symbol: 'DOGE', name: 'Dogecoin (DOGE/USD)', category: 'Crypto' },
  { symbol: 'BNB', name: 'Binance Coin (BNB/USD)', category: 'Crypto' },
  { symbol: 'AVAX', name: 'Avalanche (AVAX/USD)', category: 'Crypto' },

  // Forex & Matières Premières
  { symbol: 'XAU/USD', name: 'Or Spot / US Dollar (Gold)', category: 'Forex & Matières Premières' },
  { symbol: 'GOLD', name: 'Or Spot (Gold)', category: 'Forex & Matières Premières' },
  { symbol: 'XAG/USD', name: 'Argent / US Dollar (Silver)', category: 'Forex & Matières Premières' },
  { symbol: 'WTI/USD', name: 'Pétrole Brut WTI (Crude Oil)', category: 'Forex & Matières Premières' },
  { symbol: 'OIL', name: 'Pétrole Brut (Crude Oil)', category: 'Forex & Matières Premières' },
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'Forex & Matières Premières' },
  { symbol: 'GBP/USD', name: 'Livre Sterling / US Dollar', category: 'Forex & Matières Premières' },
  { symbol: 'USD/JPY', name: 'US Dollar / Yen Japonais', category: 'Forex & Matières Premières' },
  { symbol: 'AUD/USD', name: 'Dollar Australien / US Dollar', category: 'Forex & Matières Premières' },
  { symbol: 'USD/CAD', name: 'US Dollar / Dollar Canadien', category: 'Forex & Matières Premières' },
];

/** Category mapping definition for high-precision filtering */
const CATEGORY_MAP: Record<
  string,
  {
    symbols: string[];
    keywords: string[];
  }
> = {
  Indices: {
    symbols: [
      'NAS100',
      'US500',
      'US30',
      'GER40',
      'FRA40',
      'UK100',
      'JPN225',
      'JP225',
      'USDX',
      'SPX',
      'NDX',
      'DJI',
      'DAX',
      'CAC40',
      'CAC',
      'NIKKEI',
      'DXY',
      'FTSE',
      'INDEX',
      'INDICE',
    ],
    keywords: [
      'indice',
      'indices',
      'nasdaq',
      's&p 500',
      's&p',
      'sp500',
      'dow jones',
      'dow',
      'dax',
      'cac 40',
      'cac40',
      'nikkei',
      'wall street',
      'ftse',
      'dollar index',
      'dxy',
      'bourse',
      'places boursières',
      'marchés d\'actions',
      'places financières',
      'marchés mondiaux',
    ],
  },
  Actions: {
    symbols: [
      'NVDA',
      'AAPL',
      'TSLA',
      'MSFT',
      'GOOGL',
      'AMZN',
      'META',
      'NFLX',
      'AMD',
      'DIS',
      'BAC',
      'JPM',
      'LVMH',
      'TOTAL',
      'MC',
      'OR',
      'TTE',
      'BNP',
      'SAN',
      'RMS',
      'AIR',
      'SU',
    ],
    keywords: [
      'action',
      'actions',
      'stock',
      'stocks',
      'equity',
      'equities',
      'nvidia',
      'apple',
      'tesla',
      'microsoft',
      'google',
      'alphabet',
      'amazon',
      'meta',
      'netflix',
      'semiconducteur',
      'semi-conducteur',
      'bénéfice',
      'dividende',
      'trimestre',
      'résultats',
      'titre',
      'capitalisation',
      'robotaxi',
      'valeurs technologiques',
      'aéronautique',
    ],
  },
  Crypto: {
    symbols: [
      'BTC',
      'ETH',
      'SOL',
      'XRP',
      'ADA',
      'DOGE',
      'BNB',
      'AVAX',
      'MATIC',
      'DOT',
      'LINK',
      'NEAR',
      'TON',
      'CRYPTO',
    ],
    keywords: [
      'crypto',
      'cryptomonnaie',
      'cryptomonnaies',
      'bitcoin',
      'ethereum',
      'solana',
      'ripple',
      'blockchain',
      'token',
      'tokens',
      'altcoin',
      'altcoins',
      'etf spot',
      'binance',
      'coinbase',
      'defi',
      'halving',
      'minage',
      'web3',
      'satoshi',
    ],
  },
  'Forex & Matières Premières': {
    symbols: [
      'EUR/USD',
      'GBP/USD',
      'USD/JPY',
      'AUD/USD',
      'USD/CAD',
      'EURUSD',
      'GBPUSD',
      'USDJPY',
      'USDCAD',
      'AUDUSD',
      'XAU/USD',
      'GOLD',
      'XAG/USD',
      'SILVER',
      'WTI/USD',
      'OIL',
      'BRENT',
      'XAU',
      'XAG',
      'USD',
      'EUR',
      'JPY',
      'GBP',
      'CAD',
      'AUD',
      'CHF',
      'FOREX',
    ],
    keywords: [
      'forex',
      'devise',
      'devises',
      'currency',
      'currencies',
      'taux de change',
      'or ',
      'or spot',
      'gold',
      'argent ',
      'silver',
      'pétrole',
      'petrole',
      'crude oil',
      'oil',
      'brent',
      'wti',
      'matières premières',
      'matieres premieres',
      'commodities',
      'banque centrale',
      'fed',
      'réserve fédérale',
      'reserve federale',
      'bce',
      'boe',
      'boj',
      'bank of england',
      'bank of japan',
      'taux d\'intérêt',
      'taux d\'interet',
      'inflation',
      'politique monétaire',
      'politique monetaire',
      'calendrier',
      'eia',
      'opec',
      'opep',
      'nfp',
      'cpi',
      'fomc',
    ],
  },
};

/** Checks if a NewsItem matches the given Category */
function itemMatchesCategory(item: NewsItem, category: string): boolean {
  if (!category || category === 'TOUT') return true;
  const config = CATEGORY_MAP[category];
  if (!config) return true;

  // Check ticker sentiments
  if (item.ticker_sentiment && item.ticker_sentiment.length > 0) {
    const hasTickerMatch = item.ticker_sentiment.some((ts) => {
      const sym = ts.ticker.toUpperCase();
      return config.symbols.some((s) => s === sym || sym.includes(s) || s.includes(sym));
    });
    if (hasTickerMatch) return true;
  }

  // Check title, summary and source text
  const fullText = `${item.title} ${item.summary} ${item.source || ''}`.toLowerCase();

  const hasKeyword = config.keywords.some((kw) => fullText.includes(kw.toLowerCase()));
  if (hasKeyword) return true;

  const hasSymbolInText = config.symbols.some((sym) => {
    if (sym.length < 3) return false;
    const cleanSym = sym.toLowerCase().replace('/', '');
    const cleanFull = fullText.replace(/[\/\-_]/g, '');
    return cleanFull.includes(cleanSym);
  });
  if (hasSymbolInText) return true;

  return false;
}

/** Checks if a NewsItem matches the search query */
function itemMatchesSearchQuery(item: NewsItem, query: string): boolean {
  const cleanQ = query.trim().toLowerCase();
  if (!cleanQ) return true;

  const fullText = `${item.title} ${item.summary} ${item.source || ''}`.toLowerCase();
  if (fullText.includes(cleanQ)) return true;

  if (item.ticker_sentiment && item.ticker_sentiment.length > 0) {
    const tickerMatch = item.ticker_sentiment.some((ts) => {
      const sym = ts.ticker.toLowerCase();
      const qNoSlash = cleanQ.replace('/', '');
      const symNoSlash = sym.replace('/', '');
      return sym.includes(cleanQ) || cleanQ.includes(sym) || symNoSlash.includes(qNoSlash);
    });
    if (tickerMatch) return true;
  }

  // Synonyms and aliases
  const aliases: Record<string, string[]> = {
    or: ['gold', 'xau', 'xau/usd', 'or spot'],
    gold: ['or', 'xau', 'xau/usd'],
    argent: ['silver', 'xag', 'xag/usd'],
    silver: ['argent', 'xag', 'xag/usd'],
    petrole: ['oil', 'wti', 'brent', 'crude'],
    pétrole: ['oil', 'wti', 'brent', 'crude'],
    oil: ['pétrole', 'petrole', 'wti', 'brent'],
    bitcoin: ['btc', 'bitcoin'],
    btc: ['bitcoin', 'btc'],
    ethereum: ['eth', 'ethereum'],
    eth: ['ethereum', 'eth'],
    solana: ['sol', 'solana'],
    sol: ['solana', 'sol'],
    nasdaq: ['nas100', 'ndx', 'tech'],
    nas100: ['nasdaq', 'nas100'],
    sp500: ['us500', 's&p', 'spx'],
    's&p': ['us500', 'sp500', 'spx'],
    dow: ['us30', 'dji', 'dow jones'],
    us30: ['dow', 'dow jones'],
    dax: ['ger40', 'dax 40'],
    cac: ['fra40', 'cac 40'],
    dxy: ['usdx', 'dollar index', 'dollar us'],
    dollar: ['usd', 'dxy', 'usdx', 'dollar'],
    euro: ['eur', 'eur/usd', 'euro'],
    yen: ['jpy', 'usd/jpy', 'yen'],
    livre: ['gbp', 'gbp/usd', 'sterling'],
    nvidia: ['nvda'],
    nvda: ['nvidia'],
    apple: ['aapl'],
    aapl: ['apple'],
    tesla: ['tsla'],
    tsla: ['tesla'],
    microsoft: ['msft'],
    msft: ['microsoft'],
    google: ['googl', 'alphabet'],
    googl: ['google', 'alphabet'],
    amazon: ['amzn'],
    amzn: ['amazon'],
  };

  for (const [key, aliasList] of Object.entries(aliases)) {
    if (cleanQ === key || cleanQ.includes(key)) {
      if (
        aliasList.some(
          (alias) =>
            fullText.includes(alias) ||
            (item.ticker_sentiment &&
              item.ticker_sentiment.some((ts) => ts.ticker.toLowerCase().includes(alias)))
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

const FAVORITE_CANONICAL_MAP: Record<string, string[]> = {
  GOLD: ['GOLD', 'XAU', 'XAUUSD'],
  XAUUSD: ['GOLD', 'XAU', 'XAUUSD'],
  XAU: ['GOLD', 'XAU', 'XAUUSD'],
  SILVER: ['SILVER', 'XAG', 'XAGUSD'],
  XAGUSD: ['SILVER', 'XAG', 'XAGUSD'],
  XAG: ['SILVER', 'XAG', 'XAGUSD'],
  OIL: ['OIL', 'WTI', 'WTIUSD', 'BRENT', 'USOIL', 'UKOIL', 'CRUDE'],
  WTIUSD: ['OIL', 'WTI', 'WTIUSD', 'BRENT', 'USOIL', 'UKOIL', 'CRUDE'],
  WTI: ['OIL', 'WTI', 'WTIUSD', 'BRENT'],
  BRENT: ['OIL', 'BRENT', 'UKOIL'],
  USDX: ['USDX', 'DXY', 'DX'],
  DXY: ['USDX', 'DXY', 'DX'],
  NAS100: ['NAS100', 'NDX', 'NASDAQ'],
  US500: ['US500', 'SPX', 'SP500'],
  US30: ['US30', 'DJI', 'DOW'],
  GER40: ['GER40', 'DAX'],
  FRA40: ['FRA40', 'CAC40', 'CAC'],
  CAC40: ['FRA40', 'CAC40', 'CAC'],
  JPN225: ['JPN225', 'JP225', 'NIKKEI'],
  JP225: ['JPN225', 'JP225', 'NIKKEI'],
  BTC: ['BTC', 'BTCUSD', 'BITCOIN'],
  ETH: ['ETH', 'ETHUSD', 'ETHEREUM'],
  SOL: ['SOL', 'SOLUSD', 'SOLANA'],
  XRP: ['XRP', 'XRPUSD', 'RIPPLE'],
  ADA: ['ADA', 'ADAUSD', 'CARDANO'],
  DOGE: ['DOGE', 'DOGEUSD', 'DOGECOIN'],
  BNB: ['BNB', 'BNBUSD'],
  AVAX: ['AVAX', 'AVAXUSD', 'AVALANCHE'],
};

const FAVORITE_KEYWORD_MAP: Record<string, string[]> = {
  GOLD: ['gold', 'xau', 'xauusd', 'cours de l\'or', 'once d\'or', 'métal jaune', 'or spot'],
  XAUUSD: ['gold', 'xau', 'xauusd', 'cours de l\'or', 'once d\'or', 'métal jaune', 'or spot'],
  SILVER: ['silver', 'xag', 'xagusd'],
  XAGUSD: ['silver', 'xag', 'xagusd'],
  OIL: ['oil', 'crude', 'wti', 'brent', 'pétrole', 'petrole', 'opec', 'opep'],
  WTIUSD: ['oil', 'crude', 'wti', 'brent', 'pétrole', 'petrole', 'opec', 'opep'],
  USDX: ['dollar', 'dxy', 'usdx', 'fed', 'fomc', 'powell'],
  DXY: ['dollar', 'dxy', 'usdx', 'fed', 'fomc', 'powell'],
  NAS100: ['nasdaq', 'nas100', 'qqq'],
  US500: ['s&p 500', 's&p500', 'sp500', 'us500'],
  US30: ['dow jones', 'us30'],
  GER40: ['dax', 'ger40'],
  FRA40: ['cac 40', 'cac40', 'fra40'],
  CAC40: ['cac 40', 'cac40', 'fra40'],
  BTC: ['bitcoin', 'btc'],
  ETH: ['ethereum', 'eth'],
  SOL: ['solana'],
  NVDA: ['nvidia', 'nvda'],
  AAPL: ['apple', 'aapl'],
  TSLA: ['tesla', 'tsla'],
  MSFT: ['microsoft', 'msft'],
  GOOGL: ['google', 'alphabet', 'googl'],
  AMZN: ['amazon', 'amzn'],
  META: ['meta', 'facebook'],
  NFLX: ['netflix', 'nflx'],
  AMD: ['amd'],
  EURUSD: ['eur/usd', 'eurusd'],
  GBPUSD: ['gbp/usd', 'gbpusd'],
  USDJPY: ['usd/jpy', 'usdjpy'],
  AUDUSD: ['aud/usd', 'audusd'],
  USDCAD: ['usd/cad', 'usdcad'],
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function itemMatchesFavoriteTickers(item: NewsItem, favorites: string[]): boolean {
  if (!favorites || favorites.length === 0) return false;

  const itemTickers = new Set(
    (item.ticker_sentiment || []).map((ts) => ts.ticker.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  );
  const fullText = `${item.title} ${item.summary || ''}`.toLowerCase();

  for (const rawFav of favorites) {
    const cleanFav = rawFav.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanFav) continue;

    // 1. Canonical ticker match (matches the exact highlighted $TICKER tags)
    const canonicalSet = FAVORITE_CANONICAL_MAP[cleanFav] || [cleanFav];
    if (canonicalSet.some((c) => itemTickers.has(c))) {
      return true;
    }

    // 2. Base symbol match for pairs like BTC/USD -> BTC
    const baseSym = rawFav.trim().toUpperCase().split('/')[0].replace(/[^A-Z0-9]/g, '');
    if (baseSym.length >= 3 && itemTickers.has(baseSym)) {
      return true;
    }

    // 3. Word-boundary keyword match in title/summary
    const keywords = FAVORITE_KEYWORD_MAP[cleanFav] || (baseSym.length >= 3 ? [baseSym.toLowerCase()] : []);
    for (const kw of keywords) {
      const pattern = kw.length <= 4 && /^[a-z0-9]+$/i.test(kw)
        ? new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i')
        : new RegExp(escapeRegExp(kw), 'i');
      if (pattern.test(fullText)) {
        return true;
      }
    }
  }

  return false;
}

function isTickerWatched(ticker: string, favorites: string[]): boolean {
  if (!favorites || favorites.length === 0) return false;
  const cleanTicker = ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanTicker) return false;
  const tickerCanon = FAVORITE_CANONICAL_MAP[cleanTicker] || [cleanTicker];
  return favorites.some((rawFav) => {
    const cleanFav = rawFav.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanFav) return false;
    if (cleanFav === cleanTicker) return true;
    const favCanon = FAVORITE_CANONICAL_MAP[cleanFav] || [cleanFav];
    return favCanon.some((c) => tickerCanon.includes(c));
  });
}

export const NewsFeedSection: React.FC<NewsFeedSectionProps> = ({
  selectedTickers: externalSelectedTickers,
  onUpdateSelectedTickers,
  newsSource: externalNewsSource,
  onUpdateNewsSource,
}) => {
  const { language, t } = useLanguage();
  const utcOffsetHours = -new Date().getTimezoneOffset() / 60;

  // Multi-source aggregation active permanently across all 5 providers
  const activeSource = 'all';

  // Selected tickers state
  const [internalTickers, setInternalTickers] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_news_tickers');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ['BTC', 'AAPL', 'NVDA', 'NAS100'];
  });

  const selectedTickers = externalSelectedTickers !== undefined ? externalSelectedTickers : internalTickers;
  const setSelectedTickers = (updater: string[] | ((prev: string[]) => string[])) => {
    const nextVal = typeof updater === 'function' ? updater(selectedTickers) : updater;
    if (onUpdateSelectedTickers) {
      onUpdateSelectedTickers(nextVal);
    } else {
      setInternalTickers(nextVal);
    }
  };

  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('TOUT');
  const [feedLangScope, setFeedLangScope] = useState<'all' | 'fr' | 'en'>(() => {
    try {
      const saved = localStorage.getItem('trading_app_news_lang_scope');
      if (saved === 'all' || saved === 'fr' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'all';
  });
  const [maxAgeFilter, setMaxAgeFilter] = useState<'1h' | '6h' | '24h' | 'all'>('all');
  const [lastRefreshed, setLastRefreshed] = useState<string>('');
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_news_source', activeSource);
    } catch {
      // ignore
    }
  }, [activeSource]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_news_tickers', JSON.stringify(selectedTickers));
    } catch {
      // ignore
    }
  }, [selectedTickers]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_news_lang_scope', feedLangScope);
    } catch {
      // ignore
    }
  }, [feedLangScope]);

  const loadNews = async (forceRefresh = false, silent = false) => {
    if (!silent) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    let items: NewsItem[] = [];

    try {
      const preferredLang: 'fr' | 'en' = language === 'en' ? 'en' : 'fr';
      const params = new URLSearchParams();
      params.set('lang', feedLangScope);
      params.set('preferredLang', preferredLang);
      if (selectedTickers.length > 0) params.set('tickers', selectedTickers.slice(0, 5).join(','));
      if (forceRefresh) params.set('refresh', '1');
      const qs = params.toString();

      const rssItems = shouldUseNativeDirectFeeds()
        ? await fetchNativeNews({
            lang: feedLangScope,
            preferredLang,
            tickers: selectedTickers.length > 0 ? selectedTickers.slice(0, 5).join(',') : undefined,
            forceRefresh,
          }).then((r) => r.items)
        : await fetch(getApiUrl(`/api/news${qs ? `?${qs}` : ''}`), {
            cache: 'no-store',
            signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(15000) : undefined,
          }).then(async (r) => (r.ok ? ((await r.json())?.items as NewsItem[]) : []));

      const safeItems = Array.isArray(rssItems)
        ? rssItems.filter(
            (item) =>
              item.source !== 'Forex Factory' &&
              !String(item.title || '').startsWith('[Forex Factory]')
          )
        : [];

      // De-duplicate across titles, cover images, URL slugs, and near-duplicates while prioritizing chosen language
      items = deduplicateNewsWithLanguagePriority(safeItems, preferredLang, (item) =>
        parseNewsTimestampToMs(item.time_published)
      );
    } catch (e: any) {
      const msg = String(e?.message || '').toLowerCase();
      const isBenignAbort =
        e?.name === 'AbortError' ||
        e?.name === 'TimeoutError' ||
        msg.includes('aborted') ||
        msg.includes('timed out');
      if (!isBenignAbort) {
        console.warn('Error loading live news:', e);
      }
      if (isBenignAbort && newsList.length > 0) {
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }
      items = [];
    }

    // Sort strictly newest-first within the last 48h
    const nowMs = Date.now();
    const preferredSortLang: 'fr' | 'en' = language === 'en' ? 'en' : 'fr';
    items = items.filter((item) => {
      const ms = parseNewsTimestampToMs(item.time_published);
      return ms > 0 && nowMs - ms <= 48 * 3600_000;
    });
    items.sort((a, b) => {
      const timeA = parseNewsTimestampToMs(a.time_published);
      const timeB = parseNewsTimestampToMs(b.time_published);
      const futureA = timeA > nowMs + 60_000;
      const futureB = timeB > nowMs + 60_000;
      if (futureA !== futureB) return futureA ? 1 : -1;
      const diff = futureA ? timeA - timeB : timeB - timeA;
      if (Math.abs(diff) < 60_000) {
        const aPref = inferItemLang(a) === preferredSortLang ? 1 : 0;
        const bPref = inferItemLang(b) === preferredSortLang ? 1 : 0;
        if (aPref !== bPref) return bPref - aPref;
      }
      return diff;
    });

    if (items.length > 0 || !silent) {
      setNewsList(items);
    }
    setNowTick(Date.now());
    setIsLoading(false);
    setIsRefreshing(false);
    setLastRefreshed(
      new Date().toLocaleTimeString(language === 'en' ? 'en-US' : 'fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  useEffect(() => {
    loadNews(false, newsList.length > 0);
    const timer = setInterval(() => {
      if (!document.hidden) loadNews(false, true);
    }, 30000);
    const tickTimer = setInterval(() => {
      if (!document.hidden) setNowTick(Date.now());
    }, 30000);

    const handleForceRefresh = () => {
      loadNews(true, newsList.length > 0);
    };
    const handleVisibility = () => {
      if (!document.hidden) {
        setNowTick(Date.now());
        loadNews(false, true);
      }
    };
    window.addEventListener('api_keys_updated', handleForceRefresh);
    window.addEventListener('account_connected_refresh', handleForceRefresh);
    window.addEventListener('app_force_refresh', handleForceRefresh);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      clearInterval(tickTimer);
      window.removeEventListener('api_keys_updated', handleForceRefresh);
      window.removeEventListener('account_connected_refresh', handleForceRefresh);
      window.removeEventListener('app_force_refresh', handleForceRefresh);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [selectedTickers, activeSource, feedLangScope, language]);

  const toggleTicker = (sym: string) => {
    const cleanSym = sym.trim().toUpperCase();
    if (selectedTickers.includes(cleanSym)) {
      setSelectedTickers(selectedTickers.filter((t) => t !== cleanSym));
    } else {
      setSelectedTickers([...selectedTickers, cleanSym]);
    }
  };

  const removeTicker = (sym: string) => {
    setSelectedTickers(selectedTickers.filter((t) => t !== sym));
  };

  // Search filtered market instruments matching searchQuery
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    return ALL_MARKET_INSTRUMENTS.filter((inst) => {
      const symbolMatch = inst.symbol.toLowerCase().includes(q);
      const nameMatch = inst.name.toLowerCase().includes(q);
      const catMatch = inst.category.toLowerCase().includes(q);

      const frenchMetalMatch =
        (q === 'or' || q === 'argent' || q === 'metal' || q === 'métal' || q === 'pétrole') &&
        inst.category === 'Forex & Matières Premières';
      const frenchActionMatch =
        (q === 'action' || q === 'actions' || q === 'stock' || q === 'stocks') &&
        inst.category === 'Actions';
      const frenchIndiceMatch =
        (q === 'indice' || q === 'indices' || q === 'index' || q === 'nasdaq' || q === 'sp500' || q === 'dow') &&
        inst.category === 'Indices';
      const frenchCryptoMatch =
        (q === 'crypto' || q === 'cryptos' || q === 'bitcoin') &&
        inst.category === 'Crypto';
      const frenchForexMatch =
        (q === 'forex' || q === 'devise' || q === 'devises') &&
        inst.category === 'Forex & Matières Premières';

      return (
        symbolMatch ||
        nameMatch ||
        catMatch ||
        frenchMetalMatch ||
        frenchActionMatch ||
        frenchIndiceMatch ||
        frenchCryptoMatch ||
        frenchForexMatch
      );
    });
  }, [searchQuery]);

  // Dynamic count of articles per category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      TOUT: newsList.length,
      Indices: 0,
      Actions: 0,
      Crypto: 0,
      'Forex & Matières Premières': 0,
    };
    newsList.forEach((item) => {
      if (itemMatchesCategory(item, 'Indices')) counts['Indices']++;
      if (itemMatchesCategory(item, 'Actions')) counts['Actions']++;
      if (itemMatchesCategory(item, 'Crypto')) counts['Crypto']++;
      if (itemMatchesCategory(item, 'Forex & Matières Premières')) counts['Forex & Matières Premières']++;
    });
    return counts;
  }, [newsList]);

  // Filter and sort news items (strictly most recent first)
  const filteredNewsList = useMemo(() => {
    const maxAgeMs =
      maxAgeFilter === '1h'
        ? 3600_000
        : maxAgeFilter === '6h'
        ? 6 * 3600_000
        : maxAgeFilter === '24h'
        ? 24 * 3600_000
        : Infinity;

    return newsList
      .filter((item) => {
        // 1. Filter by freshness window (upcoming events remain visible on 'all' and '24h')
        if (maxAgeMs !== Infinity) {
          const itemMs = parseNewsTimestampToMs(item.time_published);
          const age = nowTick - itemMs;
          if (age < -60_000) {
            if (maxAgeFilter === '1h' || maxAgeFilter === '6h') return false;
          } else if (age > maxAgeMs) {
            return false;
          }
        }

        // 2. Filter by category
        if (!itemMatchesCategory(item, activeCategoryFilter)) {
          return false;
        }

        // 3. Filter by search query (symbol, company name, or keyword)
        if (searchQuery.trim()) {
          if (!itemMatchesSearchQuery(item, searchQuery)) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = parseNewsTimestampToMs(a.time_published);
        const timeB = parseNewsTimestampToMs(b.time_published);
        const futureA = timeA > nowTick + 60_000;
        const futureB = timeB > nowTick + 60_000;
        if (futureA !== futureB) return futureA ? 1 : -1;

        // Prioritize articles matching watched favorite tickers first
        if (selectedTickers.length > 0) {
          const favA = itemMatchesFavoriteTickers(a, selectedTickers);
          const favB = itemMatchesFavoriteTickers(b, selectedTickers);
          if (favA !== favB) return favA ? -1 : 1;
        }

        return futureA ? timeA - timeB : timeB - timeA;
      });
  }, [newsList, activeCategoryFilter, searchQuery, maxAgeFilter, nowTick, selectedTickers]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setActiveCategoryFilter('TOUT');
    setMaxAgeFilter('all');
  };

  return (
    <div className="space-y-4">
      {/* Main Control Panel */}
      <div className="glass-panel rounded-2xl p-3.5 sm:p-5 shadow-2xl space-y-4 border border-slate-800/80">

        {/* Global Instrument & Symbol Search Bar */}
        <div className="space-y-2">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-cyan-400 absolute left-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'fr'
                  ? 'Recherche symbole ou actif (ex: BTC, NVDA, NAS100, US500, EUR/USD, Or, Pétrole, Apple...)'
                  : 'Search symbol or asset (e.g. BTC, NVDA, NAS100, US500, EUR/USD, Gold, Oil, Apple...)'
              }
              className="w-full bg-slate-950 border border-slate-750 focus:border-cyan-500 rounded-xl pl-9 pr-20 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 text-slate-400 hover:text-slate-200 flex items-center gap-1 text-[11px] bg-slate-800 px-2 py-0.5 rounded border border-slate-700"
              >
                <X className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? 'Effacer' : 'Clear'}</span>
              </button>
            )}
          </div>

          {/* Search Dropdown Results for instant filtering or adding to active tickers */}
          {searchQuery.trim() && (
            <div className="p-3 bg-slate-950 border border-cyan-500/40 rounded-xl space-y-2 animate-in fade-in shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-cyan-400">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {language === 'fr'
                      ? `Instruments correspondants (${searchResults.length}) :`
                      : `Matching instruments (${searchResults.length}):`}
                  </span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {language === 'fr'
                    ? 'Cliquez pour filtrer immédiatement le flux'
                    : 'Click to filter feed immediately'}
                </span>
              </div>

              {searchResults.length === 0 ? (
                <div className="text-xs text-slate-400 italic py-1">
                  {language === 'fr'
                    ? `Recherche en texte brut active pour "${searchQuery}". Aucun instrument pré-enregistré ne correspond exactement.`
                    : `Full-text search active for "${searchQuery}". No pre-registered instrument matches exactly.`}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                  {searchResults.map((inst) => {
                    const isSelected = selectedTickers.includes(inst.symbol);
                    const isCurrentSearch = searchQuery.trim().toUpperCase() === inst.symbol.toUpperCase();
                    return (
                      <div
                        key={inst.symbol}
                        className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-all ${
                          isCurrentSearch
                            ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                            : isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <button
                          onClick={() => {
                            setSearchQuery(inst.symbol);
                            setActiveCategoryFilter('TOUT');
                          }}
                          className="text-left truncate flex-1 hover:text-cyan-300"
                          title={
                            language === 'fr'
                              ? `Filtrer les actualités pour ${inst.symbol}`
                              : `Filter news for ${inst.symbol}`
                          }
                        >
                          <div className="font-bold flex items-center gap-1">
                            <span>{inst.symbol}</span>
                            <span className="text-[9px] px-1 py-0.2 rounded bg-slate-800 text-slate-400 font-normal">
                              {inst.category}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">{inst.name}</span>
                        </button>
                        <button
                          onClick={() => toggleTicker(inst.symbol)}
                          className={`px-2 py-1 rounded text-[10px] font-bold shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                              : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                          }`}
                        >
                          {isSelected ? (language === 'fr' ? 'Retirer' : 'Remove') : (language === 'fr' ? '+ Ticker' : '+ Ticker')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active Selected Ticker Chips & Custom Symbol Add */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-400 font-medium">
            <span className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {language === 'fr'
                  ? "Symboles favoris surveillés en priorité :"
                  : "Priority monitored watchlist symbols:"}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedTickers.map((sym) => {
              const isFiltered = searchQuery.toUpperCase() === sym.toUpperCase();
              return (
                <div
                  key={sym}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all border ${
                    isFiltered
                      ? 'bg-cyan-500/30 text-cyan-200 border-cyan-400 ring-1 ring-cyan-400'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:border-emerald-400'
                  }`}
                >
                  <button
                    onClick={() => {
                      if (isFiltered) {
                        setSearchQuery('');
                      } else {
                        setSearchQuery(sym);
                        setActiveCategoryFilter('TOUT');
                      }
                    }}
                    className="flex items-center gap-1 hover:underline"
                    title={
                      language === 'fr'
                        ? `Cliquez pour ${isFiltered ? 'désactiver le filtre' : 'filtrer le flux sur ' + sym}`
                        : `Click to ${isFiltered ? 'clear filter' : 'filter feed for ' + sym}`
                    }
                  >
                    <Tag className="w-3 h-3 text-emerald-400" />
                    <span>{sym}</span>
                  </button>
                  <button
                    onClick={() => removeTicker(sym)}
                    className="hover:text-rose-400 transition-colors p-0.5 ml-0.5"
                    title={language === 'fr' ? "Retirer le symbole" : "Remove symbol"}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category Quick Filter Chips with Live Article Counts */}
        <div className="pt-2.5 border-t border-slate-850 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {['TOUT', 'Indices', 'Actions', 'Crypto', 'Forex & Matières Premières'].map((cat) => {
              const displayCat =
                cat === 'TOUT'
                  ? language === 'fr' ? 'TOUT' : 'ALL'
                  : cat === 'Forex & Matières Premières'
                  ? language === 'fr' ? 'Forex & Matières Premières' : 'Forex & Commodities'
                  : cat === 'Actions'
                  ? language === 'fr' ? 'Actions' : 'Stocks'
                  : cat;
              const count = categoryCounts[cat] || 0;
              const isActive = activeCategoryFilter === cat;

              return (
                <button
                  key={cat}
                  onClick={() => setActiveCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border shadow-sm ${
                    isActive
                      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400 ring-1 ring-cyan-500/40 shadow-cyan-500/10'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span>{displayCat}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                      isActive
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Filter Clear Button */}
          {(activeCategoryFilter !== 'TOUT' || searchQuery.trim() !== '' || maxAgeFilter !== 'all') && (
            <button
              onClick={clearAllFilters}
              className="text-xs font-medium text-rose-400 hover:text-rose-300 flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 px-2.5 py-1 rounded-lg transition-all"
            >
              <X className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? "Réinitialiser les filtres" : "Reset filters"}</span>
            </button>
          )}
        </div>

        {/* Breaking Feed Scope, Freshness Filter & Instant Refresh */}
        <div className="pt-2.5 border-t border-slate-850 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Source / Language Scope */}
            <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
              {([
                { id: 'all', label: language === 'fr' ? 'FR + Monde' : 'FR + Global' },
                { id: 'fr', label: 'FR' },
                { id: 'en', label: language === 'fr' ? 'Monde (EN)' : 'Global (EN)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFeedLangScope(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    feedLangScope === opt.id
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Freshness Window */}
            <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
              <Clock className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5 shrink-0" />
              {([
                { id: '1h', label: '1h' },
                { id: '6h', label: '6h' },
                { id: '24h', label: '24h' },
                { id: 'all', label: language === 'fr' ? 'Tout' : 'All' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMaxAgeFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    maxAgeFilter === opt.id
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* News Cards Grid */}
      {isLoading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center text-slate-400 space-y-3">
          <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin mx-auto" />
          <p className="text-sm font-medium">
            {language === 'fr'
              ? "Chargement et agrégation des actualités en direct..."
              : "Loading and aggregating live news..."}
          </p>
        </div>
      ) : newsList.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 space-y-3">
          <p className="font-semibold text-slate-300">
            {language === 'fr'
              ? 'Les flux RSS financiers en direct sont temporairement inaccessibles.'
              : 'Live financial RSS feeds are temporarily unreachable.'}
          </p>
          <p className="text-xs">
            {language === 'fr'
              ? "Aucune actualité générique n'est affichée. Cliquez ci-dessous pour relancer la synchronisation en direct."
              : 'No generic fallback news is displayed. Click below to retry live synchronization.'}
          </p>
          <button
            onClick={() => loadNews(true)}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{language === 'fr' ? 'Recharger les flux en direct' : 'Reload live feeds'}</span>
          </button>
        </div>
      ) : filteredNewsList.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 space-y-3">
          <p className="font-semibold text-slate-300">
            {language === 'fr'
              ? `Aucune actualité trouvée pour la catégorie "${activeCategoryFilter}" ou la recherche "${searchQuery}".`
              : `No news found for category "${activeCategoryFilter}" or search "${searchQuery}".`}
          </p>
          <p className="text-xs">
            {language === 'fr'
              ? "Essayez de sélectionner une autre catégorie ou de réinitialiser le champ de recherche."
              : "Try selecting another category or resetting the search filter."}
          </p>
          <button
            onClick={clearAllFilters}
            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{language === 'fr' ? "Voir toutes les actualités (TOUT)" : "Show all news (ALL)"}</span>
          </button>
        </div>
      ) : (
        (() => {
          const hasFavorites = selectedTickers.length > 0 && !searchQuery.trim();
          const favoriteItems = hasFavorites
            ? filteredNewsList.filter((item) => itemMatchesFavoriteTickers(item, selectedTickers))
            : [];
          const otherItems = hasFavorites
            ? filteredNewsList.filter((item) => !itemMatchesFavoriteTickers(item, selectedTickers))
            : filteredNewsList;

          const renderCard = (rawItem: NewsItem, isFavoriteCard: boolean) => {
            const item = translateNewsItem(rawItem, language as 'fr' | 'en');
            const isBullish =
              item.overall_sentiment_label.includes('Bullish') ||
              item.overall_sentiment_label.includes('Haussier');
            const isBearish =
              item.overall_sentiment_label.includes('Bearish') ||
              item.overall_sentiment_label.includes('Baissier');
            const { timeDisplay, dateDisplay, relativeDisplay } = formatNewsTimeWithOffset(
              item.time_published,
              utcOffsetHours,
              language === 'en' ? 'en' : 'fr'
            );

            const hasCoverImage =
              typeof item.banner_image === 'string' &&
              /^https?:\/\//i.test(item.banner_image) &&
              !failedImages.has(item.banner_image);

            return (
              <article
                key={item.id}
                className={`rounded-xl transition-colors flex flex-col h-full overflow-hidden group min-w-0 border ${
                  isFavoriteCard
                    ? 'bg-emerald-500/[0.08] border-emerald-500/35 hover:border-emerald-400/60'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="p-4 flex-1 flex flex-col gap-2 min-w-0">
                    {/* Clean Unboxed Metadata Row */}
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        {isFavoriteCard && (
                          <Star className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400/30 shrink-0" />
                        )}
                        <span className="font-semibold text-slate-300 truncate">
                          {item.source || 'News'}
                        </span>
                        {relativeDisplay && (
                          <>
                            <span aria-hidden="true" className="text-slate-600 shrink-0">·</span>
                            <span className="tabular-nums shrink-0">{relativeDisplay}</span>
                          </>
                        )}
                        {timeDisplay && (
                          <>
                            <span aria-hidden="true" className="text-slate-600 hidden sm:inline shrink-0">·</span>
                            <span className="hidden sm:inline tabular-nums text-slate-500 shrink-0">
                              {dateDisplay} {language === 'fr' ? 'à' : 'at'} {timeDisplay}
                            </span>
                          </>
                        )}
                      </div>

                      <span
                        className={`text-[11px] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap ${
                          isBullish
                            ? 'text-emerald-400'
                            : isBearish
                            ? 'text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {isBullish ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : isBearish ? (
                          <TrendingDown className="w-3.5 h-3.5" />
                        ) : null}
                        <span>{translateSentimentLabel(item.overall_sentiment_label, language as 'fr' | 'en')}</span>
                      </span>
                    </div>

                    {/* Title + Summary alongside optional compact cover thumbnail */}
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <h3 className="font-semibold text-slate-100 group-hover:text-cyan-400 transition-colors leading-snug break-words text-[14px] sm:text-[15px]">
                            {item.title}
                          </h3>
                        </a>

                        {item.summary && (
                          <p className="text-[13px] text-slate-400 line-clamp-2 leading-relaxed break-words">
                            {item.summary}
                          </p>
                        )}
                      </div>

                      {hasCoverImage && item.banner_image && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block w-24 h-[72px] sm:w-32 sm:h-[84px] rounded-lg overflow-hidden bg-slate-950 border border-slate-800/80 shrink-0 mt-0.5"
                        >
                          <img
                            src={item.banner_image}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => {
                              const badUrl = item.banner_image!;
                              setFailedImages((prev) => {
                                if (prev.has(badUrl)) return prev;
                                const next = new Set(prev);
                                next.add(badUrl);
                                return next;
                              });
                            }}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Aligned Footer Row */}
                <div
                  className={`px-4 py-2.5 mt-auto border-t flex items-center justify-between text-[11px] gap-2 ${
                    isFavoriteCard ? 'border-emerald-500/20' : 'border-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
                    {item.ticker_sentiment &&
                      item.ticker_sentiment.slice(0, 4).map((ts) => {
                        const isFiltered = searchQuery.toUpperCase() === ts.ticker.toUpperCase();
                        const isWatched = isTickerWatched(ts.ticker, selectedTickers);
                        return (
                          <button
                            key={ts.ticker}
                            onClick={() => {
                              setSearchQuery(ts.ticker);
                              setActiveCategoryFilter('TOUT');
                            }}
                            className={`font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isFiltered
                                ? 'text-cyan-300 font-bold underline underline-offset-2'
                                : isWatched
                                ? 'text-emerald-400 font-semibold hover:text-emerald-300'
                                : 'text-slate-400 hover:text-cyan-300'
                            }`}
                            title={
                              language === 'fr'
                                ? `Filtrer uniquement pour $${ts.ticker}`
                                : `Filter only for $${ts.ticker}`
                            }
                          >
                            ${ts.ticker}
                          </button>
                        );
                      })}
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-medium text-xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    <span>{language === 'fr' ? 'Lire' : 'Read'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            );
          };

          return (
            <div className="space-y-6">
              {favoriteItems.length > 0 && (
                <section>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                    {favoriteItems.map((item) => renderCard(item, true))}
                  </div>
                </section>
              )}

              {otherItems.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <h3 className="font-semibold text-slate-200 text-sm">
                      {favoriteItems.length > 0
                        ? language === 'fr'
                          ? 'Autres actualités'
                          : 'Other News'
                        : language === 'fr'
                        ? 'Fil d’actualités'
                        : 'Live Wire'}
                    </h3>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{otherItems.length}</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                    {otherItems.map((item) => renderCard(item, false))}
                  </div>
                </section>
              )}
            </div>
          );
        })()
      )}
    </div>
  );
};


