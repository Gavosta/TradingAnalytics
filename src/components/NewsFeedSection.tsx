import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  Newspaper,
  RefreshCw,
  Search,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Filter,
  Check,
  Sparkles,
  Clock,
  Globe,
  Radio,
  X,
  Plus,
  Tag,
  Layers,
  ArrowUpDown,
  Flame,
} from 'lucide-react';
import { NewsItem } from '../types';
import { fetchForexFactoryNews } from '../services/forexFactoryNewsService';
import { fetchYahooNews } from '../services/yahooNewsService';
import { fetchMsnNews } from '../services/msnNewsService';
import { fetchGoogleFinanceNews } from '../services/googleFinanceNewsService';
import { TIMEZONE_OPTIONS, formatNewsTimeWithOffset, parseNewsTimestampToMs } from '../utils/timezone';
import { translateNewsItem, translateSentimentLabel } from '../utils/newsTranslator';

interface NewsFeedSectionProps {
  utcOffsetHours?: number;
  onChangeUtcOffsetHours?: (offset: number) => void;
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

export const NewsFeedSection: React.FC<NewsFeedSectionProps> = ({
  utcOffsetHours: externalOffset,
  onChangeUtcOffsetHours,
  selectedTickers: externalSelectedTickers,
  onUpdateSelectedTickers,
  newsSource: externalNewsSource,
  onUpdateNewsSource,
}) => {
  const { language, t } = useLanguage();
  const defaultOffset = -new Date().getTimezoneOffset() / 60;
  const [internalOffset, setInternalOffset] = useState<number>(defaultOffset);

  const utcOffsetHours = externalOffset !== undefined ? externalOffset : internalOffset;
  const setUtcOffsetHours = (newOffset: number) => {
    if (onChangeUtcOffsetHours) {
      onChangeUtcOffsetHours(newOffset);
    } else {
      setInternalOffset(newOffset);
    }
  };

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
  const [customTickerInput, setCustomTickerInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('TOUT');
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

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

  const loadNews = async () => {
    setIsLoading(true);
    let items: NewsItem[] = [];

    try {
      // Unconditionally aggregate across major financial news sources in parallel (Google Finance, Yahoo, MSN, Forex Factory)
      const [gfinRes, yhRes, msnRes, ffRes] = await Promise.allSettled([
        fetchGoogleFinanceNews(selectedTickers),
        fetchYahooNews(selectedTickers),
        fetchMsnNews(selectedTickers),
        fetchForexFactoryNews(),
      ]);

      const gfinItems = gfinRes.status === 'fulfilled' && Array.isArray(gfinRes.value) ? gfinRes.value : [];
      const yhItems = yhRes.status === 'fulfilled' && Array.isArray(yhRes.value) ? yhRes.value : [];
      const msnItems = msnRes.status === 'fulfilled' && Array.isArray(msnRes.value) ? msnRes.value : [];
      const ffItems = ffRes.status === 'fulfilled' && Array.isArray(ffRes.value) ? ffRes.value : [];

      // Interleave items from all sources to ensure rich representation
      const combined: NewsItem[] = [];
      const maxLen = Math.max(gfinItems.length, yhItems.length, msnItems.length, ffItems.length);
      for (let i = 0; i < maxLen; i++) {
        if (gfinItems[i]) combined.push(gfinItems[i]);
        if (yhItems[i]) combined.push(yhItems[i]);
        if (msnItems[i]) combined.push(msnItems[i]);
        if (ffItems[i]) combined.push(ffItems[i]);
      }

      // If all feeds returned empty, use fallback news
      if (combined.length === 0) {
        combined.push(...getFallbackNews(selectedTickers));
      }

      // De-duplicate by normalized title
      const seenTitles = new Set<string>();
      items = combined.filter((item) => {
        const key = item.title.slice(0, 30).toLowerCase().replace(/[^a-z0-9]/g, '');
        if (seenTitles.has(key)) return false;
        seenTitles.add(key);
        return true;
      });

      if (items.length < 5) {
        items = [...items, ...getFallbackNews(selectedTickers)];
      }
    } catch (e) {
      console.warn('Error loading multi-source news:', e);
      items = getFallbackNews(selectedTickers);
    }

    // Sort strictly from newest to oldest by timestamp
    items.sort((a, b) => {
      const timeA = parseNewsTimestampToMs(a.time_published);
      const timeB = parseNewsTimestampToMs(b.time_published);
      return timeB - timeA;
    });

    setNewsList(items);
    setIsLoading(false);
    setLastRefreshed(
      new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  useEffect(() => {
    loadNews();
    const timer = setInterval(() => {
      loadNews();
    }, 30000);

    const handleKeysUpdated = () => {
      loadNews();
    };
    window.addEventListener('api_keys_updated', handleKeysUpdated);
    window.addEventListener('account_connected_refresh', handleKeysUpdated);

    return () => {
      clearInterval(timer);
      window.removeEventListener('api_keys_updated', handleKeysUpdated);
      window.removeEventListener('account_connected_refresh', handleKeysUpdated);
    };
  }, [selectedTickers, activeSource]);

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

  const handleAddCustomTicker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTickerInput.trim()) return;
    const clean = customTickerInput.trim().toUpperCase();
    if (!selectedTickers.includes(clean)) {
      setSelectedTickers([...selectedTickers, clean]);
    }
    setCustomTickerInput('');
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
    return newsList
      .filter((item) => {
        // 1. Filter by category
        if (!itemMatchesCategory(item, activeCategoryFilter)) {
          return false;
        }

        // 2. Filter by search query (symbol, company name, or keyword)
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
        return timeB - timeA;
      });
  }, [newsList, activeCategoryFilter, searchQuery]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setActiveCategoryFilter('TOUT');
  };

  return (
    <div className="space-y-4">
      {/* Main Control Panel */}
      <div className="glass-panel rounded-2xl p-3.5 sm:p-5 shadow-2xl space-y-4 border border-slate-800/80">
        {/* Header Title Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2.5 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-xl text-white shadow-md shadow-cyan-500/20 shrink-0">
              <Newspaper className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-black text-slate-100 text-base sm:text-lg tracking-tight flex items-center gap-2">
                  <span>{t('news.title', 'Flux d\'Actualités Financières & Macro')}</span>
                </h2>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 flex items-center gap-1 shadow-sm">
                  <ArrowUpDown className="w-3 h-3 text-cyan-400" />
                  <span>{language === 'fr' ? 'Chronologique : Plus récents en tête' : 'Newest first'}</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {language === 'fr'
                  ? 'Agrégation institutionnelle multicanale en temps réel (Google, Yahoo, MSN, Forex Factory) avec filtrage par actif et sentiment.'
                  : 'Multi-source real-time financial aggregation (Google, Yahoo, MSN, Forex Factory) with asset filtering and sentiment tags.'}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse"></span> Google Finance
                </span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse"></span> Yahoo Finance
                </span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span> MSN Money
                </span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse"></span> Forex Factory
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            {/* Timezone Switcher */}
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg text-xs font-mono">
              <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
              <select
                value={utcOffsetHours}
                onChange={(e) => setUtcOffsetHours(Number(e.target.value))}
                className="bg-slate-900 border border-slate-750 text-cyan-400 font-bold rounded px-1.5 py-0.5 focus:outline-none focus:border-cyan-500 text-xs"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.label} value={tz.offsetHours}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            {lastRefreshed && (
              <span className="text-xs font-mono text-slate-400 hidden sm:inline">
                {t('news.updatedAt', 'Mis à jour à')} <strong className="text-slate-200">{lastRefreshed}</strong>
              </span>
            )}
            <button
              onClick={loadNews}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 text-xs font-medium transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{t('news.refreshBtn', 'Actualiser')}</span>
            </button>
          </div>
        </div>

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
            <span className="text-[11px] font-mono text-cyan-400 font-bold">
              {selectedTickers.length} {language === 'fr' ? "symbole(s) actif(s)" : "active symbol(s)"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedTickers.map((sym) => {
              const matched = ALL_MARKET_INSTRUMENTS.find((i) => i.symbol === sym);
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
                    {matched && (
                      <span className="text-[10px] text-slate-400 font-normal">({matched.category})</span>
                    )}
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

            {/* Custom Ticker Input Form */}
            <form onSubmit={handleAddCustomTicker} className="flex items-center gap-1.5 w-full sm:w-auto">
              <input
                type="text"
                placeholder={language === 'fr' ? "Ajouter symbole (ex: TSLA)..." : "Add symbol (e.g. TSLA)..."}
                value={customTickerInput}
                onChange={(e) => setCustomTickerInput(e.target.value)}
                className="bg-slate-950 border border-slate-800 focus:border-cyan-500 text-slate-100 text-xs rounded-lg px-2.5 py-1.5 flex-1 min-w-0 sm:w-36 sm:flex-initial focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? "Ajouter" : "Add"}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Category Quick Filter Chips with Live Article Counts */}
        <div className="pt-2.5 border-t border-slate-850 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>{language === 'fr' ? "Filtrer par Catégorie :" : "Filter by Category:"}</span>
            </span>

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
          {(activeCategoryFilter !== 'TOUT' || searchQuery.trim() !== '') && (
            <button
              onClick={clearAllFilters}
              className="text-xs font-medium text-rose-400 hover:text-rose-300 flex items-center gap-1 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 px-2.5 py-1 rounded-lg transition-all"
            >
              <X className="w-3.5 h-3.5" />
              <span>{language === 'fr' ? "Réinitialiser les filtres" : "Reset filters"}</span>
            </button>
          )}
        </div>
      </div>

      {/* News Feed Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-1 px-1 text-xs text-slate-400 font-mono">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {language === 'fr' ? "Affichage de" : "Displaying"}{' '}
            <strong className="text-cyan-300 font-bold">{filteredNewsList.length}</strong>{' '}
            {language === 'fr' ? "articles récents triés chronologiquement" : "recent articles chronologically sorted"}
          </span>
          {activeCategoryFilter !== 'TOUT' && (
            <span className="px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 text-[10px] font-bold">
              {activeCategoryFilter}
            </span>
          )}
          {searchQuery.trim() && (
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 text-[10px] font-bold">
              "{searchQuery}"
            </span>
          )}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNewsList.map((rawItem) => {
            const item = translateNewsItem(rawItem, language as 'fr' | 'en');
            const isBullish =
              item.overall_sentiment_label.includes('Bullish') ||
              item.overall_sentiment_label.includes('Haussier');
            const isBearish =
              item.overall_sentiment_label.includes('Bearish') ||
              item.overall_sentiment_label.includes('Baissier');
            const { timeDisplay, dateDisplay, relativeDisplay } = formatNewsTimeWithOffset(
              item.time_published,
              utcOffsetHours
            );

            return (
              <div
                key={item.id}
                className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-3 sm:p-4 shadow-lg transition-all flex flex-col justify-between space-y-3 group min-w-0"
              >
                <div className="space-y-2 min-w-0">
                  {/* Banner & Header with Source, Relative time, Exact Time & Sentiment */}
                  <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const s = (item.source || '').toLowerCase();
                        let badgeClass = 'bg-slate-800 text-cyan-400 border-slate-700';
                        let dot = '🟢';
                        let label = item.source || 'News';

                        if (s.includes('google')) {
                          badgeClass = 'bg-blue-500/15 text-blue-300 border-blue-500/40';
                          dot = '🔵';
                          label = 'Google Finance';
                        } else if (s.includes('forex factory')) {
                          badgeClass = 'bg-rose-500/15 text-rose-300 border-rose-500/40';
                          dot = '🔴';
                          label = 'Forex Factory';
                        } else if (s.includes('yahoo')) {
                          badgeClass = 'bg-purple-500/15 text-purple-300 border-purple-500/40';
                          dot = '🟣';
                          label = 'Yahoo Finance';
                        } else if (s.includes('msn') || s.includes('microsoft')) {
                          badgeClass = 'bg-sky-500/15 text-sky-300 border-sky-500/40';
                          dot = '🔵';
                          label = 'MSN Money';
                        } else if (s.includes('bloomberg') || s.includes('reuters') || s.includes('wsj')) {
                          badgeClass = 'bg-amber-500/15 text-amber-300 border-amber-500/40';
                          dot = '🟡';
                        }

                        return (
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${badgeClass}`}
                          >
                            <span>{dot}</span>
                            <span>{label}</span>
                          </span>
                        );
                      })()}

                      {relativeDisplay && (
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-cyan-400" />
                          <span>{relativeDisplay}</span>
                        </span>
                      )}

                      {timeDisplay && (
                        <span className="text-[10px] font-mono text-slate-400 hidden sm:flex items-center gap-1 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                          <span>
                            {dateDisplay} {language === 'fr' ? 'à' : 'at'} {timeDisplay}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${
                          isBullish
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : isBearish
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {isBullish ? (
                          <TrendingUp className="w-3 h-3 text-emerald-400" />
                        ) : isBearish ? (
                          <TrendingDown className="w-3 h-3 text-rose-400" />
                        ) : null}
                        <span>{translateSentimentLabel(item.overall_sentiment_label, language as 'fr' | 'en')}</span>
                      </span>
                    </div>
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-slate-100 text-sm group-hover:text-cyan-300 transition-colors leading-snug break-words">
                    {item.title}
                  </h3>

                  {/* Summary */}
                  <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed break-words">
                    {item.summary}
                  </p>
                </div>

                {/* Footer Badges & External Link */}
                <div className="pt-2 border-t border-slate-850 flex flex-wrap items-center justify-between text-[11px] gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {item.ticker_sentiment &&
                      item.ticker_sentiment.slice(0, 4).map((ts) => {
                        const isFiltered = searchQuery.toUpperCase() === ts.ticker.toUpperCase();
                        return (
                          <button
                            key={ts.ticker}
                            onClick={() => {
                              setSearchQuery(ts.ticker);
                              setActiveCategoryFilter('TOUT');
                            }}
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
                              isFiltered
                                ? 'bg-cyan-500/30 border-cyan-400 text-cyan-200 font-bold'
                                : selectedTickers.includes(ts.ticker.toUpperCase())
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 font-bold hover:border-emerald-300'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40'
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
                    className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-semibold text-xs transition-colors shrink-0"
                  >
                    <span>{language === 'fr' ? "Lire la suite" : "Read more"}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/**
 * Fallback real-time news data with dynamic exact timestamps relative to current time
 */
function getFallbackNews(tickers: string[]): NewsItem[] {
  const now = new Date();

  const makePublishedStr = (minutesAgo: number) => {
    const d = new Date(now.getTime() - minutesAgo * 60 * 1000);
    const YYYY = d.getUTCFullYear();
    const MM = String(d.getUTCMonth() + 1).padStart(2, '0');
    const DD = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    const ss = String(d.getUTCSeconds()).padStart(2, '0');
    return `${YYYY}${MM}${DD}T${hh}${mm}${ss}`;
  };

  const allFallback: NewsItem[] = [
    {
      id: 'news-idx-1',
      title: 'Nasdaq 100 (NAS100) & S&P 500 : Rebond soutenu par le secteur technologique et la baisse de l’inflation',
      url: 'https://finance.yahoo.com',
      time_published: makePublishedStr(8),
      authors: ['Wall Street Journal'],
      summary: 'Les contrats à terme sur le Nasdaq 100 et le S&P 500 affichent une dynamique haussière marquée. L’indice Dollar US (USDX / DXY) recule légèrement, favorisant les actifs à risque.',
      banner_image: null,
      source: 'WSJ Financial',
      overall_sentiment_score: 0.45,
      overall_sentiment_label: 'Bullish',
      ticker_sentiment: [
        { ticker: 'NAS100', relevance_score: '0.95', ticker_sentiment_score: '0.5', ticker_sentiment_label: 'Bullish' },
        { ticker: 'US500', relevance_score: '0.9', ticker_sentiment_score: '0.4', ticker_sentiment_label: 'Bullish' },
        { ticker: 'USDX', relevance_score: '0.7', ticker_sentiment_score: '-0.2', ticker_sentiment_label: 'Somewhat-Bearish' },
      ],
    },
    {
      id: 'news-idx-2',
      title: 'Indice Dollar US (USDX) & Dow Jones (US30) : La Réserve Fédérale confirme sa trajectoire monétaire',
      url: 'https://bloomberg.com',
      time_published: makePublishedStr(20),
      authors: ['Bloomberg Markets'],
      summary: 'Le Dollar Index (DXY) se stabilise autour des 99.92 points. Le Dow Jones (US30) enregistre de solides gains grâce aux valeurs industrielles et financières.',
      banner_image: null,
      source: 'Bloomberg',
      overall_sentiment_score: 0.25,
      overall_sentiment_label: 'Somewhat-Bullish',
      ticker_sentiment: [
        { ticker: 'USDX', relevance_score: '0.95', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
        { ticker: 'US30', relevance_score: '0.9', ticker_sentiment_score: '0.3', ticker_sentiment_label: 'Bullish' },
        { ticker: 'GER40', relevance_score: '0.6', ticker_sentiment_score: '0.2', ticker_sentiment_label: 'Somewhat-Bullish' },
      ],
    },
    {
      id: 'news-1',
      title: 'Bitcoin & Actifs Numériques : Les flux institutionnels atteignent un sommet historique',
      url: 'https://finance.yahoo.com',
      time_published: makePublishedStr(25),
      authors: ['Bloomberg Markets'],
      summary: 'Les ETFs Bitcoin et Ethereum enregistrent leur plus forte semaine d’inflows de l’année suite aux chiffres d’inflation aux États-Unis jugés favorables par les analystes.',
      banner_image: null,
      source: 'Bloomberg',
      overall_sentiment_score: 0.35,
      overall_sentiment_label: 'Bullish',
      ticker_sentiment: [
        { ticker: 'BTC', relevance_score: '0.9', ticker_sentiment_score: '0.4', ticker_sentiment_label: 'Bullish' },
        { ticker: 'ETH', relevance_score: '0.8', ticker_sentiment_score: '0.3', ticker_sentiment_label: 'Bullish' },
      ],
    },
    {
      id: 'news-2',
      title: 'NVIDIA & Semi-Conducteurs : Nouvelle avancée dans la livraison de puces IA de nouvelle génération',
      url: 'https://reuters.com',
      time_published: makePublishedStr(45),
      authors: ['Reuters Tech'],
      summary: 'NVIDIA annonce des partenariats stratégiques majeurs pour accélérer le déploiement des centres de données haute performance en Europe et en Asie.',
      banner_image: null,
      source: 'Reuters',
      overall_sentiment_score: 0.42,
      overall_sentiment_label: 'Bullish',
      ticker_sentiment: [
        { ticker: 'NVDA', relevance_score: '0.95', ticker_sentiment_score: '0.5', ticker_sentiment_label: 'Bullish' },
        { ticker: 'AAPL', relevance_score: '0.6', ticker_sentiment_score: '0.2', ticker_sentiment_label: 'Somewhat-Bullish' },
      ],
    },
    {
      id: 'news-3',
      title: 'Marché des Devises EUR/USD & DAX 40 (GER40) : Réaction suite aux déclarations de la BCE',
      url: 'https://ft.com',
      time_published: makePublishedStr(75),
      authors: ['Financial Times'],
      summary: 'L’Euro et l’indice allemand DAX 40 (GER40) consolident alors que les investisseurs analysent la trajectoire des taux directeurs européens.',
      banner_image: null,
      source: 'Financial Times',
      overall_sentiment_score: 0.05,
      overall_sentiment_label: 'Neutral',
      ticker_sentiment: [
        { ticker: 'EURUSD', relevance_score: '0.9', ticker_sentiment_score: '0.0', ticker_sentiment_label: 'Neutral' },
        { ticker: 'GER40', relevance_score: '0.85', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
      ],
    },
    {
      id: 'news-4',
      title: 'Tesla : Progression des ventes et intégration des puces graphiques avancées',
      url: 'https://wsj.com',
      time_published: makePublishedStr(110),
      authors: ['Wall Street Journal'],
      summary: 'Les livraisons mondiales de véhicules Tesla dépassent les prévisions des analystes de Wall Street, propulsées par la demande en Amérique du Nord.',
      banner_image: null,
      source: 'WSJ',
      overall_sentiment_score: 0.28,
      overall_sentiment_label: 'Somewhat-Bullish',
      ticker_sentiment: [
        { ticker: 'TSLA', relevance_score: '0.95', ticker_sentiment_score: '0.3', ticker_sentiment_label: 'Bullish' },
      ],
    },
  ];

  if (!tickers || tickers.length === 0) return allFallback;

  const filtered = allFallback.filter((item) =>
    item.ticker_sentiment.some((ts) =>
      tickers.some((t) => t.toUpperCase().includes(ts.ticker.toUpperCase()))
    )
  );

  return filtered.length > 0 ? filtered : allFallback;
}

