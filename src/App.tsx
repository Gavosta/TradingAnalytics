import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Asset,
  Candle,
  EconomicCalendarEvent,
  TechnicalIndicatorsConfig,
  Timeframe,
  TradingJournalEntry,
  TradeScenario,
  StockPortfolioItem,
} from './types';
import { INITIAL_ASSETS } from './utils/marketData';
import { evaluateMarketDecision } from './utils/technicalIndicators';
import { Header } from './components/Header';
import { DecisionEngineCard } from './components/DecisionEngineCard';
import { MarketSessionsCard } from './components/MarketSessionsCard';
import { TradingJournalSection } from './components/TradingJournalSection';
import { StockPortfolioSection } from './components/StockPortfolioSection';
import { EconomicDataSection } from './components/EconomicDataSection';
import { NewsFeedSection } from './components/NewsFeedSection';
import { DailyWealthMindsetCard } from './components/DailyWealthMindsetCard';
import { MacroBasicsForDummiesCard } from './components/MacroBasicsForDummiesCard';
import { TaxOptimizationSection } from './components/TaxOptimizationSection';
import { AssetSearchAndFavoritesBar } from './components/AssetSearchAndFavoritesBar';
import { TrendingUp, TrendingDown, Activity, Globe, Zap } from 'lucide-react';
import { fetchUnifiedCandles, fetchPublicQuotes, FeedSourceType } from './services/unifiedMarketData';
import {
  fetchBinance24hTickers,
  connectBinanceStream,
  toBinancePair,
} from './services/realtimeMarket';
import { fetchForexFactoryEvents } from './services/forexFactoryService';
import { auth, onAuthStateChanged, User } from './services/firebase';
import {
  loadUserData,
  saveUserData,
  subscribeUserData,
  syncUserDataNow,
  flushPendingSaves,
  isFirebaseCloudUser,
  persistUserBundleToLocalStorage,
  UserSavedData,
  SyncResult,
} from './services/userPersistence';
import { AuthModal } from './components/AuthModal';
import { GoogleDriveBackupModal, DriveSyncState } from './components/GoogleDriveBackupModal';
import {
  backupToGoogleDrive,
  clearDriveAccessToken,
  computeBackupCounts,
  connectGoogleDrive,
  deleteDriveBackupFile,
  DriveAuthError,
  DriveBackupFileInfo,
  getDriveBackupInfo,
  initDriveAuthListener,
  loadDrivePreferences,
  restoreFromGoogleDrive,
  saveDrivePreferences,
} from './services/googleDriveBackup';
import { useLanguage } from './context/LanguageContext';
import { OfflineIndicator } from './components/PWAInstallButton';

const DEFAULT_JOURNAL_ENTRIES: TradingJournalEntry[] = [];

const DEFAULT_PORTFOLIO_STOCKS: StockPortfolioItem[] = [];

export default function App() {
  const { language, setLanguage } = useLanguage();
  const [assets, setAssets] = useState<Asset[]>(() => {
    const dedupe = (list: Asset[]) => Array.from(new Map(list.map((a) => [a.symbol, a])).values());
    try {
      const saved = localStorage.getItem('trading_app_custom_assets_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return dedupe(parsed);
        }
      }
    } catch {
      // fallback
    }
    return dedupe(INITIAL_ASSETS);
  });
  const [activeAsset, setActiveAsset] = useState<Asset>(() => {
    try {
      const savedSymbol = localStorage.getItem('trading_app_active_asset_symbol');
      if (savedSymbol) {
        const found = INITIAL_ASSETS.find((a) => a.symbol === savedSymbol);
        if (found) return found;
      }
    } catch {
      // fallback
    }
    return INITIAL_ASSETS[0];
  });

  const [timeframe, setTimeframe] = useState<Timeframe>(() => {
    try {
      const saved = localStorage.getItem('trading_app_active_timeframe') as Timeframe;
      if (saved && ['1m', '5m', '15m', '1h', '4h', '1D'].includes(saved)) {
        return saved;
      }
    } catch {
      // fallback
    }
    return '15m';
  });

  const [candles, setCandles] = useState<Candle[]>([]);
  const [activeProvider, setActiveProvider] = useState<string>('Unified Stream');

  // Real-time feed source selection (TradingView vs Binance vs MultiExchange)
  const [feedSource, setFeedSource] = useState<FeedSourceType>(() => {
    try {
      const saved = localStorage.getItem('trading_app_feed_source') as any;
      if (saved && ['tradingview', 'binance', 'multiexchange'].includes(saved)) {
        return saved;
      }
    } catch {
      // fallback
    }
    return 'multiexchange';
  });

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_feed_source', feedSource);
    } catch {
      // fallback
    }
  }, [feedSource]);

  // Indicators state for Algorithmic Decision Engine
  const [indicators, setIndicators] = useState<TechnicalIndicatorsConfig>(() => {
    try {
      const saved = localStorage.getItem('trading_app_indicators');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {
      rsi: { enabled: true, period: 14, overbought: 70, oversold: 30 },
      macd: { enabled: true, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
      bollinger: { enabled: true, period: 20, stdDev: 2 },
      ema: { enabled: true, showEma20: true, showEma50: true, showEma200: true },
      stochastic: { enabled: false, kPeriod: 14, dPeriod: 3 },
      fibonacci: { enabled: false },
      supportResistance: { enabled: true },
      volume: { enabled: true },
    };
  });

  // UI Tabs & Modals
  const defaultOffset = -new Date().getTimezoneOffset() / 60;
  const [utcOffsetHours, setUtcOffsetHours] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('trading_app_utc_offset');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (!isNaN(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return defaultOffset;
  });

  const [activeTab, setActiveTab] = useState<'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal'>(() => {
    try {
      const saved = localStorage.getItem('trading_app_active_tab') as any;
      if (saved && ['chart', 'news', 'macro', 'journal', 'portfolio', 'fiscal'].includes(saved)) {
        return saved;
      }
    } catch {
      // fallback
    }
    return 'chart';
  });

  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isDriveModalOpen, setIsDriveModalOpen] = useState<boolean>(false);

  // Firebase Auth & Firestore Sync state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'local' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastSavedDataRef = useRef<string>('');
  const isCloudDataLoadedRef = useRef<boolean>(false);
  const loadedUidRef = useRef<string | null>(null);

  // Google Drive Automatic & Manual Backup state (in-memory token managed in googleDriveBackup.ts)
  const initialDrivePrefs = useMemo(() => loadDrivePreferences(), []);
  const [driveConnected, setDriveConnected] = useState<boolean>(false);
  const [driveAutoBackup, setDriveAutoBackup] = useState<boolean>(initialDrivePrefs.autoBackupEnabled);
  const [driveStatus, setDriveStatus] = useState<DriveSyncState>('idle');
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveLastBackupAt, setDriveLastBackupAt] = useState<Date | null>(() =>
    initialDrivePrefs.lastBackupAt ? new Date(initialDrivePrefs.lastBackupAt) : null
  );
  const [driveLastBackupEmail, setDriveLastBackupEmail] = useState<string | undefined>(
    initialDrivePrefs.lastBackupEmail
  );
  const [driveFileInfo, setDriveFileInfo] = useState<DriveBackupFileInfo | null>(() =>
    initialDrivePrefs.lastFileId
      ? {
          fileId: initialDrivePrefs.lastFileId,
          name: 'tradinganalytics-backup.json',
          modifiedTime: initialDrivePrefs.lastBackupAt,
        }
      : null
  );
  const lastDriveSerializedRef = useRef<string>('');
  const driveAutoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tombstone IDs for cross-device deletion synchronization
  const [deletedJournalIds, setDeletedJournalIds] = useState<string[]>(() => {
    try {
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        const raw = localStorage.getItem(`trading_deleted_journal_ids_${guestId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return [];
  });

  const [deletedPortfolioIds, setDeletedPortfolioIds] = useState<string[]>(() => {
    try {
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        const raw = localStorage.getItem(`trading_deleted_portfolio_ids_${guestId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      }
    } catch {}
    return [];
  });

  // Trading Journal state
  const [journalEntries, setJournalEntries] = useState<TradingJournalEntry[]>(() => {
    try {
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        const userSaved = localStorage.getItem(`trading_journal_entries_${guestId}`);
        if (userSaved) {
          const parsed = JSON.parse(userSaved);
          if (Array.isArray(parsed)) return parsed.filter((e) => e.id !== 'j-1' && e.id !== 'j-2');
        }
      }
      const saved = localStorage.getItem('trading_journal_entries_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((e) => e.id !== 'j-1' && e.id !== 'j-2');
      }
    } catch {
      // fallback
    }
    return DEFAULT_JOURNAL_ENTRIES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('trading_journal_entries_v2', JSON.stringify(journalEntries));
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        localStorage.setItem(`trading_journal_entries_${guestId}`, JSON.stringify(journalEntries));
      }
      if (currentUser?.uid) {
        localStorage.setItem(`trading_journal_entries_${currentUser.uid}`, JSON.stringify(journalEntries));
      }
    } catch {
      // ignore
    }
  }, [journalEntries, currentUser?.uid]);

  const handleAddJournalEntry = (entry: Omit<TradingJournalEntry, 'id' | 'createdAt'>) => {
    const newObj: TradingJournalEntry = {
      ...entry,
      id: `j-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    const updated = [newObj, ...journalEntries];
    setJournalEntries(updated);
    forceSyncAllData({ journalEntries: updated }, true);
  };

  const handleImportJournalEntries = (importedEntries: Omit<TradingJournalEntry, 'id' | 'createdAt'>[]) => {
    const now = Date.now();
    const newItems: TradingJournalEntry[] = importedEntries.map((item, index) => ({
      ...item,
      id: `j-${now}-${index}`,
      createdAt: new Date(now + index).toISOString(),
    }));
    const updated = [...newItems, ...journalEntries];
    setJournalEntries(updated);
    forceSyncAllData({ journalEntries: updated }, true);
  };

  const handleUpdateJournalEntry = (id: string, update: Partial<TradingJournalEntry>) => {
    const updated = journalEntries.map((e) => (e.id === id ? { ...e, ...update } : e));
    setJournalEntries(updated);
    forceSyncAllData({ journalEntries: updated }, true);
  };

  const handleDeleteJournalEntry = (id: string) => {
    const updated = journalEntries.filter((e) => e.id !== id);
    const updatedDeleted = deletedJournalIds.includes(id)
      ? deletedJournalIds
      : [...deletedJournalIds, id].slice(-500);
    setJournalEntries(updated);
    setDeletedJournalIds(updatedDeleted);
    forceSyncAllData({ journalEntries: updated, deletedJournalIds: updatedDeleted }, true);
  };

  const handleSaveJournalScenario = (scenario: TradeScenario) => {
    const lotMatch = scenario.notes.match(/lot\(s\):\s*([\d.]+)/i) || scenario.notes.match(/lot:\s*([\d.]+)/i) || scenario.notes.match(/recommandee:\s*([\d.]+)/i);
    const lotSize = lotMatch ? parseFloat(lotMatch[1]) : 1.0;

    const newJournalEntry: TradingJournalEntry = {
      id: `j-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      symbol: scenario.assetSymbol,
      type: scenario.direction,
      lotSize: lotSize || 1.0,
      pips: 0,
      entryPrice: scenario.entryPrice,
      exitPrice: scenario.takeProfit2,
      pnl: 0,
      status: 'OPEN',
      strategy: scenario.title,
      notes: `${scenario.notes} | SL: ${scenario.stopLoss} | TP: ${scenario.takeProfit2} (R:R 1:${scenario.riskRewardRatio})`,
      screenshots: [],
      createdAt: new Date().toISOString(),
    };

    const updated = [newJournalEntry, ...journalEntries];
    setJournalEntries(updated);
    forceSyncAllData({ journalEntries: updated });
  };

  // Stock Portfolio state
  const [portfolioStocks, setPortfolioStocks] = useState<StockPortfolioItem[]>(() => {
    try {
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        const userSaved = localStorage.getItem(`stock_portfolio_${guestId}`);
        if (userSaved) {
          const parsed = JSON.parse(userSaved);
          if (Array.isArray(parsed)) return parsed.filter((s) => !['s-1', 's-2', 's-3', 's-4', 's-5', 's-6'].includes(s.id));
        }
      }
      const saved = localStorage.getItem('stock_portfolio_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((s) => !['s-1', 's-2', 's-3', 's-4', 's-5', 's-6'].includes(s.id));
      }
    } catch {
      // fallback
    }
    return DEFAULT_PORTFOLIO_STOCKS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('stock_portfolio_v2', JSON.stringify(portfolioStocks));
      const guestId = localStorage.getItem('trading_guest_user_id');
      if (guestId) {
        localStorage.setItem(`stock_portfolio_${guestId}`, JSON.stringify(portfolioStocks));
      }
      if (currentUser?.uid) {
        localStorage.setItem(`stock_portfolio_${currentUser.uid}`, JSON.stringify(portfolioStocks));
      }
    } catch {
      // ignore
    }
  }, [portfolioStocks, currentUser?.uid]);

  const handleAddStock = (stock: Omit<StockPortfolioItem, 'id'>) => {
    const newObj: StockPortfolioItem = {
      ...stock,
      id: `s-${Date.now()}`,
    };
    const updated = [newObj, ...portfolioStocks];
    setPortfolioStocks(updated);
    forceSyncAllData({ portfolioStocks: updated }, true);
  };

  const handleUpdateStock = (id: string, update: Partial<StockPortfolioItem>) => {
    const updated = portfolioStocks.map((s) => (s.id === id ? { ...s, ...update } : s));
    setPortfolioStocks(updated);
    forceSyncAllData({ portfolioStocks: updated }, true);
  };

  const handleDeleteStock = (id: string) => {
    const updated = portfolioStocks.filter((s) => s.id !== id);
    const updatedDeleted = deletedPortfolioIds.includes(id)
      ? deletedPortfolioIds
      : [...deletedPortfolioIds, id].slice(-500);
    setPortfolioStocks(updated);
    setDeletedPortfolioIds(updatedDeleted);
    forceSyncAllData({ portfolioStocks: updated, deletedPortfolioIds: updatedDeleted }, true);
  };

  // News Feed preferences state (all sources merged by default)
  const [newsSource, setNewsSource] = useState<'forexfactory' | 'yahoo' | 'all'>('all');
  useEffect(() => {
    try {
      localStorage.setItem('trading_app_news_source', 'all');
    } catch {
      // ignore
    }
  }, []);

  const [newsTickers, setNewsTickers] = useState<string[]>(() => {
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

  // Shortcut symbols state (dynamic instruments bar)
  const [shortcutSymbols, setShortcutSymbols] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_shortcut_symbols');
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [
      'NAS100',
      'US500',
      'US30',
      'GER40',
      'EUR/USD',
      'GBP/USD',
      'USD/JPY',
      'XAU/USD',
      'XAG/USD',
      'WTI/USD',
      'BTC/USD',
      'ETH/USD',
      'SOL/USD',
      'NVDA',
      'AAPL',
      'TSLA',
    ];
  });

  // Macro Calendar user preferences state
  const [macroViewMode, setMacroViewMode] = useState<'grid' | 'list' | 'today'>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_view_mode') as any;
      if (saved && ['grid', 'list', 'today'].includes(saved)) return saved;
    } catch {}
    return 'grid';
  });

  const [macroImpacts, setMacroImpacts] = useState<('FORT' | 'MOYEN' | 'FAIBLE')[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_impacts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ['FORT', 'MOYEN', 'FAIBLE'];
  });

  const [macroCurrencies, setMacroCurrencies] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_currencies');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ['ALL'];
  });

  const currentYearMonth = new Date().toISOString().substring(0, 7);
  const [macroSelectedMonth, setMacroSelectedMonth] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_month');
      if (saved) return saved;
    } catch {}
    return currentYearMonth;
  });

  // Journal user preferences state
  const [journalViewMode, setJournalViewMode] = useState<'LIST' | 'CALENDAR' | 'STATS'>('LIST');
  const [journalPeriodFilter, setJournalPeriodFilter] = useState<'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH'>('ALL');
  const [journalFilterStatus, setJournalFilterStatus] = useState<'ALL' | 'WIN' | 'LOSS' | 'OPEN'>('ALL');
  const [journalSelectedMonth, setJournalSelectedMonth] = useState<string>(currentYearMonth);

  // Portfolio user preferences state
  const [portfolioDisplayCurrency, setPortfolioDisplayCurrency] = useState<string>('USD');
  const [portfolioTypeFilter, setPortfolioTypeFilter] = useState<'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX'>('ALL');

  // Tax Optimization user preferences state
  const [taxActiveSubTab, setTaxActiveSubTab] = useState<'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist'>('strategies');
  const [taxChecklist, setTaxChecklist] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('trading_app_tax_checklist');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });
  const [taxAssetValue, setTaxAssetValue] = useState<number>(500000);
  const [taxCashNeeded, setTaxCashNeeded] = useState<number>(100000);
  const [taxHoldInitialCapital, setTaxHoldInitialCapital] = useState<number>(100000);

  const handleToggleTaxChecklist = (id: string) => {
    setTaxChecklist((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem('trading_app_tax_checklist', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Structural key of assets so live 3s/WebSocket price ticks NEVER trigger Firestore writes
  const assetStructureKey = assets.map((a) => `${a.symbol}:${a.name}:${a.category}:${a.decimals}`).join('|');
  const persistedCustomAssets = useMemo(
    () =>
      assets.map((a) => ({
        symbol: a.symbol,
        name: a.name,
        category: a.category,
        price: a.price,
        change24h: a.change24h,
        change24hAmount: a.change24hAmount,
        high24h: a.high24h,
        low24h: a.low24h,
        volume24h: a.volume24h,
        decimals: a.decimals,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assetStructureKey]
  );

  const buildSyncPayload = useCallback(
    (overrides?: Partial<UserSavedData>): UserSavedData => ({
      journalEntries,
      deletedJournalIds,
      portfolioStocks,
      deletedPortfolioIds,
      shortcutSymbols,
      customAssets: persistedCustomAssets,
      activeTab,
      utcOffsetHours,
      newsTickers,
      newsSource,
      language,
      activeAssetSymbol: activeAsset?.symbol,
      timeframe,
      feedSource,
      indicators,
      macroViewMode,
      macroImpacts,
      macroCurrencies,
      macroSelectedMonth,
      journalViewMode,
      journalPeriodFilter,
      journalFilterStatus,
      journalSelectedMonth,
      portfolioDisplayCurrency,
      portfolioTypeFilter,
      taxActiveSubTab,
      taxChecklist,
      taxAssetValue,
      taxCashNeeded,
      taxHoldInitialCapital,
      ...overrides,
    }),
    [
      journalEntries,
      deletedJournalIds,
      portfolioStocks,
      deletedPortfolioIds,
      shortcutSymbols,
      persistedCustomAssets,
      activeTab,
      utcOffsetHours,
      newsTickers,
      newsSource,
      language,
      activeAsset?.symbol,
      timeframe,
      feedSource,
      indicators,
      macroViewMode,
      macroImpacts,
      macroCurrencies,
      macroSelectedMonth,
      journalViewMode,
      journalPeriodFilter,
      journalFilterStatus,
      journalSelectedMonth,
      portfolioDisplayCurrency,
      portfolioTypeFilter,
      taxActiveSubTab,
      taxChecklist,
      taxAssetValue,
      taxCashNeeded,
      taxHoldInitialCapital,
    ]
  );

  // Canonical serializer ignoring volatile asset prices so auto-save diff stays stable
  const serializeSyncPayload = useCallback((p: UserSavedData) => {
    const assetKey = Array.isArray(p.customAssets)
      ? p.customAssets.map((a) => `${a.symbol}:${a.name}:${a.category}:${a.decimals}`).join('|')
      : '';
    return JSON.stringify({ ...p, customAssets: assetKey, updatedAt: undefined, createdAt: undefined });
  }, []);

  // Explicit sync/flush helper function for current active user
  const forceSyncAllData = useCallback(
    (overrides?: Partial<UserSavedData>, immediate: boolean = true) => {
      const uid = currentUser?.uid;
      const payload = buildSyncPayload(overrides);

      lastSavedDataRef.current = serializeSyncPayload(payload);

      if (uid) {
        persistUserBundleToLocalStorage(uid, { ...payload, userId: uid, updatedAt: new Date().toISOString() });
        isCloudDataLoadedRef.current = true;
        setSyncStatus('syncing');
        saveUserData(uid, payload, { immediate }).then((success) => {
          if (success) {
            setLastSyncedAt(new Date());
            setSyncError(null);
            setSyncStatus(isFirebaseCloudUser(uid) ? 'synced' : 'local');
          } else {
            setSyncStatus('error');
            setSyncError('Synchronisation Firestore différée.');
          }
        });
      } else {
        persistUserBundleToLocalStorage('local', payload);
      }
    },
    [currentUser?.uid, buildSyncPayload, serializeSyncPayload]
  );

  // Auto-sync language selection to local storage
  useEffect(() => {
    try {
      localStorage.setItem('trading_app_language', language);
    } catch {
      // fallback
    }
  }, [language]);

  const flushCurrentUserData = useCallback(
    async (targetUid?: string) => {
      const uid = targetUid || currentUser?.uid;
      if (!uid) return;
      const payload = buildSyncPayload();
      lastSavedDataRef.current = serializeSyncPayload(payload);
      await flushPendingSaves(uid, payload);
    },
    [currentUser?.uid, buildSyncPayload, serializeSyncPayload]
  );

  // Flush pending data before unload/hide/close window so no modification is ever lost
  useEffect(() => {
    const handleFlush = () => {
      if (currentUser?.uid) {
        flushCurrentUserData(currentUser.uid);
      } else {
        const payload = buildSyncPayload();
        persistUserBundleToLocalStorage('local', payload);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };

    window.addEventListener('beforeunload', handleFlush);
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', handleFlush);
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser?.uid, flushCurrentUserData, buildSyncPayload]);

  // Listen to Firebase Auth state change & restore user data from Firestore
  useEffect(() => {
    const guestId = localStorage.getItem('trading_guest_user_id');
    const storedEmail = localStorage.getItem('trading_user_email');
    const storedName = localStorage.getItem('trading_user_name');
    if (guestId && !auth.currentUser) {
      const guestObj = {
        uid: guestId,
        displayName: storedName || (storedEmail ? storedEmail.split('@')[0] : 'Session Locale'),
        email: storedEmail || 'session-locale@navigateur.local',
      } as any;
      setCurrentUser(guestObj);
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
      } else {
        const activeGuestId = localStorage.getItem('trading_guest_user_id');
        if (!activeGuestId) {
          setCurrentUser(null);
          setSyncStatus('idle');
          setSyncError(null);
        }
      }
    });
    return () => unsubscribeAuth();
  }, []);

  // Unified state hydration helper for initial cloud load, snapshot updates, and manual sync
  const applyCloudDataToState = useCallback(
    (savedData: UserSavedData, isInitialLoad: boolean) => {
      const delJournalSet = new Set(Array.isArray(savedData.deletedJournalIds) ? savedData.deletedJournalIds : []);
      const delPortfolioSet = new Set(Array.isArray(savedData.deletedPortfolioIds) ? savedData.deletedPortfolioIds : []);

      if (Array.isArray(savedData.deletedJournalIds)) {
        setDeletedJournalIds(savedData.deletedJournalIds);
      }
      if (Array.isArray(savedData.deletedPortfolioIds)) {
        setDeletedPortfolioIds(savedData.deletedPortfolioIds);
      }

      if (Array.isArray(savedData.shortcutSymbols)) {
        setShortcutSymbols((prev) =>
          JSON.stringify(prev) !== JSON.stringify(savedData.shortcutSymbols) ? savedData.shortcutSymbols! : prev
        );
      }

      let restoredAssets = assets;
      if (Array.isArray(savedData.customAssets) && savedData.customAssets.length > 0) {
        restoredAssets = savedData.customAssets;
        setAssets((prev) => {
          const prevKey = prev.map((a) => a.symbol).join('|');
          const nextKey = restoredAssets.map((a) => a.symbol).join('|');
          return prevKey !== nextKey ? restoredAssets : prev;
        });
      }

      if (savedData.activeAssetSymbol) {
        const targetAsset = restoredAssets.find((a) => a.symbol === savedData.activeAssetSymbol);
        if (targetAsset) {
          setActiveAsset((prev) => (prev.symbol !== targetAsset.symbol ? targetAsset : prev));
        }
      }

      if (savedData.activeTab) setActiveTab(savedData.activeTab as any);
      if (typeof savedData.utcOffsetHours === 'number') setUtcOffsetHours(savedData.utcOffsetHours);

      if (Array.isArray(savedData.journalEntries)) {
        if (isInitialLoad) {
          setJournalEntries((prev) => {
            const cloudEntries = savedData.journalEntries!.filter((e) => !delJournalSet.has(e.id));
            const cloudIds = new Set(cloudEntries.map((e) => e.id));
            const prevUnique = prev.filter(
              (e) => !cloudIds.has(e.id) && !delJournalSet.has(e.id) && !e.id.startsWith('j-1') && !e.id.startsWith('j-2')
            );
            return [...cloudEntries, ...prevUnique];
          });
        } else {
          const filtered = savedData.journalEntries.filter((e) => !delJournalSet.has(e.id));
          setJournalEntries((prev) => (JSON.stringify(prev) !== JSON.stringify(filtered) ? filtered : prev));
        }
      }

      if (Array.isArray(savedData.portfolioStocks)) {
        if (isInitialLoad) {
          setPortfolioStocks((prev) => {
            const cloudStocks = savedData.portfolioStocks!.filter((s) => !delPortfolioSet.has(s.id));
            const cloudIds = new Set(cloudStocks.map((s) => s.id));
            const prevUnique = prev.filter((s) => !cloudIds.has(s.id) && !delPortfolioSet.has(s.id));
            return [...cloudStocks, ...prevUnique];
          });
        } else {
          const filtered = savedData.portfolioStocks.filter((s) => !delPortfolioSet.has(s.id));
          setPortfolioStocks((prev) => (JSON.stringify(prev) !== JSON.stringify(filtered) ? filtered : prev));
        }
      }

      if (Array.isArray(savedData.newsTickers)) setNewsTickers(savedData.newsTickers);
      if (savedData.newsSource) setNewsSource(savedData.newsSource as any);
      if (savedData.language && savedData.language !== language) setLanguage(savedData.language as any);
      if (savedData.timeframe) setTimeframe(savedData.timeframe as any);
      if (savedData.feedSource) setFeedSource(savedData.feedSource as any);
      if (savedData.indicators && typeof savedData.indicators === 'object') setIndicators(savedData.indicators);
      if (savedData.macroViewMode) setMacroViewMode(savedData.macroViewMode as any);
      if (Array.isArray(savedData.macroImpacts)) setMacroImpacts(savedData.macroImpacts as any);
      if (Array.isArray(savedData.macroCurrencies)) setMacroCurrencies(savedData.macroCurrencies);
      if (savedData.macroSelectedMonth) setMacroSelectedMonth(savedData.macroSelectedMonth);
      if (savedData.journalViewMode) setJournalViewMode(savedData.journalViewMode as any);
      if (savedData.journalPeriodFilter) setJournalPeriodFilter(savedData.journalPeriodFilter as any);
      if (savedData.journalFilterStatus) setJournalFilterStatus(savedData.journalFilterStatus as any);
      if (savedData.journalSelectedMonth) setJournalSelectedMonth(savedData.journalSelectedMonth);
      if (savedData.portfolioDisplayCurrency) setPortfolioDisplayCurrency(savedData.portfolioDisplayCurrency as any);
      if (savedData.portfolioTypeFilter) setPortfolioTypeFilter(savedData.portfolioTypeFilter as any);
      if (savedData.taxActiveSubTab) setTaxActiveSubTab(savedData.taxActiveSubTab as any);
      if (savedData.taxChecklist && typeof savedData.taxChecklist === 'object') setTaxChecklist(savedData.taxChecklist);
      if (typeof savedData.taxAssetValue === 'number') setTaxAssetValue(savedData.taxAssetValue);
      if (typeof savedData.taxCashNeeded === 'number') setTaxCashNeeded(savedData.taxCashNeeded);
      if (typeof savedData.taxHoldInitialCapital === 'number') setTaxHoldInitialCapital(savedData.taxHoldInitialCapital);

      const syncedSnapshot = buildSyncPayload({
        ...savedData,
        customAssets: restoredAssets,
      });
      lastSavedDataRef.current = serializeSyncPayload(syncedSnapshot);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildSyncPayload, serializeSyncPayload, language, setLanguage]
  );

  // Real-time Firestore auto-synchronization for current active user
  useEffect(() => {
    if (!currentUser?.uid) {
      isCloudDataLoadedRef.current = false;
      loadedUidRef.current = null;
      return;
    }

    const uid = currentUser.uid;
    loadedUidRef.current = uid;
    isCloudDataLoadedRef.current = false;
    setSyncStatus('syncing');

    loadUserData(uid)
      .then((savedData) => {
        if (loadedUidRef.current !== uid) return;

        // Check if there are any unsynced pre-login local edits in 'local' bundle
        let hasPreLoginLocal = false;
        try {
          const preLoginRaw = localStorage.getItem('trading_app_user_cloud_data_local');
          if (preLoginRaw && isFirebaseCloudUser(uid)) {
            const preLoginData = JSON.parse(preLoginRaw) as UserSavedData;
            if (preLoginData && (
              (Array.isArray(preLoginData.journalEntries) && preLoginData.journalEntries.length > 0) ||
              (Array.isArray(preLoginData.portfolioStocks) && preLoginData.portfolioStocks.length > 0)
            )) {
              hasPreLoginLocal = true;
            }
            localStorage.removeItem('trading_app_user_cloud_data_local');
          }
        } catch {
          // ignore
        }

        if (savedData) {
          applyCloudDataToState(savedData, true);
          setLastSyncedAt(new Date());
          setSyncError(null);
          setSyncStatus(isFirebaseCloudUser(uid) ? 'synced' : 'local');
          window.dispatchEvent(new CustomEvent('account_connected_refresh'));
          if (hasPreLoginLocal) {
            forceSyncAllData(undefined, true);
          }
        } else {
          // First-time cloud account: upload existing local workspace to Firestore
          forceSyncAllData(undefined, true);
        }

        isCloudDataLoadedRef.current = true;
      })
      .catch((err) => {
        console.error('Initial cloud load error:', err);
        setSyncStatus('error');
        setSyncError(err?.message || 'Erreur lors du chargement des données.');
        isCloudDataLoadedRef.current = true;
      });

    const unsubSnapshot = subscribeUserData(
      uid,
      (data) => {
        if (loadedUidRef.current !== uid || !data) return;
        applyCloudDataToState(data, false);
        setLastSyncedAt(new Date());
        setSyncError(null);
        setSyncStatus(isFirebaseCloudUser(uid) ? 'synced' : 'local');
        isCloudDataLoadedRef.current = true;
      },
      (err) => {
        setSyncStatus('error');
        setSyncError(err?.message || 'Erreur de synchronisation temps réel.');
      }
    );

    return () => unsubSnapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);

  const handleManualUserSync = useCallback(async (): Promise<SyncResult | void> => {
    const uid = currentUser?.uid;
    const payloadToSave = buildSyncPayload();
    lastSavedDataRef.current = serializeSyncPayload(payloadToSave);

    if (!uid) {
      persistUserBundleToLocalStorage('local', payloadToSave);
      const now = new Date();
      setLastSyncedAt(now);
      setSyncStatus('local');
      setSyncError(null);
      return {
        ok: true,
        mode: 'local',
        data: payloadToSave,
        syncedAt: now,
      };
    }

    setSyncStatus('syncing');
    isCloudDataLoadedRef.current = true;
    const result = await syncUserDataNow(uid, payloadToSave);
    if (result.ok) {
      applyCloudDataToState(result.data, false);
      setLastSyncedAt(result.syncedAt);
      setSyncError(null);
      setSyncStatus(result.mode === 'cloud' ? 'synced' : 'local');
    } else {
      setSyncStatus('error');
      setSyncError(result.error || 'Échec de synchronisation.');
    }
    return result;
  }, [currentUser?.uid, buildSyncPayload, serializeSyncPayload, applyCloudDataToState]);

  // Re-sync automatically when browser comes back online
  useEffect(() => {
    const handleOnline = () => {
      if (currentUser?.uid) {
        handleManualUserSync();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [currentUser?.uid, handleManualUserSync]);

  // Auto-save every modification to Firestore & LocalStorage automatically
  useEffect(() => {
    const payload = buildSyncPayload();
    const serialized = serializeSyncPayload(payload);

    if (!currentUser?.uid) {
      if (serialized !== lastSavedDataRef.current) {
        lastSavedDataRef.current = serialized;
        persistUserBundleToLocalStorage('local', {
          ...payload,
          userId: 'local',
          updatedAt: new Date().toISOString(),
        });
      }
      return;
    }

    if (!isCloudDataLoadedRef.current) return;

    if (serialized === lastSavedDataRef.current) {
      return;
    }

    lastSavedDataRef.current = serialized;
    persistUserBundleToLocalStorage(currentUser.uid, {
      ...payload,
      userId: currentUser.uid,
      updatedAt: new Date().toISOString(),
    });

    setSyncStatus('syncing');
    saveUserData(currentUser.uid, payload, { immediate: false })
      .then((ok) => {
        if (ok) {
          setLastSyncedAt(new Date());
          setSyncError(null);
          setSyncStatus(isFirebaseCloudUser(currentUser.uid) ? 'synced' : 'local');
        } else {
          setSyncStatus('error');
          setSyncError('Sauvegarde cloud en attente.');
        }
      })
      .catch((err) => {
        console.warn('Auto-save background sync notice:', err);
        setSyncStatus('error');
        setSyncError(err?.message || 'Erreur de sauvegarde.');
      });
  }, [currentUser?.uid, buildSyncPayload, serializeSyncPayload]);

  // Clear in-memory Google Drive token whenever Firebase Auth signs out
  useEffect(() => {
    const unsub = initDriveAuthListener(() => {
      setDriveConnected(false);
      setDriveStatus('idle');
      if (driveAutoSaveTimerRef.current) {
        clearTimeout(driveAutoSaveTimerRef.current);
        driveAutoSaveTimerRef.current = null;
      }
    });
    return unsub;
  }, []);

  const currentBackupCounts = useMemo(
    () => computeBackupCounts(buildSyncPayload()),
    [buildSyncPayload]
  );

  const handleToggleDriveAutoBackup = useCallback((enabled: boolean) => {
    setDriveAutoBackup(enabled);
    const prefs = loadDrivePreferences();
    saveDrivePreferences({ ...prefs, autoBackupEnabled: enabled });
  }, []);

  const handleConnectDrive = useCallback(async () => {
    setDriveError(null);
    try {
      const { user } = await connectGoogleDrive();
      setDriveConnected(true);
      setDriveStatus('idle');
      setDriveLastBackupEmail(user.email || undefined);
      const existing = await getDriveBackupInfo();
      setDriveFileInfo(existing);
      if (existing?.modifiedTime) {
        setDriveLastBackupAt(new Date(existing.modifiedTime));
      }
      // Establish baseline so connecting immediately backs up only if desired or on next change
      lastDriveSerializedRef.current = '';
    } catch (err: any) {
      const msg =
        err?.code === 'auth/popup-closed-by-user'
          ? 'Connexion Google Drive annulée.'
          : err?.code === 'auth/popup-blocked'
          ? 'Popup bloqué par le navigateur. Autorisez les popups pour connecter Google Drive.'
          : err?.message || 'Impossible de connecter Google Drive.';
      setDriveError(msg);
      setDriveStatus('error');
      throw err;
    }
  }, []);

  const handleBackupToDriveNow = useCallback(async () => {
    setDriveError(null);
    setDriveStatus('saving');
    try {
      const payload = buildSyncPayload();
      const serialized = serializeSyncPayload(payload);
      const { fileInfo } = await backupToGoogleDrive(
        payload,
        driveLastBackupEmail || currentUser?.email
      );
      lastDriveSerializedRef.current = serialized;
      setDriveFileInfo(fileInfo);
      setDriveLastBackupAt(new Date(fileInfo.modifiedTime || Date.now()));
      setDriveStatus('saved');
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        setDriveConnected(false);
        setDriveStatus('expired');
      } else {
        setDriveStatus('error');
      }
      setDriveError(err?.message || 'Erreur lors de la sauvegarde Google Drive.');
      throw err;
    }
  }, [buildSyncPayload, serializeSyncPayload, driveLastBackupEmail, currentUser?.email]);

  const handleRestoreFromDrive = useCallback(async () => {
    setDriveError(null);
    setDriveStatus('restoring');
    try {
      const backup = await restoreFromGoogleDrive();
      applyCloudDataToState(backup.data, false);
      const restoredSerialized = serializeSyncPayload(buildSyncPayload(backup.data));
      lastDriveSerializedRef.current = restoredSerialized;
      forceSyncAllData(backup.data, true);
      setDriveLastBackupAt(new Date(backup.backedUpAt));
      setDriveStatus('saved');
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        setDriveConnected(false);
        setDriveStatus('expired');
      } else {
        setDriveStatus('error');
      }
      setDriveError(err?.message || 'Erreur lors de la restauration Google Drive.');
      throw err;
    }
  }, [applyCloudDataToState, buildSyncPayload, serializeSyncPayload, forceSyncAllData]);

  const handleDeleteDriveBackup = useCallback(async () => {
    if (!driveFileInfo?.fileId) return;
    setDriveError(null);
    setDriveStatus('saving');
    try {
      await deleteDriveBackupFile(driveFileInfo.fileId);
      setDriveFileInfo(null);
      setDriveLastBackupAt(null);
      lastDriveSerializedRef.current = '';
      setDriveStatus('idle');
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        setDriveConnected(false);
        setDriveStatus('expired');
      } else {
        setDriveStatus('error');
      }
      setDriveError(err?.message || 'Erreur lors de la suppression sur Google Drive.');
      throw err;
    }
  }, [driveFileInfo?.fileId]);

  const handleDisconnectDrive = useCallback(() => {
    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
      driveAutoSaveTimerRef.current = null;
    }
    clearDriveAccessToken();
    setDriveConnected(false);
    setDriveStatus('idle');
    setDriveError(null);
  }, []);

  // Automatic debounced Google Drive backup on every add, edit, delete, photo, preference, selection, favorite
  useEffect(() => {
    if (!driveConnected || !driveAutoBackup) return;
    const payload = buildSyncPayload();
    const serialized = serializeSyncPayload(payload);

    if (!lastDriveSerializedRef.current) {
      // Skip initial auto-upload right after reconnect until user changes data or triggers first backup
      lastDriveSerializedRef.current = serialized;
      return;
    }

    if (serialized === lastDriveSerializedRef.current) return;

    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
    }

    driveAutoSaveTimerRef.current = setTimeout(async () => {
      try {
        setDriveStatus('saving');
        const { fileInfo } = await backupToGoogleDrive(
          payload,
          driveLastBackupEmail || currentUser?.email
        );
        lastDriveSerializedRef.current = serialized;
        setDriveFileInfo(fileInfo);
        setDriveLastBackupAt(new Date(fileInfo.modifiedTime || Date.now()));
        setDriveError(null);
        setDriveStatus('saved');
      } catch (err: any) {
        if (err instanceof DriveAuthError || err?.status === 401) {
          setDriveConnected(false);
          setDriveStatus('expired');
        } else {
          setDriveStatus('error');
        }
        setDriveError(err?.message || 'Sauvegarde automatique Google Drive différée.');
      }
    }, 4000);

    return () => {
      if (driveAutoSaveTimerRef.current) {
        clearTimeout(driveAutoSaveTimerRef.current);
      }
    };
  }, [
    driveConnected,
    driveAutoBackup,
    buildSyncPayload,
    serializeSyncPayload,
    driveLastBackupEmail,
    currentUser?.email,
  ]);
  useEffect(() => {
    try {
      if (activeAsset?.symbol) {
        localStorage.setItem('trading_app_active_asset_symbol', activeAsset.symbol);
      }
    } catch {
      // ignore
    }
  }, [activeAsset?.symbol]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_active_timeframe', timeframe);
    } catch {
      // ignore
    }
  }, [timeframe]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_active_tab', activeTab);
    } catch {
      // ignore
    }
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_indicators', JSON.stringify(indicators));
    } catch {
      // ignore
    }
  }, [indicators]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_utc_offset', utcOffsetHours.toString());
    } catch {
      // ignore
    }
  }, [utcOffsetHours]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_shortcut_symbols', JSON.stringify(shortcutSymbols));
    } catch {
      // ignore
    }
  }, [shortcutSymbols]);

  const handleAddShortcutSymbol = (sym: string) => {
    if (!shortcutSymbols.includes(sym)) {
      const updated = [...shortcutSymbols, sym];
      setShortcutSymbols(updated);
      forceSyncAllData({ shortcutSymbols: updated });
    }
  };

  const handleRemoveShortcutSymbol = (sym: string) => {
    const updated = shortcutSymbols.filter((s) => s !== sym);
    setShortcutSymbols(updated);
    forceSyncAllData({ shortcutSymbols: updated });
  };

  // Modal context override for specific tiles
  const [aiModalTarget, setAiModalTarget] = useState<{
    asset: Asset;
    candles: Candle[];
    timeframe: Timeframe;
  } | null>(null);

  const [riskCalcSetup, setRiskCalcSetup] = useState<{
    asset?: Asset;
    timeframe?: Timeframe;
    entry?: number;
    sl?: number;
    tp?: number;
    direction?: 'BUY' | 'SELL';
  }>({});

  const assetsRef = useRef<Asset[]>(assets);
  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [liveMacroEvents, setLiveMacroEvents] = useState<EconomicCalendarEvent[]>([]);

  // Fetch live Forex Factory events for Decision Engine confluence
  const loadLiveMacroSummary = useCallback(async (forceRefresh = false) => {
    try {
      const result = await fetchForexFactoryEvents(forceRefresh);
      if (result && Array.isArray(result.events) && result.events.length > 0) {
        const mapped: EconomicCalendarEvent[] = result.events
          .filter((e) => e.impact === 'FORT' || e.impact === 'MOYEN')
          .slice(0, 10)
          .map((e) => ({
            id: e.id,
            date: e.dateDisplay || e.date,
            rawDate: e.date,
            time: `${e.time} UTC`,
            rawTimeUtc: e.time,
            country: e.country,
            event: e.event,
            impact: e.impact,
            forecast: e.forecast,
            actual: e.actual,
            previous: e.previous,
            bias: e.bias,
          }));
        setLiveMacroEvents(mapped);
      }
    } catch {
      // keep existing live macro summary
    }
  }, []);

  // Refresh ALL live market quotes (Crypto via Binance + Indices/Forex/Stocks/Commodities via Public Yahoo Quotes)
  const refreshAllMarketQuotes = useCallback(async (forceRefresh = false) => {
    const currentList = assetsRef.current;
    const nonBinanceSymbols: string[] = [];
    currentList.forEach((a) => {
      if (!toBinancePair(a.symbol, a.category)) {
        nonBinanceSymbols.push(a.symbol);
      }
    });

    const [tickerMap, publicQuoteMap] = await Promise.all([
      fetchBinance24hTickers().catch(() => null),
      nonBinanceSymbols.length > 0
        ? fetchPublicQuotes(nonBinanceSymbols, forceRefresh).catch(() => ({}))
        : Promise.resolve({}),
    ]);

    setAssets((prevList) =>
      prevList.map((asset) => {
        const binanceKey = toBinancePair(asset.symbol, asset.category);
        if (binanceKey && tickerMap && tickerMap[binanceKey]) {
          const data = tickerMap[binanceKey];
          return {
            ...asset,
            price: data.price,
            change24h: data.change24h,
            change24hAmount: data.change24hAmount,
            high24h: data.high24h,
            low24h: data.low24h,
            volume24h: data.volume24h,
          };
        }
        const pq = (publicQuoteMap as Record<string, any>)[asset.symbol];
        if (pq && pq.price > 0) {
          return {
            ...asset,
            price: pq.price,
            change24h: pq.change24h,
            change24hAmount: pq.change24hAmount,
            high24h: pq.high24h || asset.high24h,
            low24h: pq.low24h || asset.low24h,
            volume24h: pq.volume24h || asset.volume24h,
          };
        }
        return asset;
      })
    );

    setActiveAsset((prev) => {
      const binanceKey = toBinancePair(prev.symbol, prev.category);
      if (binanceKey && tickerMap && tickerMap[binanceKey]) {
        const data = tickerMap[binanceKey];
        return {
          ...prev,
          price: data.price,
          change24h: data.change24h,
          change24hAmount: data.change24hAmount,
          high24h: data.high24h,
          low24h: data.low24h,
          volume24h: data.volume24h,
        };
      }
      const pq = (publicQuoteMap as Record<string, any>)[prev.symbol];
      if (pq && pq.price > 0) {
        return {
          ...prev,
          price: pq.price,
          change24h: pq.change24h,
          change24hAmount: pq.change24hAmount,
          high24h: pq.high24h || prev.high24h,
          low24h: pq.low24h || prev.low24h,
          volume24h: pq.volume24h || prev.volume24h,
        };
      }
      return prev;
    });
  }, []);

  // Periodic live ticker refresh on app open and continuous polling
  useEffect(() => {
    refreshAllMarketQuotes(true);
    loadLiveMacroSummary(false);

    const fastBinanceInterval = setInterval(async () => {
      const tickerMap = await fetchBinance24hTickers().catch(() => null);
      if (!tickerMap) return;
      setAssets((prevList) =>
        prevList.map((asset) => {
          const binanceKey = toBinancePair(asset.symbol, asset.category);
          if (binanceKey && tickerMap[binanceKey]) {
            const data = tickerMap[binanceKey];
            return {
              ...asset,
              price: data.price,
              change24h: data.change24h,
              change24hAmount: data.change24hAmount,
              high24h: data.high24h,
              low24h: data.low24h,
              volume24h: data.volume24h,
            };
          }
          return asset;
        })
      );
    }, 5000);

    const publicQuotesInterval = setInterval(() => {
      refreshAllMarketQuotes(false);
    }, 15000);

    const macroInterval = setInterval(() => {
      loadLiveMacroSummary(false);
    }, 300000);

    return () => {
      clearInterval(fastBinanceInterval);
      clearInterval(publicQuotesInterval);
      clearInterval(macroInterval);
    };
  }, [refreshAllMarketQuotes, loadLiveMacroSummary]);

  // Global manual + app-open/focus refresh coordinator
  const lastFocusRefreshRef = useRef<number>(Date.now());
  const handleRefreshAll = useCallback(async () => {
    setIsRefreshingAll(true);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((reg) => reg.update().catch(() => {}));
        }).catch(() => {});
      }

      window.dispatchEvent(new CustomEvent('app_force_refresh'));
      await Promise.allSettled([
        refreshAllMarketQuotes(true),
        loadLiveMacroSummary(true),
        currentUser?.uid ? handleManualUserSync() : Promise.resolve(),
      ]);
    } finally {
      setTimeout(() => setIsRefreshingAll(false), 450);
    }
  }, [refreshAllMarketQuotes, loadLiveMacroSummary, currentUser?.uid, handleManualUserSync]);

  // Auto-update whenever the user opens/returns to or focuses the app (throttled >= 10s)
  useEffect(() => {
    const triggerLifecycleRefresh = () => {
      const now = Date.now();
      if (now - lastFocusRefreshRef.current < 10_000) return;
      lastFocusRefreshRef.current = now;
      handleRefreshAll();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerLifecycleRefresh();
      }
    };

    window.addEventListener('focus', triggerLifecycleRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', triggerLifecycleRefresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleRefreshAll]);

  // Fetch real candle history with automatic multi-provider failover
  useEffect(() => {
    let isCancelled = false;

    async function loadCandles(forceRefresh = false) {
      const result = await fetchUnifiedCandles(
        activeAsset.symbol,
        timeframe,
        activeAsset.price,
        activeAsset.decimals,
        feedSource,
        forceRefresh
      );

      if (!isCancelled && result) {
        setCandles(result.candles);
        setActiveProvider(result.provider);

        if (result.candles.length > 0) {
          const lastPrice = result.candles[result.candles.length - 1].close;
          if (lastPrice && lastPrice > 0 && Math.abs(lastPrice - activeAsset.price) > 0.0001) {
            setActiveAsset((prev) => ({
              ...prev,
              price: lastPrice,
              high24h: Math.max(prev.high24h, lastPrice),
              low24h: Math.min(prev.low24h, lastPrice),
            }));
          }
        }
      }
    }

    loadCandles(true);

    const handleSyncEvent = () => {
      if (!isCancelled) loadCandles(true);
    };

    window.addEventListener('api_keys_updated', handleSyncEvent);
    window.addEventListener('api_key_rate_limited', handleSyncEvent);
    window.addEventListener('app_force_refresh', handleSyncEvent);

    return () => {
      isCancelled = true;
      window.removeEventListener('api_keys_updated', handleSyncEvent);
      window.removeEventListener('api_key_rate_limited', handleSyncEvent);
      window.removeEventListener('app_force_refresh', handleSyncEvent);
    };
  }, [activeAsset.symbol, timeframe, feedSource]);

  // Real-time Live Stream Engine (WebSocket for Binance-supported Crypto/Gold + Real-Time Market Poll for Stocks/Forex/Indices)
  useEffect(() => {
    const isBinanceStreamable = Boolean(toBinancePair(activeAsset.symbol, activeAsset.category));

    if (isBinanceStreamable) {
      const unsubscribe = connectBinanceStream(activeAsset.symbol, timeframe, (liveCandle, livePrice) => {
        setCandles((prevCandles) => {
          if (prevCandles.length === 0) return [liveCandle];
          const lastIndex = prevCandles.length - 1;
          const lastCandle = prevCandles[lastIndex];

          if (liveCandle.time === lastCandle.time) {
            const updated = [...prevCandles];
            updated[lastIndex] = {
              ...lastCandle,
              close: livePrice,
              high: Math.max(lastCandle.high, livePrice),
              low: Math.min(lastCandle.low, livePrice),
              volume: liveCandle.volume,
            };
            return updated;
          } else if (liveCandle.time > lastCandle.time) {
            return [...prevCandles.slice(1), liveCandle];
          }
          return prevCandles;
        });

        setActiveAsset((prev) => ({
          ...prev,
          price: livePrice,
          high24h: Math.max(prev.high24h, livePrice),
          low24h: Math.min(prev.low24h, livePrice),
        }));

        setAssets((prevList) =>
          prevList.map((a) =>
            a.symbol === activeAsset.symbol
              ? {
                  ...a,
                  price: livePrice,
                  high24h: Math.max(a.high24h, livePrice),
                  low24h: Math.min(a.low24h, livePrice),
                }
              : a
          )
        );
      });

      return () => unsubscribe();
    } else {
      const timer = setInterval(async () => {
        try {
          const res = await fetchUnifiedCandles(activeAsset.symbol, timeframe, activeAsset.price, activeAsset.decimals, feedSource, true);
          if (res.candles && res.candles.length > 0) {
            const latestCandle = res.candles[res.candles.length - 1];
            const livePrice = latestCandle.close;

            setActiveAsset((prev) => ({
              ...prev,
              price: livePrice,
              high24h: Math.max(prev.high24h, livePrice),
              low24h: Math.min(prev.low24h, livePrice),
            }));

            setAssets((prevList) =>
              prevList.map((a) =>
                a.symbol === activeAsset.symbol
                  ? {
                      ...a,
                      price: livePrice,
                      high24h: Math.max(a.high24h, livePrice),
                      low24h: Math.min(a.low24h, livePrice),
                    }
                  : a
              )
            );

            setCandles((prevCandles) => {
              if (prevCandles.length === 0) return res.candles;
              const lastCandle = prevCandles[prevCandles.length - 1];
              if (latestCandle.time === lastCandle.time) {
                const updated = [...prevCandles];
                updated[updated.length - 1] = latestCandle;
                return updated;
              } else if (latestCandle.time > lastCandle.time) {
                return [...prevCandles.slice(1), latestCandle];
              }
              return prevCandles;
            });
          }
        } catch {
          // Keep current real candles
        }
      }, 5000);

      return () => clearInterval(timer);
    }
  }, [activeAsset.symbol, activeAsset.category, activeAsset.decimals, timeframe, feedSource]);

  const handleUpdateAssetPrice = (symbol: string, newPrice: number) => {
    setAssets((prevList) =>
      prevList.map((a) =>
        a.symbol === symbol
          ? {
              ...a,
              price: newPrice,
              high24h: Math.max(a.high24h, newPrice),
              low24h: Math.min(a.low24h, newPrice),
            }
          : a
      )
    );
    if (activeAsset.symbol === symbol) {
      setActiveAsset((prev) => ({
        ...prev,
        price: newPrice,
        high24h: Math.max(prev.high24h, newPrice),
        low24h: Math.min(prev.low24h, newPrice),
      }));
    }
  };

  // Evaluate Decision Engine with live assets & live Forex Factory macro calendar
  const decisionScore = evaluateMarketDecision(candles, activeAsset, assets, liveMacroEvents);

  const handleAddCustomAsset = (newAsset: Asset) => {
    let updatedAssets = assets;
    if (!assets.some((a) => a.symbol === newAsset.symbol)) {
      updatedAssets = [newAsset, ...assets];
      setAssets(updatedAssets);
    }
    setActiveAsset(newAsset);

    let updatedShortcuts = shortcutSymbols;
    if (!shortcutSymbols.includes(newAsset.symbol)) {
      updatedShortcuts = [...shortcutSymbols, newAsset.symbol];
      setShortcutSymbols(updatedShortcuts);
    }

    forceSyncAllData({
      customAssets: updatedAssets,
      shortcutSymbols: updatedShortcuts,
      activeAssetSymbol: newAsset.symbol,
    }, true);
  };

  const handleDeleteAsset = (symbol: string) => {
    if (assets.length <= 1) return;
    const updatedAssets = assets.filter((a) => a.symbol !== symbol);
    setAssets(updatedAssets);

    const updatedShortcuts = shortcutSymbols.filter((s) => s !== symbol);
    setShortcutSymbols(updatedShortcuts);

    let nextActive = activeAsset;
    if (activeAsset.symbol === symbol) {
      nextActive = updatedAssets[0];
      setActiveAsset(nextActive);
    }

    forceSyncAllData({
      customAssets: updatedAssets,
      shortcutSymbols: updatedShortcuts,
      activeAssetSymbol: nextActive.symbol,
    }, true);
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#030712] text-slate-100 font-sans flex flex-col selection:bg-cyan-500 selection:text-slate-950 relative overflow-x-clip cyber-grid">
      {/* Ambient background light gradients for visual depth */}
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-cyan-600/10 rounded-full blur-[120px] pointer-events-none -z-10 animate-pulse-glow" />
      <div className="fixed top-1/3 right-1/4 w-[30rem] h-[30rem] bg-indigo-600/10 rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="fixed bottom-0 left-1/3 w-[28rem] h-[28rem] bg-emerald-600/10 rounded-full blur-[130px] pointer-events-none -z-10" />

      {/* Navigation Header */}
      <Header
        assets={assets}
        activeAsset={activeAsset}
        onSelectAsset={setActiveAsset}
        onAddCustomAsset={handleAddCustomAsset}
        onDeleteAsset={handleDeleteAsset}
        timeframe={timeframe}
        onChangeTimeframe={setTimeframe}
        isSimulating={false}
        onToggleSimulation={() => {}}
        simSpeed={1}
        onChangeSimSpeed={() => {}}
        feedSource={feedSource}
        onChangeFeedSource={setFeedSource}
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onSyncUserData={handleManualUserSync}
        currentUser={currentUser}
        lastSyncedAt={lastSyncedAt}
        syncStatus={syncStatus}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        utcOffsetHours={utcOffsetHours}
        onChangeUtcOffsetHours={setUtcOffsetHours}
        shortcutSymbols={shortcutSymbols}
        onAddShortcutSymbol={handleAddShortcutSymbol}
        onRemoveShortcutSymbol={handleRemoveShortcutSymbol}
        onRefreshAll={handleRefreshAll}
        isRefreshingAll={isRefreshingAll}
        onOpenDriveBackup={() => setIsDriveModalOpen(true)}
        driveConnected={driveConnected}
        driveStatus={driveStatus}
        driveLastBackupAt={driveLastBackupAt}
      />

      {/* Main Container */}
      <main className="flex-1 p-2.5 sm:p-4 md:p-6 pb-20 md:pb-6 max-w-[1700px] w-full mx-auto space-y-3 sm:space-y-4 min-w-0">
        {activeTab === 'chart' && (
          <div className="w-full space-y-3 sm:space-y-4 min-w-0">
            {/* Real-time Search & Favorites Bar with Live Stream & Decision Factors Sync */}
            <AssetSearchAndFavoritesBar
              assets={assets}
              activeAsset={activeAsset}
              onSelectAsset={setActiveAsset}
              onAddCustomAsset={handleAddCustomAsset}
              favoriteSymbols={shortcutSymbols}
              onAddFavorite={handleAddShortcutSymbol}
              onRemoveFavorite={handleRemoveShortcutSymbol}
              activeProvider={activeProvider}
              feedSource={feedSource}
            />

            {/* Algorithmic Decision Engine & Quantitative Signals */}
            <DecisionEngineCard
              decision={decisionScore}
              asset={activeAsset}
              candles={candles}
              utcOffsetHours={utcOffsetHours}
              onRefresh={() => {
                handleRefreshAll();
              }}
            />

            {/* Market Sessions & Peak Volatility Hours */}
            <MarketSessionsCard
              utcOffsetHours={utcOffsetHours}
              onChangeUtcOffsetHours={setUtcOffsetHours}
            />

            {/* Pensée de Riche & Mindset du Jour */}
            <DailyWealthMindsetCard />

            {/* Les Bases pour les Nuls (CPI = Inflation, Taux, USD, XAU, S&P 500) */}
            <MacroBasicsForDummiesCard />
          </div>
        )}

        {activeTab === 'macro' && (
          <EconomicDataSection
            activeAsset={activeAsset}
            utcOffsetHours={utcOffsetHours}
            onChangeUtcOffsetHours={setUtcOffsetHours}
            viewMode={macroViewMode}
            onChangeViewMode={setMacroViewMode}
            selectedImpacts={macroImpacts}
            onChangeSelectedImpacts={setMacroImpacts}
            selectedCurrencies={macroCurrencies}
            onChangeSelectedCurrencies={setMacroCurrencies}
            selectedMonthValue={macroSelectedMonth}
            onChangeSelectedMonthValue={setMacroSelectedMonth}
          />
        )}

        {activeTab === 'news' && (
          <NewsFeedSection
            utcOffsetHours={utcOffsetHours}
            onChangeUtcOffsetHours={setUtcOffsetHours}
            selectedTickers={newsTickers}
            onUpdateSelectedTickers={setNewsTickers}
            newsSource={newsSource}
            onUpdateNewsSource={setNewsSource}
          />
        )}

        {activeTab === 'journal' && (
          <TradingJournalSection
            entries={journalEntries}
            onAddEntry={handleAddJournalEntry}
            onImportEntries={handleImportJournalEntries}
            onUpdateEntry={handleUpdateJournalEntry}
            onDeleteEntry={handleDeleteJournalEntry}
            activeSymbol={activeAsset?.symbol}
            viewMode={journalViewMode}
            onChangeViewMode={setJournalViewMode}
            periodFilter={journalPeriodFilter}
            onChangePeriodFilter={setJournalPeriodFilter}
            filterStatus={journalFilterStatus}
            onChangeFilterStatus={setJournalFilterStatus}
            selectedMonthYear={journalSelectedMonth}
            onChangeSelectedMonthYear={setJournalSelectedMonth}
          />
        )}

        {activeTab === 'portfolio' && (
          <StockPortfolioSection
            portfolio={portfolioStocks}
            onAddStock={handleAddStock}
            onUpdateStock={handleUpdateStock}
            onDeleteStock={handleDeleteStock}
            currentUser={currentUser}
            lastSyncedAt={lastSyncedAt}
            syncStatus={syncStatus}
            onSyncUserData={handleManualUserSync}
            onOpenAuthModal={() => setIsAuthModalOpen(true)}
            onResetDefaultPortfolio={() => setPortfolioStocks(DEFAULT_PORTFOLIO_STOCKS)}
            displayCurrency={portfolioDisplayCurrency}
            onChangeDisplayCurrency={setPortfolioDisplayCurrency}
            typeFilter={portfolioTypeFilter}
            onChangeTypeFilter={setPortfolioTypeFilter}
          />
        )}

        {activeTab === 'fiscal' && (
          <TaxOptimizationSection
            activeTab={taxActiveSubTab}
            onChangeActiveTab={setTaxActiveSubTab}
            checkedItems={taxChecklist}
            onToggleChecklist={handleToggleTaxChecklist}
            assetValue={taxAssetValue}
            onChangeAssetValue={setTaxAssetValue}
            cashNeeded={taxCashNeeded}
            onChangeCashNeeded={setTaxCashNeeded}
            holdInitialCapital={taxHoldInitialCapital}
            onChangeHoldInitialCapital={setTaxHoldInitialCapital}
          />
        )}
      </main>

      {/* Cloud & User Sync Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentUser={currentUser}
        lastSyncedAt={lastSyncedAt}
        syncStatus={syncStatus}
        syncError={syncError}
        onSyncNow={async () => {
          await handleManualUserSync();
        }}
        onBeforeSignOut={flushCurrentUserData}
        onOpenDriveBackup={() => setIsDriveModalOpen(true)}
        driveConnected={driveConnected}
        driveLastBackupAt={driveLastBackupAt}
      />

      {/* Google Drive Auto-Backup & Restore Modal */}
      <GoogleDriveBackupModal
        isOpen={isDriveModalOpen}
        onClose={() => setIsDriveModalOpen(false)}
        isConnected={driveConnected}
        autoBackupEnabled={driveAutoBackup}
        onToggleAutoBackup={handleToggleDriveAutoBackup}
        driveStatus={driveStatus}
        driveError={driveError}
        lastBackupAt={driveLastBackupAt}
        lastBackupEmail={driveLastBackupEmail}
        fileInfo={driveFileInfo}
        currentCounts={currentBackupCounts}
        onConnect={handleConnectDrive}
        onBackupNow={handleBackupToDriveNow}
        onRestoreNow={handleRestoreFromDrive}
        onDeleteBackup={handleDeleteDriveBackup}
        onDisconnect={handleDisconnectDrive}
      />
      <OfflineIndicator />
    </div>
  );
}
