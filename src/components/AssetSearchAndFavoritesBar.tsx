import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  Star,
  Activity,
  Plus,
  X,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Zap,
  Check,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  SlidersHorizontal,
  Flame,
  Globe,
} from 'lucide-react';
import { Asset, AssetCategory } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { FeedSourceType, fetchPublicQuotes } from '../services/unifiedMarketData';
import { fetchBinanceCandles, toBinancePair } from '../services/realtimeMarket';

interface AssetSearchAndFavoritesBarProps {
  assets: Asset[];
  activeAsset: Asset;
  onSelectAsset: (asset: Asset) => void;
  onAddCustomAsset?: (newAsset: Asset) => void;
  favoriteSymbols: string[];
  onAddFavorite: (symbol: string) => void;
  onRemoveFavorite: (symbol: string) => void;
  activeProvider: string;
  feedSource?: FeedSourceType;
}

export const AssetSearchAndFavoritesBar: React.FC<AssetSearchAndFavoritesBarProps> = ({
  assets,
  activeAsset,
  onSelectAsset,
  onAddCustomAsset,
  favoriteSymbols,
  onAddFavorite,
  onRemoveFavorite,
  activeProvider,
  feedSource,
}) => {
  const { language, t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [filterMode, setFilterMode] = useState<'all' | 'gainers' | 'losers'>('all');
  const [notification, setNotification] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const categories: { key: string; labelFr: string; labelEn: string }[] = [
    { key: 'all', labelFr: 'Tous', labelEn: 'All' },
    { key: 'indices', labelFr: 'Indices', labelEn: 'Indices' },
    { key: 'crypto', labelFr: 'Crypto', labelEn: 'Crypto' },
    { key: 'forex', labelFr: 'Forex', labelEn: 'Forex' },
    { key: 'commodities', labelFr: 'Matières 1ères', labelEn: 'Commodities' },
    { key: 'stocks', labelFr: 'Actions', labelEn: 'Stocks' },
  ];

  // Map of assets by symbol for quick lookups
  const assetMap = useMemo(() => {
    const map = new Map<string, Asset>();
    assets.forEach((a) => map.set(a.symbol, a));
    return map;
  }, [assets]);

  // Favorite assets list
  const favoriteAssets = useMemo(() => {
    const list: Asset[] = [];
    favoriteSymbols.forEach((sym) => {
      const found = assetMap.get(sym);
      if (found) {
        list.push(found);
      } else {
        list.push({
          symbol: sym,
          name: sym,
          category: 'crypto',
          price: 0,
          change24h: 0,
          change24hAmount: 0,
          high24h: 0,
          low24h: 0,
          volume24h: 'Sync...',
          decimals: 2,
        });
      }
    });

    if (filterMode === 'gainers') {
      return list.filter((a) => a.change24h > 0);
    }
    if (filterMode === 'losers') {
      return list.filter((a) => a.change24h < 0);
    }
    return list;
  }, [favoriteSymbols, assetMap, filterMode]);

  // Filtered search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchCategory = selectedCategory === 'all' || asset.category === selectedCategory;
      if (!matchCategory) return false;
      if (!q) return true;
      return (
        asset.symbol.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        asset.category.toLowerCase().includes(q)
      );
    });
  }, [assets, searchQuery, selectedCategory]);

  const isExactMatch = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    return assets.some((a) => a.symbol.toUpperCase() === q);
  }, [assets, searchQuery]);

  const handleToggleFavorite = (e: React.MouseEvent, symbol: string) => {
    e.stopPropagation();
    if (favoriteSymbols.includes(symbol)) {
      onRemoveFavorite(symbol);
      showNotification(
        language === 'fr'
          ? `${symbol} retiré des favoris`
          : `${symbol} removed from favorites`
      );
    } else {
      onAddFavorite(symbol);
      showNotification(
        language === 'fr'
          ? `${symbol} ajouté aux favoris avec succès !`
          : `${symbol} added to favorites successfully!`
      );
    }
  };

  const handleAddCustomSymbol = async () => {
    const cleanSym = searchQuery.trim().toUpperCase();
    if (!cleanSym) return;

    let cat: AssetCategory = 'stocks';
    let decimals = 2;

    if (cleanSym.includes('USD') || cleanSym.includes('/') || cleanSym.length === 6) {
      if (cleanSym.includes('BTC') || cleanSym.includes('ETH') || cleanSym.includes('SOL') || cleanSym.includes('XRP')) {
        cat = 'crypto';
      } else if (cleanSym.includes('EUR') || cleanSym.includes('GBP') || cleanSym.includes('JPY') || cleanSym.includes('CHF')) {
        cat = 'forex';
        decimals = cleanSym.includes('JPY') ? 3 : 5;
      } else if (cleanSym.includes('XAU') || cleanSym.includes('XAG') || cleanSym.includes('OIL') || cleanSym.includes('WTI')) {
        cat = 'commodities';
      } else if (cleanSym.includes('/USD')) {
        cat = 'crypto';
        decimals = 4;
      }
    }

    let price = 0;
    let change24h = 0;
    let change24hAmount = 0;
    let high24h = 0;
    let low24h = 0;
    let volume24h = 'Live';

    try {
      if (toBinancePair(cleanSym, cat)) {
        const bCandles = await fetchBinanceCandles(cleanSym, '1D', 2);
        if (bCandles && bCandles.length > 0) {
          const last = bCandles[bCandles.length - 1];
          const prev = bCandles.length > 1 ? bCandles[bCandles.length - 2] : last;
          price = last.close;
          high24h = last.high;
          low24h = last.low;
          change24hAmount = Number((last.close - prev.close).toFixed(decimals));
          change24h = prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;
        }
      }
      if (price === 0) {
        const quotes = await fetchPublicQuotes([cleanSym], true);
        const q = quotes[cleanSym];
        if (q && q.price > 0) {
          price = q.price;
          change24h = q.change24h;
          change24hAmount = q.change24hAmount;
          high24h = q.high24h;
          low24h = q.low24h;
          volume24h = q.volume24h;
        }
      }
    } catch {
      // keep 0 while waiting for stream
    }

    const newAsset: Asset = {
      symbol: cleanSym,
      name: cleanSym,
      category: cat,
      price,
      change24h,
      change24hAmount,
      high24h,
      low24h,
      volume24h,
      decimals,
    };

    if (onAddCustomAsset) {
      onAddCustomAsset(newAsset);
    }
    onAddFavorite(cleanSym);
    onSelectAsset(newAsset);
    setSearchQuery('');
    setIsSearchFocused(false);
    showNotification(
      language === 'fr'
        ? `Actif ${cleanSym} connecté au flux temps réel et ajouté en favori !`
        : `Asset ${cleanSym} connected to live feed & synced to favorites!`
    );
  };

  const handleQuickAddMajorFavorites = () => {
    const majors = ['NAS100', 'US500', 'XAU/USD', 'BTC/USD', 'EUR/USD', 'NVDA', 'AAPL', 'ETH/USD'];
    majors.forEach((sym) => {
      if (!favoriteSymbols.includes(sym)) {
        onAddFavorite(sym);
      }
    });
    showNotification(
      language === 'fr'
        ? 'Actifs majeurs ajoutés à vos favoris !'
        : 'Major assets added to your favorites!'
    );
  };

  return (
    <div className={`w-full space-y-3 sm:space-y-4 relative ${isSearchFocused ? 'z-50' : 'z-20'}`}>
      {/* Toast Notification */}
      {notification && (
        <div className="flex items-center justify-between gap-3 bg-cyan-950/90 border border-cyan-500/50 text-cyan-200 px-4 py-2.5 rounded-xl shadow-xl backdrop-blur animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold">{notification}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-cyan-400 hover:text-cyan-100 text-xs font-bold px-2 py-0.5 rounded hover:bg-cyan-900/50"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Search & Control Bar */}
      <div className={`bg-slate-900/95 backdrop-blur-md border border-slate-800/90 rounded-2xl p-3.5 sm:p-4 shadow-xl relative ${isSearchFocused ? 'z-50' : 'z-20'}`}>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Input Box */}
          <div ref={searchContainerRef} className="relative flex-1 z-50">
            <div className="relative flex items-center">
              <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                <Search className="w-4 h-4 text-cyan-400" />
              </div>
              <input
                id="asset-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchFocused(true);
                }}
                onFocus={() => setIsSearchFocused(true)}
                placeholder={
                  language === 'fr'
                    ? 'Rechercher un actif, crypto, action, forex, indice (ex: NAS100, BTC, XAU/USD, NVDA, EUR/USD)...'
                    : 'Search asset, crypto, stock, forex, index (e.g. NAS100, BTC, XAU/USD, NVDA, EUR/USD)...'
                }
                className="w-full pl-10 pr-10 sm:pr-24 py-2.5 bg-slate-950/80 border border-slate-700/80 focus:border-cyan-500/80 focus:ring-2 focus:ring-cyan-500/20 rounded-xl text-sm text-slate-100 placeholder-slate-400 focus:outline-none transition-all"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="p-1 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <span className="hidden sm:inline-block text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  {searchResults.length} {language === 'fr' ? 'actifs' : 'assets'}
                </span>
              </div>
            </div>

            {/* Live Autocomplete Dropdown */}
            {isSearchFocused && (
              <div className="absolute top-full left-0 right-0 mt-2 z-[100] bg-slate-950/98 border border-slate-700/90 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[65dvh] sm:max-h-[380px] flex flex-col ring-1 ring-cyan-500/30">
                {/* Category Pills inside Dropdown */}
                <div className="p-2 border-b border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-900/60">
                  {categories.map((c) => (
                    <button
                      key={c.key}
                      onClick={() => setSelectedCategory(c.key)}
                      className={`text-xs px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-all ${
                        selectedCategory === c.key
                          ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
                      }`}
                    >
                      {language === 'fr' ? c.labelFr : c.labelEn}
                    </button>
                  ))}
                </div>

                {/* Results List */}
                <div className="overflow-y-auto flex-1 divide-y divide-slate-800/60">
                  {searchResults.length > 0 ? (
                    searchResults.map((asset) => {
                      const isFav = favoriteSymbols.includes(asset.symbol);
                      const isSelected = activeAsset.symbol === asset.symbol;
                      const isPos = asset.change24h >= 0;

                      return (
                        <div
                          key={asset.symbol}
                          onClick={() => {
                            onSelectAsset(asset);
                            setIsSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className={`flex items-center justify-between gap-2 p-2.5 sm:p-3 hover:bg-slate-800/60 cursor-pointer transition-colors ${
                            isSelected ? 'bg-cyan-500/10 border-l-4 border-cyan-400' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <button
                              title={isFav ? (language === 'fr' ? 'Retirer des favoris' : 'Remove from favorites') : (language === 'fr' ? 'Ajouter aux favoris' : 'Add to favorites')}
                              onClick={(e) => handleToggleFavorite(e, asset.symbol)}
                              className="p-1.5 rounded-lg hover:bg-slate-800 transition-transform active:scale-90 shrink-0"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  isFav
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-400 hover:text-amber-400'
                                }`}
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                <span className="font-mono text-xs sm:text-sm font-bold text-slate-100">
                                  {asset.symbol}
                                </span>
                                <span className="text-[9px] sm:text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                  {asset.category}
                                </span>
                                {isSelected && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                    {language === 'fr' ? 'ACTIF' : 'ACTIVE'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] sm:text-xs text-slate-400 truncate max-w-[145px] sm:max-w-xs">
                                {asset.name}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 sm:gap-4 text-right shrink-0">
                            <div>
                              <div className="font-mono text-xs sm:text-sm font-bold text-slate-100 tabular-nums">
                                ${asset.price.toLocaleString('en-US', {
                                  minimumFractionDigits: asset.decimals,
                                  maximumFractionDigits: asset.decimals,
                                })}
                              </div>
                              <div
                                className={`font-mono text-[11px] sm:text-xs font-semibold flex items-center justify-end gap-0.5 tabular-nums ${
                                  isPos ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {isPos ? (
                                  <ArrowUpRight className="w-3 h-3 inline" />
                                ) : (
                                  <ArrowDownRight className="w-3 h-3 inline" />
                                )}
                                {isPos ? '+' : ''}
                                {asset.change24h}%
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 hidden xs:block" />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-6 text-center">
                      <p className="text-sm text-slate-400 mb-3">
                        {language === 'fr'
                          ? `Aucun instrument trouvé pour "${searchQuery}".`
                          : `No instrument found for "${searchQuery}".`}
                      </p>
                      {searchQuery && !isExactMatch && (
                        <button
                          onClick={handleAddCustomSymbol}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/25 transition-all"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {language === 'fr'
                            ? `Ajouter "${searchQuery.toUpperCase()}" comme nouvel actif en direct`
                            : `Add "${searchQuery.toUpperCase()}" as new live asset`}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Custom Asset Direct Add Footer if query doesn't match */}
                {searchQuery && !isExactMatch && searchResults.length > 0 && (
                  <div className="p-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">
                      {language === 'fr'
                        ? `Symbole personnalisé "${searchQuery.toUpperCase()}" ?`
                        : `Custom symbol "${searchQuery.toUpperCase()}"?`}
                    </span>
                    <button
                      onClick={handleAddCustomSymbol}
                      className="flex items-center gap-1.5 px-3 py-1 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 rounded-lg text-cyan-300 text-xs font-bold transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {language === 'fr' ? 'Ajouter en direct' : 'Add live'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Category Tabs for rapid switching */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {categories.map((cat) => (
              <button
                key={cat.key}
                onClick={() => setSelectedCategory(cat.key)}
                className={`text-xs px-3 py-1.5 rounded-xl font-semibold whitespace-nowrap border transition-all ${
                  selectedCategory === cat.key
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 border-cyan-400 text-slate-950 font-extrabold shadow-md shadow-cyan-500/20'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {language === 'fr' ? cat.labelFr : cat.labelEn}
              </button>
            ))}
          </div>

          {/* Stream & Decision Engine Sync Badge */}
          <div className="hidden xl:flex items-center gap-2 pl-2 border-l border-slate-800 shrink-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-xl">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>{language === 'fr' ? 'Flux & Décisions Synchronisés' : 'Stream & Decisions Synced'}</span>
            </div>
            <span className="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-2 py-1 rounded-lg border border-slate-700">
              {activeProvider}
            </span>
          </div>
        </div>
      </div>

      {/* Favorites Watchlist Bar with Real-Time Prices & Trend Status */}
      <div className="bg-slate-900/90 backdrop-blur-md border border-slate-800/90 rounded-2xl p-3 sm:p-4 shadow-xl relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-100 tracking-wide flex items-center gap-2">
              {language === 'fr' ? 'Favoris & Flux en Direct' : 'Favorites & Live Stream'}
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                {favoriteAssets.length}
              </span>
            </h3>
            <span className="hidden md:inline-block text-xs text-slate-400">
              — {language === 'fr' ? 'Cliquez sur un favori pour synchroniser immédiatement le graphique et le moteur de décision' : 'Click any favorite to instantly synchronize chart & decision engine'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Quick Filter: All vs Gainers vs Losers */}
            <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[11px]">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-2 py-0.5 rounded font-bold transition-all ${
                  filterMode === 'all'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-300'
                }`}
              >
                {language === 'fr' ? 'Tous' : 'All'}
              </button>
              <button
                onClick={() => setFilterMode('gainers')}
                className={`px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1 ${
                  filterMode === 'gainers'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-emerald-400/70 hover:text-emerald-300'
                }`}
              >
                <TrendingUp className="w-3 h-3" />
                {language === 'fr' ? 'Haussiers' : 'Gainers'}
              </button>
              <button
                onClick={() => setFilterMode('losers')}
                className={`px-2 py-0.5 rounded font-bold transition-all flex items-center gap-1 ${
                  filterMode === 'losers'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'text-rose-400/70 hover:text-rose-300'
                }`}
              >
                <TrendingDown className="w-3 h-3" />
                {language === 'fr' ? 'Baissiers' : 'Losers'}
              </button>
            </div>

            {favoriteAssets.length === 0 && (
              <button
                onClick={handleQuickAddMajorFavorites}
                className="flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 transition-all"
              >
                <Plus className="w-3.5 h-3.5" />
                {language === 'fr' ? 'Ajouter actifs majeurs' : 'Add major assets'}
              </button>
            )}
          </div>
        </div>

        {/* Favorite Assets Dynamic Tiles Grid */}
        {favoriteAssets.length > 0 ? (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2">
            {favoriteAssets.map((asset) => {
              const isSelected = activeAsset.symbol === asset.symbol;
              const isPos = asset.change24h >= 0;

              return (
                <div
                  key={asset.symbol}
                  onClick={() => onSelectAsset(asset)}
                  className={`group relative flex flex-col items-start p-2 sm:p-2.5 rounded-xl border text-left cursor-pointer transition-all duration-200 min-w-0 ${
                    isSelected
                      ? 'bg-gradient-to-b from-cyan-500/20 via-slate-900 to-teal-500/10 border-cyan-400/80 shadow-[0_0_15px_rgba(6,182,212,0.3)] ring-1 ring-cyan-400/50'
                      : 'bg-slate-950/70 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/90 text-slate-300 shadow-sm'
                  }`}
                >
                  {/* Top Line: Symbol + Category + Remove Star */}
                  <div className="w-full flex items-center justify-between gap-1 mb-1.5 min-w-0">
                    <div className="flex items-center gap-1 truncate min-w-0">
                      <span
                        className={`font-mono text-xs font-extrabold tracking-tight truncate ${
                          isSelected ? 'text-cyan-300' : 'text-slate-100 group-hover:text-cyan-200'
                        }`}
                      >
                        {asset.symbol}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <span className="text-[9px] uppercase px-1 py-0.2 rounded font-bold bg-slate-800/90 text-slate-400 border border-slate-700/60">
                        {asset.category ? asset.category.slice(0, 3) : 'OTH'}
                      </span>
                      <button
                        title={language === 'fr' ? 'Retirer des favoris' : 'Remove from favorites'}
                        onClick={(e) => handleToggleFavorite(e, asset.symbol)}
                        className="opacity-85 hover:opacity-100 transition-opacity p-1 -mr-1 rounded hover:bg-slate-800"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      </button>
                    </div>
                  </div>

                  {/* Bottom Line: Real Live Price + Change % */}
                  <div className="w-full flex items-baseline justify-between gap-1 min-w-0">
                    <span className="font-mono text-[11px] sm:text-xs font-bold text-slate-100 truncate tabular-nums">
                      ${asset.price.toLocaleString('en-US', {
                        minimumFractionDigits: asset.decimals,
                        maximumFractionDigits: asset.decimals,
                      })}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-extrabold flex items-center shrink-0 tabular-nums ${
                        isPos ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPos ? '+' : ''}
                      {asset.change24h}%
                    </span>
                  </div>

                  {/* Active Indicator Bar */}
                  {isSelected && (
                    <div className="absolute bottom-0 left-3 right-3 h-0.5 bg-gradient-to-r from-cyan-400 to-emerald-400 rounded-full" />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 text-center bg-slate-950/40 rounded-xl border border-dashed border-slate-800">
            <Star className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-300 mb-1">
              {language === 'fr'
                ? 'Aucun actif dans vos favoris pour le moment'
                : 'No assets in your favorites currently'}
            </p>
            <p className="text-xs text-slate-500 mb-3">
              {language === 'fr'
                ? 'Recherchez un actif ci-dessus et cliquez sur l’étoile ⭐ pour le garder sous la main avec son prix en direct et ses décisions synchronisées.'
                : 'Search any asset above and click the star ⭐ to keep it pinned with live price and decision sync.'}
            </p>
            <button
              onClick={handleQuickAddMajorFavorites}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              {language === 'fr'
                ? 'Ajouter les favoris indispensables (NAS100, US500, Gold, BTC, EUR/USD, NVDA)'
                : 'Add essential favorites (NAS100, US500, Gold, BTC, EUR/USD, NVDA)'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
