import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Play,
  Pause,
  Zap,
  Bot,
  BookOpen,
  Briefcase,
  Sliders,
  ChevronDown,
  Activity,
  Layers,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Grid,
  Calendar,
  Newspaper,
  Search,
  X,
  Plus,
  Globe,
  Key,
  Star,
  Cloud,
  User,
  Trash2,
  Calculator,
  Radio,
  RefreshCw,
  Check,
  LayoutDashboard,
  Landmark,
} from 'lucide-react';
import { Asset, Timeframe } from '../types';
import { FeedSourceType } from '../services/unifiedMarketData';

import { TIMEZONE_OPTIONS } from '../utils/timezone';
import { useLanguage, Language } from '../context/LanguageContext';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  assets: Asset[];
  activeAsset: Asset;
  onSelectAsset: (asset: Asset) => void;
  onAddCustomAsset?: (newAsset: Asset) => void;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  isSimulating: boolean;
  onToggleSimulation: () => void;
  simSpeed: number;
  onChangeSimSpeed: (speed: number) => void;
  feedSource?: FeedSourceType;
  onChangeFeedSource?: (source: FeedSourceType) => void;
  onOpenAuthModal?: () => void;
  onSyncUserData?: () => Promise<any> | void;
  currentUser?: any;
  lastSyncedAt?: Date | null;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'local' | 'error';
  activeTab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal';
  onChangeTab: (tab: 'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal') => void;
  utcOffsetHours: number;
  onChangeUtcOffsetHours: (offset: number) => void;
  shortcutSymbols?: string[];
  onAddShortcutSymbol?: (symbol: string) => void;
  onRemoveShortcutSymbol?: (symbol: string) => void;
  onDeleteAsset?: (symbol: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  assets,
  activeAsset,
  onSelectAsset,
  onAddCustomAsset,
  timeframe,
  onChangeTimeframe,
  isSimulating,
  onToggleSimulation,
  simSpeed,
  onChangeSimSpeed,
  feedSource = 'tradingview',
  onChangeFeedSource,
  onOpenAuthModal,
  onSyncUserData,
  currentUser,
  lastSyncedAt,
  syncStatus = 'idle',
  activeTab,
  onChangeTab,
  utcOffsetHours,
  onChangeUtcOffsetHours,
  shortcutSymbols = [],
  onAddShortcutSymbol,
  onRemoveShortcutSymbol,
  onDeleteAsset,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const [isAssetDropdownOpen, setIsAssetDropdownOpen] = useState(false);
  const [isFeedDropdownOpen, setIsFeedDropdownOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'crypto' | 'stocks' | 'commodities' | 'forex' | 'indices'>('all');
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isPositive = activeAsset.change24h >= 0;

  // Calculate adjusted time based on selected UTC offset
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const targetTime = new Date(utcMs + utcOffsetHours * 3600000);

  const formattedDate = targetTime.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const formattedTime = targetTime.toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D'];

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const result = onSyncUserData ? await onSyncUserData() : undefined;
      if (result && result.ok === false) {
        setSyncFeedback(result.error || t('sync_error', 'Erreur de synchro'));
      } else if (result?.mode === 'local') {
        setSyncFeedback(language === 'fr' ? 'Sauvegardé en local (connectez Google pour le Cloud)' : 'Saved locally (sign in for Cloud)');
      } else if (result?.mode === 'quota') {
        setSyncFeedback(language === 'fr' ? 'Sauvegarde locale active (quota cloud)' : 'Local backup active (cloud quota)');
      } else {
        setSyncFeedback(t('sync_success', 'Base de données & Cloud synchronisés !'));
      }
      setTimeout(() => setSyncFeedback(null), 4000);
    } catch (err) {
      console.error('Sync error:', err);
      setSyncFeedback(t('sync_error', 'Erreur de synchro'));
      setTimeout(() => setSyncFeedback(null), 4000);
    } finally {
      setIsSyncing(false);
    }
  };

  // Filter assets by search query and category
  const filteredAssets = assets.filter((asset) => {
    const matchesCategory = categoryFilter === 'all' || asset.category === categoryFilter;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCategory;

    const matchSymbol = asset.symbol.toLowerCase().includes(q);
    const matchName = asset.name.toLowerCase().includes(q);
    const matchCat = asset.category.toLowerCase().includes(q);

    // Match French domain terms
    const matchFrenchMetal =
      (q === 'or' || q === 'argent' || q === 'metal' || q === 'métal' || q === 'cuivre' || q === 'pétrole' || q === 'petrole') &&
      asset.category === 'commodities';
    const matchFrenchAction =
      (q === 'action' || q === 'actions' || q === 'stock' || q === 'stocks') && asset.category === 'stocks';
    const matchFrenchIndice =
      (q === 'indice' || q === 'indices' || q === 'index' || q === 'dax' || q === 'nasdaq' || q === 'sp500' || q === 'dow' || q === 'dxy' || q === 'usdx') &&
      asset.category === 'indices';
    const matchFrenchCrypto =
      (q === 'crypto' || q === 'cryptos' || q === 'cryptomonnaie' || q === 'bitcoin') && asset.category === 'crypto';
    const matchFrenchForex =
      (q === 'forex' || q === 'devise' || q === 'devises' || q === 'currencies') && asset.category === 'forex';

    return matchesCategory && (matchSymbol || matchName || matchCat || matchFrenchMetal || matchFrenchAction || matchFrenchIndice || matchFrenchCrypto || matchFrenchForex);
  });

  const handleAddCustom = () => {
    const customSymbol = searchQuery.toUpperCase().trim();
    if (!customSymbol) return;

    const isCrypto = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'SHIB', 'PEPE', 'ADA', 'AVAX'].some((c) =>
      customSymbol.includes(c)
    );
    const isMetal = ['XAU', 'XAG', 'GOLD', 'SILVER', 'OIL', 'WTI', 'BRENT', 'COPPER', 'PLAT'].some((m) =>
      customSymbol.includes(m)
    );

    const newAsset: Asset = {
      symbol: customSymbol,
      name: `${customSymbol} (Recherche Live)`,
      category: isCrypto ? 'crypto' : isMetal ? 'commodities' : 'stocks',
      price: 150.0,
      change24h: 2.5,
      change24hAmount: 3.75,
      high24h: 154.0,
      low24h: 148.0,
      volume24h: '$1.2B',
      decimals: customSymbol.includes('USD') || isCrypto ? 4 : 2,
    };

    if (onAddCustomAsset) {
      onAddCustomAsset(newAsset);
    } else {
      onSelectAsset(newAsset);
    }

    setIsAssetDropdownOpen(false);
    setSearchQuery('');
  };

  return (
    <>
      <header className="bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 text-slate-100 sticky top-0 z-30 shadow-2xl">
        {/* Top Bar */}
        <div className="px-2.5 sm:px-4 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Brand logo & Asset Picker */}
          <div className="flex items-center gap-1.5 sm:gap-4 min-w-0 flex-1 md:flex-initial">
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="p-1.5 sm:p-2 bg-gradient-to-tr from-cyan-600 via-teal-500 to-emerald-400 rounded-xl text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.35)] shrink-0 font-bold">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
              </div>
              <div className="hidden xs:block">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <span className="font-black text-xs sm:text-base tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-300 via-teal-200 to-emerald-400">
                    <span className="sm:hidden">TA</span>
                    <span className="hidden sm:inline">TradingAnalytics</span>
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-mono font-bold bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 text-cyan-300 border border-cyan-500/40 px-1.5 sm:px-2 py-0.5 rounded-full uppercase tracking-widest shadow-sm">
                    PRO
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 hidden md:block font-medium">
                  Copilote de Décision & Analyse Technique Temps Réel
                </p>
              </div>
            </div>

            <div className="h-6 w-px bg-slate-800 hidden md:block" />

            {/* Active Asset Dropdown */}
            <div className="relative min-w-0">
              <button
                onClick={() => setIsAssetDropdownOpen(!isAssetDropdownOpen)}
                className="flex items-center gap-1 sm:gap-2.5 bg-slate-800 hover:bg-slate-750 border border-slate-700 hover:border-slate-600 rounded-lg px-2 sm:px-3 py-1.5 text-xs sm:text-sm transition-all shadow-inner max-w-full min-w-0 min-h-[36px]"
              >
                <span className="font-bold text-slate-100 truncate max-w-[76px] sm:max-w-none">{activeAsset.symbol}</span>
                <span className="text-xs text-slate-400 font-medium hidden lg:inline">
                  ({activeAsset.name})
                </span>

                <div
                  className={`flex items-center gap-0.5 sm:gap-1 font-mono text-[10px] sm:text-xs px-1 sm:px-1.5 py-0.5 rounded shrink-0 ${
                    isPositive
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {isPositive ? (
                    <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  )}
                  <span className="tabular-nums">
                    ${activeAsset.price.toLocaleString('en-US', { minimumFractionDigits: activeAsset.decimals })}
                  </span>
                  <span className="hidden sm:inline">({isPositive ? '+' : ''}{activeAsset.change24h}%)</span>
                </div>

                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Asset Selection Modal / Dropdown */}
              {isAssetDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md"
                    onClick={() => setIsAssetDropdownOpen(false)}
                  />
                  <div className="fixed inset-x-2.5 top-14 sm:inset-x-auto sm:top-full sm:left-0 sm:mt-2 sm:absolute sm:w-96 max-w-md mx-auto sm:mx-0 bg-slate-900 border border-slate-700/90 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] z-50 overflow-hidden py-3 flex flex-col max-h-[78dvh]">
                    {/* Search Bar */}
                    <div className="px-3 pb-2.5 border-b border-slate-800 space-y-2.5 shrink-0">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-300 gap-2">
                        <span>{language === 'fr' ? 'Marchés & Actifs Financiers' : 'Markets & Financial Assets'}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono font-bold text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded-full border border-cyan-500/30">
                            {filteredAssets.length} {language === 'fr' ? 'disponibles' : 'available'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsAssetDropdownOpen(false)}
                            className="sm:hidden p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
                            aria-label="Fermer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={language === 'fr' ? "Rechercher Actions (NVDA), Indices (NAS100), Crypto (BTC)..." : "Search Stocks (NVDA), Indices (NAS100), Crypto (BTC)..."}
                          autoFocus
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-slate-100 placeholder-slate-400 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50"
                        />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-100"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Category Filter Pills */}
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[11px] no-scrollbar">
                        {[
                          { id: 'all', label: language === 'fr' ? 'Tous' : 'All' },
                          { id: 'indices', label: language === 'fr' ? 'Indices' : 'Indices' },
                          { id: 'crypto', label: language === 'fr' ? 'Crypto' : 'Crypto' },
                          { id: 'stocks', label: language === 'fr' ? 'Actions' : 'Stocks' },
                          { id: 'commodities', label: language === 'fr' ? 'Métaux / Matières' : 'Commodities' },
                          { id: 'forex', label: language === 'fr' ? 'Forex' : 'Forex' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            onClick={() => setCategoryFilter(tab.id as any)}
                            className={`px-2.5 py-1 rounded-md whitespace-nowrap font-medium transition-all ${
                              categoryFilter === tab.id
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold'
                                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Asset List */}
                    <div className="flex-1 min-h-0 max-h-72 overflow-y-auto divide-y divide-slate-800">
                      {filteredAssets.length > 0 ? (
                        filteredAssets.map((asset) => {
                          const pos = asset.change24h >= 0;
                          const categoryBadgeColor =
                            asset.category === 'indices'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                              : asset.category === 'crypto'
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                              : asset.category === 'stocks'
                              ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                              : asset.category === 'commodities'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

                          const categoryLabelFR =
                            asset.category === 'indices'
                              ? 'INDICE'
                              : asset.category === 'crypto'
                              ? 'CRYPTO'
                              : asset.category === 'stocks'
                              ? 'ACTION'
                              : asset.category === 'commodities'
                              ? 'MÉTAL / MATIÈRE'
                              : 'FOREX';

                          const isShortcut = shortcutSymbols.includes(asset.symbol);

                          return (
                            <div
                              key={asset.symbol}
                              className={`w-full px-3 py-2 flex items-center justify-between hover:bg-slate-800 transition-colors group ${
                                activeAsset.symbol === asset.symbol ? 'bg-slate-800/90 border-l-2 border-cyan-400' : ''
                              }`}
                            >
                              <button
                                onClick={() => {
                                  onSelectAsset(asset);
                                  setIsAssetDropdownOpen(false);
                                }}
                                className="flex-1 text-left flex items-center justify-between pr-2 min-w-0"
                              >
                                <div className="min-w-0 pr-2">
                                  <div className="font-bold text-slate-200 text-xs flex items-center gap-1.5 flex-wrap">
                                    <span>{asset.symbol}</span>
                                    <span className={`text-[9px] font-mono font-semibold px-1 py-0.2 rounded border ${categoryBadgeColor}`}>
                                      {categoryLabelFR}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate max-w-[140px] sm:max-w-[160px]">{asset.name}</div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-xs font-mono font-medium text-slate-100 tabular-nums">
                                    ${asset.price.toLocaleString('en-US', { minimumFractionDigits: asset.decimals })}
                                  </div>
                                  <div
                                    className={`text-[10px] font-mono font-semibold tabular-nums ${
                                      pos ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
                                    {pos ? '+' : ''}{asset.change24h}%
                                  </div>
                                </div>
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                {/* Shortcut Star Pin Button */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isShortcut) {
                                      onRemoveShortcutSymbol?.(asset.symbol);
                                    } else {
                                      onAddShortcutSymbol?.(asset.symbol);
                                    }
                                  }}
                                  className={`p-2 sm:p-1.5 rounded transition-colors ${
                                    isShortcut
                                      ? 'text-amber-400 hover:text-amber-300'
                                      : 'text-slate-500 hover:text-amber-400 opacity-75 sm:opacity-0 sm:group-hover:opacity-100'
                                  }`}
                                  title={isShortcut ? 'Retirer des raccourcis' : 'Ajouter aux raccourcis'}
                                >
                                  <Star className={`w-3.5 h-3.5 ${isShortcut ? 'fill-amber-400' : ''}`} />
                                </button>

                                {/* Delete Asset Button */}
                                {onDeleteAsset && assets.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (window.confirm(`Supprimer l'actif ${asset.symbol} de la liste ?`)) {
                                        onDeleteAsset(asset.symbol);
                                      }
                                    }}
                                    className="p-2 sm:p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition-all"
                                    title={`Supprimer ${asset.symbol} de la liste`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center space-y-2">
                          <p className="text-xs text-slate-400">
                            Aucun actif correspondant à « <strong className="text-slate-200">{searchQuery}</strong> »
                          </p>
                          {searchQuery.trim().length > 0 && (
                            <button
                              onClick={handleAddCustom}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-bold transition-all"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Ajouter et analyser "{searchQuery.toUpperCase().trim()}"</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Center & Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Option Langue / Language Selector (Desktop inline, Mobile compact toggle) */}
            <div className="hidden md:flex items-center gap-1 bg-slate-950 border border-indigo-500/40 px-2 py-1 rounded-lg text-xs font-semibold text-indigo-300 shadow-sm hover:border-indigo-400 transition-colors">
              <Globe className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="text-slate-300 text-[11px] font-semibold">{t('language', 'Langue')}:</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="bg-slate-900 border border-slate-700 text-indigo-200 font-bold rounded px-1.5 py-0.5 focus:outline-none focus:border-indigo-400 cursor-pointer text-xs"
                title="Changer la langue de l'application (Français / English)"
              >
                <option value="fr">FR 🇫🇷</option>
                <option value="en">EN 🇬🇧</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
              className="md:hidden flex items-center justify-center gap-1 bg-slate-900 border border-indigo-500/40 px-2 py-1.5 rounded-lg text-[11px] font-bold text-indigo-200 min-h-[36px]"
              title={language === 'fr' ? 'Switch to English' : 'Passer en Français'}
            >
              <span>{language === 'fr' ? 'FR' : 'EN'}</span>
            </button>

            {/* Unique Global Timezone Controller (Desktop) */}
            <div className="hidden md:flex items-center gap-1 bg-slate-950 border border-cyan-500/40 px-2.5 py-1 rounded-lg text-xs font-mono text-cyan-400 shadow-sm hover:border-cyan-400 transition-colors">
              <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0 animate-spin-slow" />
              <span className="font-semibold text-slate-300 text-[11px]">{t('global_timezone', 'Fuseau:')}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse hidden lg:inline" />
              <span className="hidden lg:inline font-mono">{formattedTime}</span>
              <select
                value={utcOffsetHours}
                onChange={(e) => onChangeUtcOffsetHours(Number(e.target.value))}
                className="bg-slate-900 border border-slate-700 text-cyan-300 font-bold rounded px-2 py-0.5 focus:outline-none focus:border-cyan-400 cursor-pointer text-xs"
                title="Sélecteur unique de fuseau horaire synchronisé sur toute l'application"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.label} value={tz.offsetHours}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Feedback badge if synced (Desktop inline) */}
            {syncFeedback && (
              <div className="hidden lg:flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold animate-pulse">
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>{syncFeedback}</span>
              </div>
            )}

            {/* Bouton Mise à jour pour synchroniser toutes les données */}
            <button
              onClick={handleManualSync}
              disabled={isSyncing || syncStatus === 'syncing'}
              className="flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-lg border text-xs font-extrabold transition-all shadow-md bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white border-emerald-400/50 active:scale-95 disabled:opacity-50 min-h-[36px]"
              title={
                language === 'fr'
                  ? `Mettre à jour & synchroniser 100% de vos sélections, ajouts et effacements dans tous les onglets avec votre compte.${
                      lastSyncedAt ? ` Dernier sync : ${lastSyncedAt.toLocaleTimeString('fr-FR')}` : ''
                    }`
                  : `Update & sync 100% of your selections, entries, and edits across all tabs with your account.${
                      lastSyncedAt ? ` Last sync: ${lastSyncedAt.toLocaleTimeString('en-US')}` : ''
                    }`
              }
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-100 ${isSyncing || syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t('update_sync', 'Mise à jour & Sync')}</span>
              {lastSyncedAt && !syncFeedback && (
                <span className="hidden xl:inline text-[10px] bg-slate-950/60 text-emerald-300 font-mono px-1.5 py-0.5 rounded border border-emerald-500/30 font-normal">
                  {lastSyncedAt.toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              )}
            </button>

            {/* In-App PWA Install Button (auto-hides when installed or inside native app) */}
            <PWAInstallButton />

            {/* User Account / Firebase Firestore Base de Données Button */}
            {onOpenAuthModal && (
              <button
                onClick={onOpenAuthModal}
                className={`flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg border text-xs font-bold transition-all shadow-md min-h-[36px] ${
                  currentUser
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                    : 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white border-cyan-400/50 hover:from-cyan-500 hover:to-teal-500'
                }`}
                title={
                  language === 'fr'
                    ? 'Créer un compte ou se connecter pour tout sauvegarder en base de données'
                    : 'Create an account or sign in to persist your data to the cloud'
                }
              >
                {currentUser ? (
                  <>
                    <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="hidden sm:inline max-w-[100px] truncate">
                      {currentUser.displayName || currentUser.email?.split('@')[0] || t('cloud_account', 'Compte')}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{t('account_cloud', 'Compte & Sync Cloud')}</span>
                    <span className="sm:hidden">{language === 'fr' ? 'Compte' : 'Sign In'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Desktop Navigation Sub-Tabs */}
        <div className="hidden md:flex px-4 py-2 bg-slate-950/95 backdrop-blur-md border-t border-slate-800/90 items-center justify-between text-sm overflow-x-auto gap-2.5 no-scrollbar">
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => onChangeTab('chart')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'chart'
                  ? 'bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-200 border border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.3)] ring-1 ring-emerald-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'chart' ? 'bg-emerald-500/30 text-emerald-300' : 'bg-slate-900 text-slate-400'}`}>
                <LayoutDashboard className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('chart_tab', 'Tableau de Bord & Marchés')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Graphiques & Cotations' : 'Charts & Live Quotes'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('news')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'news'
                  ? 'bg-gradient-to-r from-cyan-500/25 to-blue-500/25 text-cyan-200 border border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.3)] ring-1 ring-cyan-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'news' ? 'bg-cyan-500/30 text-cyan-300' : 'bg-slate-900 text-slate-400'}`}>
                <Newspaper className="w-4 h-4 text-cyan-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('news_tab', 'Actualités en Direct')}</span>
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Google, Yahoo, MSN, FF' : 'Google, Yahoo, MSN, FF'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('macro')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'macro'
                  ? 'bg-gradient-to-r from-indigo-500/25 to-cyan-500/25 text-cyan-200 border border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.3)] ring-1 ring-indigo-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'macro' ? 'bg-indigo-500/30 text-indigo-300' : 'bg-slate-900 text-slate-400'}`}>
                <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('macro_tab', 'Macro & Calendrier')}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 bg-rose-500/25 text-rose-200 border border-rose-500/40 rounded font-extrabold shadow-sm">
                    100% FOREX FACTORY
                  </span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'High, Med, Low non groupés' : 'High, Med, Low unbundled'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('journal')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'journal'
                  ? 'bg-gradient-to-r from-amber-500/25 to-emerald-500/25 text-amber-200 border border-amber-500/50 shadow-[0_0_20px_rgba(245,158,11,0.3)] ring-1 ring-amber-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'journal' ? 'bg-amber-500/30 text-amber-300' : 'bg-slate-900 text-slate-400'}`}>
                <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('journal_tab', 'Journal de Trading')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Historique, P&L & Graphiques' : 'History, P&L & Charts'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('portfolio')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'portfolio'
                  ? 'bg-gradient-to-r from-teal-500/25 to-emerald-500/25 text-teal-200 border border-teal-500/50 shadow-[0_0_20px_rgba(20,184,166,0.3)] ring-1 ring-teal-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'portfolio' ? 'bg-teal-500/30 text-teal-300' : 'bg-slate-900 text-slate-400'}`}>
                <Briefcase className="w-4 h-4 text-teal-400 shrink-0" />
              </div>
              <div className="text-left">
                <span className="block tracking-wide leading-tight">{t('portfolio_tab', 'Portefeuille')}</span>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Multi-Devises & Dividendes' : 'Multi-Currency & Dividends'}</span>
              </div>
            </button>

            <button
              onClick={() => onChangeTab('fiscal')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all font-bold text-sm whitespace-nowrap shrink-0 ${
                activeTab === 'fiscal'
                  ? 'bg-gradient-to-r from-indigo-500/25 via-purple-500/25 to-emerald-500/25 text-indigo-200 border border-indigo-500/50 shadow-[0_0_20px_rgba(99,102,241,0.3)] ring-1 ring-indigo-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-900/90 border border-slate-800/60'
              }`}
            >
              <div className={`p-1.5 rounded-lg ${activeTab === 'fiscal' ? 'bg-indigo-500/30 text-indigo-300' : 'bg-slate-900 text-slate-400'}`}>
                <Landmark className="w-4 h-4 text-indigo-400 shrink-0" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1.5 leading-tight">
                  <span className="tracking-wide">{t('fiscal_tab', 'Optimisation Fiscale')}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded font-extrabold shadow-sm">
                    1% PLAYBOOK
                  </span>
                </div>
                <span className="text-[10px] font-normal text-slate-400 block">{language === 'fr' ? 'Holdings, Dette & Défiscalisation' : 'Holdings, Debt & Deductions'}</span>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Non-Sticky Utility Strip (Timezone, Clock & Sync Feedback) */}
      <div className="md:hidden bg-slate-950/90 border-b border-slate-800/80 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-mono text-cyan-300 shrink-0 tabular-nums">{formattedTime}</span>
          <select
            value={utcOffsetHours}
            onChange={(e) => onChangeUtcOffsetHours(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 text-cyan-200 font-semibold rounded px-1.5 py-0.5 focus:outline-none focus:border-cyan-400 text-[11px] min-w-0 flex-1 max-w-[200px] truncate"
            title="Fuseau horaire global"
          >
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz.label} value={tz.offsetHours}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        <span className="text-[10px] font-mono text-slate-400 shrink-0">{formattedDate}</span>

        {syncFeedback && (
          <div className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">{syncFeedback}</span>
          </div>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={language === 'fr' ? 'Navigation principale mobile' : 'Mobile primary navigation'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/90 shadow-[0_-10px_30px_rgba(0,0,0,0.75)] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-6 gap-0.5 max-w-lg mx-auto">
          {[
            {
              id: 'chart' as const,
              icon: LayoutDashboard,
              label: language === 'fr' ? 'Marchés' : 'Markets',
              activeClasses: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40',
              iconActive: 'text-emerald-400',
            },
            {
              id: 'news' as const,
              icon: Newspaper,
              label: language === 'fr' ? 'Actus' : 'News',
              activeClasses: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/40',
              iconActive: 'text-cyan-400',
            },
            {
              id: 'macro' as const,
              icon: Calendar,
              label: 'Macro',
              activeClasses: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/40',
              iconActive: 'text-indigo-400',
            },
            {
              id: 'journal' as const,
              icon: BookOpen,
              label: 'Journal',
              activeClasses: 'text-amber-300 bg-amber-500/15 border-amber-500/40',
              iconActive: 'text-amber-400',
            },
            {
              id: 'portfolio' as const,
              icon: Briefcase,
              label: language === 'fr' ? 'Portef.' : 'Portf.',
              activeClasses: 'text-teal-300 bg-teal-500/15 border-teal-500/40',
              iconActive: 'text-teal-400',
            },
            {
              id: 'fiscal' as const,
              icon: Landmark,
              label: language === 'fr' ? 'Fiscal' : 'Tax',
              activeClasses: 'text-purple-300 bg-purple-500/15 border-purple-500/40',
              iconActive: 'text-purple-400',
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl border transition-all min-h-[48px] ${
                  isActive
                    ? tab.activeClasses
                    : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-slate-900/70'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? tab.iconActive : 'text-slate-400'}`} />
                <span className="text-[10px] font-bold leading-none truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
