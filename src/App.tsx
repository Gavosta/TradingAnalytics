import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense, lazy } from 'react';
import {
  Asset,
  Candle,
  EconomicCalendarEvent,
  TechnicalIndicatorsConfig,
  Timeframe,
  TradingJournalEntry,
  TradeScenario,
  StockPortfolioItem,
  NewsItem,
  FearGreedLiveData,
} from './types';
import { INITIAL_ASSETS } from './utils/marketData';
import { evaluateMarketDecision } from './utils/technicalIndicators';
import { Header } from './components/Header';
import { DecisionEngineCard } from './components/DecisionEngineCard';
import { AssetPriceChartCard } from './components/AssetPriceChartCard';
import type { MacroEvent } from './components/EconomicDataSection';
import { AssetSearchAndFavoritesBar } from './components/AssetSearchAndFavoritesBar';
import {
  checkExactAlarmPermission,
  checkNotificationPermission,
  ensureNotificationChannels,
  loadNotificationPrefs,
  NotificationPrefs,
  notifyFavoriteNews,
  requestExactAlarmPermission,
  requestNotificationPermission,
  sanitizeNewsSources,
  saveNotificationPrefs,
  sendPriceAlertNotification,
  sendTestNotification,
  syncBackgroundNewsConfig,
  syncMacroNotifications,
} from './services/notificationsService';
import {
  evaluateTriggeredAlerts,
  loadPriceAlerts,
  PriceAlertCondition,
  PriceAlertRule,
  savePriceAlerts,
} from './utils/priceAlerts';
import { TrendingUp, TrendingDown, Activity, Globe, Zap } from 'lucide-react';

// Retry dynamic imports once on transient dev/network glitches, and reload once if a chunk hash went stale
function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  key: string
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const reloadFlag = `lazy_retry_reloaded_${key}`;
    try {
      const mod = await factory();
      try {
        sessionStorage.removeItem(reloadFlag);
      } catch {
        // ignore storage restrictions
      }
      return mod;
    } catch (err) {
      // One quick retry for transient network hiccups
      try {
        await new Promise((r) => setTimeout(r, 250));
        const mod = await factory();
        try {
          sessionStorage.removeItem(reloadFlag);
        } catch {
          // ignore
        }
        return mod;
      } catch (retryErr) {
        const msg = String((retryErr as Error)?.message || err || '');
        const isChunkErr =
          msg.includes('Failed to fetch dynamically imported module') ||
          msg.includes('Importing a module script failed') ||
          msg.includes('Loading chunk') ||
          msg.includes('ChunkLoadError');
        if (isChunkErr && typeof window !== 'undefined') {
          let alreadyReloaded = false;
          try {
            alreadyReloaded = sessionStorage.getItem(reloadFlag) === '1';
          } catch {
            alreadyReloaded = true;
          }
          if (!alreadyReloaded) {
            try {
              sessionStorage.setItem(reloadFlag, '1');
            } catch {
              // ignore
            }
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        }
        throw retryErr;
      }
    }
  });
}

// Code-split heavy tabs and optional tool modals so the initial mobile bundle stays lean
const TradingJournalSection = lazyWithRetry(
  () => import('./components/TradingJournalSection').then((m) => ({ default: m.TradingJournalSection })),
  'journal'
);
const StockPortfolioSection = lazyWithRetry(
  () => import('./components/StockPortfolioSection').then((m) => ({ default: m.StockPortfolioSection })),
  'portfolio'
);
const EconomicDataSection = lazyWithRetry(
  () => import('./components/EconomicDataSection').then((m) => ({ default: m.EconomicDataSection })),
  'macro'
);
const NewsFeedSection = lazyWithRetry(
  () => import('./components/NewsFeedSection').then((m) => ({ default: m.NewsFeedSection })),
  'news'
);
const TaxOptimizationSection = lazyWithRetry(
  () => import('./components/TaxOptimizationSection').then((m) => ({ default: m.TaxOptimizationSection })),
  'tax'
);
const MacroBasicsForDummiesCard = lazyWithRetry(
  () => import('./components/MacroBasicsForDummiesCard').then((m) => ({ default: m.MacroBasicsForDummiesCard })),
  'macro_basics'
);
const GoogleDriveBackupModal = lazyWithRetry(
  () => import('./components/GoogleDriveBackupModal').then((m) => ({ default: m.GoogleDriveBackupModal })),
  'drive_modal'
);
const NotificationsModal = lazyWithRetry(
  () => import('./components/NotificationsModal').then((m) => ({ default: m.NotificationsModal })),
  'notif_modal'
);
const AppUpdateModal = lazyWithRetry(
  () => import('./components/AppUpdateModal').then((m) => ({ default: m.AppUpdateModal })),
  'update_modal'
);
const DailyWealthMindsetModal = lazyWithRetry(
  () => import('./components/DailyWealthMindsetCard').then((m) => ({ default: m.DailyWealthMindsetModal })),
  'mindset_modal'
);

const getTodayDateKey = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const TabLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-16">
    <div className="w-7 h-7 rounded-full border-2 border-cyan-500/25 border-t-cyan-400 animate-spin" />
  </div>
);
import { fetchUnifiedCandles, fetchPublicQuotes, FeedSourceType } from './services/unifiedMarketData';
import {
  fetchBinance24hTickers,
  connectBinanceStream,
  toBinancePair,
} from './services/realtimeMarket';
import { fetchForexFactoryEvents } from './services/forexFactoryService';
import { fetchForexFactoryNews } from './services/forexFactoryNewsService';
import { User } from './services/firebase';
import { UserSavedData, SyncResult, mergeDriveData } from './services/userPersistence';
import type { DriveSyncState } from './components/GoogleDriveBackupModal';
import { GoogleDriveGate, GoogleDriveLoadingScreen } from './components/GoogleDriveGate';
import {
  backupToGoogleDrive,
  clearDriveAccessToken,
  computeBackupCounts,
  connectGoogleDrive,
  deleteDriveBackupFile,
  DriveAuthError,
  DriveBackupFileInfo,
  hasMeaningfulWorkspaceData,
  initPersistentDriveAuth,
  loadFromGoogleDrive,
  loadRememberedGoogleAccount,
  RememberedGoogleAccount,
  restoreFromGoogleDrive,
  signOutGoogleDrive,
  silentRefreshDriveToken,
} from './services/googleDriveBackup';
import {
  clearLocalWorkspaceSnapshot,
  LOCAL_CACHE_UID,
  loadLocalWorkspaceSnapshot,
  saveLocalWorkspaceSnapshot,
} from './services/localWorkspaceCache';
import { useLanguage } from './context/LanguageContext';
import { OfflineIndicator } from './components/PWAInstallButton';
import { getApiUrl } from './utils/apiConfig';
import {
  fetchNativeEconomicCalendar,
  fetchNativeNews,
  shouldUseNativeDirectFeeds,
} from './services/nativeApiFallback';
import {
  checkForGitHubUpdate,
  isElectronWindows,
  isNativeAndroid,
  UpdateCheckResult,
} from './services/appUpdaterService';

const DEFAULT_SHORTCUT_SYMBOLS = [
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

const DEFAULT_INDICATORS: TechnicalIndicatorsConfig = {
  rsi: { enabled: true, period: 14, overbought: 70, oversold: 30 },
  ema: { enabled: true, showEma20: true, showEma50: true, showEma200: true },
  stochastic: { enabled: false, kPeriod: 14, dPeriod: 3 },
  supportResistance: { enabled: true },
  volume: { enabled: true },
};

const LOCAL_MODE_PREF_KEY = 'trading_app_local_mode_v1';

const DEFAULT_JOURNAL_ENTRIES: TradingJournalEntry[] = [];

const DEFAULT_PORTFOLIO_STOCKS: StockPortfolioItem[] = [];

export default function App() {
  const { language, setLanguage } = useLanguage();
  const dedupeAssets = (list: Asset[]) => Array.from(new Map(list.map((a) => [a.symbol, a])).values());

  const [assets, setAssets] = useState<Asset[]>(() => dedupeAssets(INITIAL_ASSETS));
  const [activeAsset, setActiveAsset] = useState<Asset>(INITIAL_ASSETS[0]);
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');

  const [candles, setCandles] = useState<Candle[]>([]);
  const [activeProvider, setActiveProvider] = useState<string>('Unified Stream');

  // Real-time feed source selection (TradingView vs Binance vs MultiExchange)
  const [feedSource, setFeedSource] = useState<FeedSourceType>('multiexchange');

  // Indicators state for Algorithmic Decision Engine
  const [indicators, setIndicators] = useState<TechnicalIndicatorsConfig>(DEFAULT_INDICATORS);

  // UI Tabs & Modals
  const [activeTab, setActiveTab] = useState<'chart' | 'news' | 'macro' | 'journal' | 'portfolio' | 'fiscal' | 'basics'>('chart');
  const [isDriveModalOpen, setIsDriveModalOpen] = useState<boolean>(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState<boolean>(false);
  const [isMindsetModalOpen, setIsMindsetModalOpen] = useState<boolean>(false);
  const [liveFearGreed, setLiveFearGreed] = useState<FearGreedLiveData | null>(null);
  const [todayDateKey, setTodayDateKey] = useState<string>(() => getTodayDateKey());
  const [seenMindsetDate, setSeenMindsetDate] = useState<string>(() => {
    try {
      return localStorage.getItem('trading_app_mindset_seen_date_v1') || '';
    } catch {
      return '';
    }
  });
  const hasUnreadDailyMindset = seenMindsetDate !== todayDateKey;

  useEffect(() => {
    const syncDayKey = () => {
      const nextKey = getTodayDateKey();
      setTodayDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };
    const interval = window.setInterval(syncDayKey, 60_000);
    window.addEventListener('focus', syncDayKey);
    document.addEventListener('visibilitychange', syncDayKey);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncDayKey);
      document.removeEventListener('visibilitychange', syncDayKey);
    };
  }, []);

  const handleOpenDailyMindset = useCallback(() => {
    const currentKey = getTodayDateKey();
    setTodayDateKey(currentKey);
    setSeenMindsetDate(currentKey);
    try {
      localStorage.setItem('trading_app_mindset_seen_date_v1', currentKey);
    } catch {
      // ignore storage errors
    }
    setIsMindsetModalOpen(true);
  }, []);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState<boolean>(false);

  const handleCheckForAppUpdate = useCallback(async (respectThrottle = false) => {
    setIsCheckingUpdate(true);
    try {
      const result = await checkForGitHubUpdate({ respectThrottle });
      if (result) {
        setUpdateInfo(result);
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  // Auto-check GitHub Releases silently on Android and Windows Desktop startup (throttled every 15 min)
  useEffect(() => {
    if (!isNativeAndroid() && !isElectronWindows()) return;
    const timer = setTimeout(() => {
      handleCheckForAppUpdate(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, [handleCheckForAppUpdate]);

  const handleOpenUpdateModal = useCallback(() => {
    setIsUpdateModalOpen(true);
    handleCheckForAppUpdate(false);
  }, [handleCheckForAppUpdate]);

  // Google Drive Auth Gate & Primary Database state (in-memory token managed in googleDriveBackup.ts)
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isLoadingDriveData, setIsLoadingDriveData] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [rememberedAccount, setRememberedAccount] = useState<RememberedGoogleAccount | null>(() =>
    loadRememberedGoogleAccount()
  );

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'local' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastSavedDataRef = useRef<string>('');
  const isDriveDataLoadedRef = useRef<boolean>(false);

  // Google Drive Automatic & Manual Backup state (in-memory token managed in googleDriveBackup.ts)
  const [driveConnected, setDriveConnected] = useState<boolean>(false);
  const [driveAutoBackup, setDriveAutoBackup] = useState<boolean>(true);
  const [driveStatus, setDriveStatus] = useState<DriveSyncState>('idle');
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveLastBackupAt, setDriveLastBackupAt] = useState<Date | null>(null);
  const [driveFileInfo, setDriveFileInfo] = useState<DriveBackupFileInfo | null>(null);
  const lastDriveSerializedRef = useRef<string>('');
  const driveHasRealDataRef = useRef<boolean>(false);
  const driveAutoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tombstone IDs for cross-device deletion synchronization (persisted in Google Drive)
  const [deletedJournalIds, setDeletedJournalIds] = useState<string[]>([]);
  const [deletedPortfolioIds, setDeletedPortfolioIds] = useState<string[]>([]);

  // Trading Journal state (loaded exclusively from Google Drive)
  const [journalEntries, setJournalEntries] = useState<TradingJournalEntry[]>(DEFAULT_JOURNAL_ENTRIES);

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

  // Stock Portfolio state (loaded exclusively from Google Drive)
  const [portfolioStocks, setPortfolioStocks] = useState<StockPortfolioItem[]>(DEFAULT_PORTFOLIO_STOCKS);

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

  // News Feed preferences state (persisted in Google Drive)
  const [newsSource, setNewsSource] = useState<'forexfactory' | 'yahoo' | 'all'>('all');
  const [newsTickers, setNewsTickers] = useState<string[]>(['BTC', 'AAPL', 'NVDA', 'NAS100']);

  // Shortcut symbols state (persisted in Google Drive)
  const [shortcutSymbols, setShortcutSymbols] = useState<string[]>(DEFAULT_SHORTCUT_SYMBOLS);

  // Macro Calendar user preferences state (persisted in Google Drive)
  const [macroViewMode, setMacroViewMode] = useState<'grid' | 'list' | 'today'>('grid');
  const [macroImpacts, setMacroImpacts] = useState<('FORT' | 'MOYEN' | 'FAIBLE')[]>(['FORT', 'MOYEN', 'FAIBLE']);
  const [macroCurrencies, setMacroCurrencies] = useState<string[]>(['ALL']);
  const currentYearMonth = new Date().toISOString().substring(0, 7);
  const [macroSelectedMonth, setMacroSelectedMonth] = useState<string>(currentYearMonth);

  // Journal user preferences state
  const [journalViewMode, setJournalViewMode] = useState<'LIST' | 'CALENDAR' | 'STATS'>('LIST');
  const [journalPeriodFilter, setJournalPeriodFilter] = useState<'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH'>('ALL');
  const [journalFilterStatus, setJournalFilterStatus] = useState<'ALL' | 'WIN' | 'LOSS' | 'OPEN'>('ALL');
  const [journalSelectedMonth, setJournalSelectedMonth] = useState<string>(currentYearMonth);

  // Portfolio user preferences state
  const [portfolioDisplayCurrency, setPortfolioDisplayCurrency] = useState<string>('USD');
  const [portfolioTypeFilter, setPortfolioTypeFilter] = useState<'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX'>('ALL');

  // Tax Optimization user preferences state (persisted in Google Drive)
  const [taxActiveSubTab, setTaxActiveSubTab] = useState<'strategies' | 'simulators' | 'profiles' | 'succession' | 'checklist'>('strategies');
  const [taxChecklist, setTaxChecklist] = useState<Record<string, boolean>>({});
  const [taxAssetValue, setTaxAssetValue] = useState<number>(500000);
  const [taxCashNeeded, setTaxCashNeeded] = useState<number>(100000);
  const [taxHoldInitialCapital, setTaxHoldInitialCapital] = useState<number>(100000);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());

  const handleToggleTaxChecklist = (id: string) => {
    setTaxChecklist((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Structural key of assets so live 3s/WebSocket price ticks NEVER trigger Google Drive writes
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
      notifPrefs,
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
      notifPrefs,
    ]
  );

  // Canonical serializer ignoring volatile asset prices so auto-save diff stays stable
  const serializeSyncPayload = useCallback((p: UserSavedData) => {
    const assetKey = Array.isArray(p.customAssets)
      ? p.customAssets.map((a) => `${a.symbol}:${a.name}:${a.category}:${a.decimals}`).join('|')
      : '';
    return JSON.stringify({ ...p, customAssets: assetKey, updatedAt: undefined, createdAt: undefined });
  }, []);

  // Handle Drive token expiry without ever kicking the signed-in user out of the app.
  // The user stays logged in with their cached workspace, and the Drive icon gently
  // indicates sync needs reconnection (or auto-recovers silently on Android/resume).
  const handleDriveAuthExpired = useCallback(() => {
    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
      driveAutoSaveTimerRef.current = null;
    }
    clearDriveAccessToken();
    setDriveConnected(false);
    setDriveStatus('expired');
    setSyncStatus('local');
    setDriveError(
      language === 'fr'
        ? 'Synchronisation Google Drive en pause. Appuyez pour rafraîchir la connexion.'
        : 'Google Drive sync paused. Tap to refresh connection.'
    );
  }, [language]);

  // Write payload directly to Google Drive (primary cloud database) and mirror to local IndexedDB cache
  const savePayloadToDrive = useCallback(
    async (payload: UserSavedData, serialized?: string, options?: { allowEmptyOverwrite?: boolean }): Promise<boolean> => {
      // Safety guard: never silently overwrite a non-empty Drive backup with empty fresh-install defaults
      const hasDeletions =
        (Array.isArray(payload.deletedJournalIds) && payload.deletedJournalIds.length > 0) ||
        (Array.isArray(payload.deletedPortfolioIds) && payload.deletedPortfolioIds.length > 0);
      if (
        !options?.allowEmptyOverwrite &&
        driveHasRealDataRef.current &&
        !hasDeletions &&
        !hasMeaningfulWorkspaceData(payload, DEFAULT_SHORTCUT_SYMBOLS)
      ) {
        return false;
      }

      const key = serialized ?? serializeSyncPayload(payload);
      const uid = currentUser?.uid || LOCAL_CACHE_UID;
      setDriveError(null);
      setSyncError(null);
      setDriveStatus('saving');
      setSyncStatus('syncing');
      void saveLocalWorkspaceSnapshot({
        uid,
        data: { ...payload, userId: uid, updatedAt: new Date().toISOString() },
        savedAt: new Date().toISOString(),
        driveFileId: driveFileInfo?.fileId,
        driveModifiedTime: driveLastBackupAt?.toISOString(),
        hasPendingLocalChanges: true,
      });
      try {
        const { fileInfo } = await backupToGoogleDrive(
          { ...payload, userId: uid },
          currentUser?.email
        );
        const now = new Date(fileInfo.modifiedTime || Date.now());
        lastSavedDataRef.current = key;
        lastDriveSerializedRef.current = key;
        if (hasMeaningfulWorkspaceData(payload, DEFAULT_SHORTCUT_SYMBOLS)) {
          driveHasRealDataRef.current = true;
        }
        setDriveFileInfo(fileInfo);
        setDriveLastBackupAt(now);
        setLastSyncedAt(now);
        setDriveStatus('saved');
        setSyncStatus('synced');
        void saveLocalWorkspaceSnapshot({
          uid,
          data: { ...payload, userId: uid, updatedAt: now.toISOString() },
          savedAt: now.toISOString(),
          driveFileId: fileInfo.fileId,
          driveModifiedTime: fileInfo.modifiedTime,
          hasPendingLocalChanges: false,
        });
        return true;
      } catch (err: any) {
        if (err instanceof DriveAuthError || err?.status === 401) {
          handleDriveAuthExpired();
          return false;
        }
        const msg = err?.message || 'Erreur lors de la sauvegarde Google Drive.';
        setDriveError(msg);
        setSyncError(msg);
        setDriveStatus('error');
        setSyncStatus('error');
        return false;
      }
    },
    [currentUser?.uid, currentUser?.email, driveFileInfo?.fileId, driveLastBackupAt, serializeSyncPayload, handleDriveAuthExpired]
  );

  // Explicit sync/flush helper triggered on add/edit/delete/import actions
  const forceSyncAllData = useCallback(
    (overrides?: Partial<UserSavedData>, immediate: boolean = true) => {
      const payload = buildSyncPayload(overrides);
      const serialized = serializeSyncPayload(payload);
      lastSavedDataRef.current = serialized;
      const cacheUid = currentUser?.uid || LOCAL_CACHE_UID;
      const savedAtIso = new Date().toISOString();

      void saveLocalWorkspaceSnapshot({
        uid: cacheUid,
        data: { ...payload, userId: cacheUid, updatedAt: savedAtIso },
        savedAt: savedAtIso,
        driveFileId: driveFileInfo?.fileId,
        driveModifiedTime: driveLastBackupAt?.toISOString(),
        hasPendingLocalChanges: !driveConnected,
      });

      if (!driveConnected) {
        setSyncStatus('local');
        return;
      }

      if (immediate) {
        if (driveAutoSaveTimerRef.current) {
          clearTimeout(driveAutoSaveTimerRef.current);
          driveAutoSaveTimerRef.current = null;
        }
        void savePayloadToDrive(payload, serialized);
      } else if (driveAutoBackup) {
        if (driveAutoSaveTimerRef.current) {
          clearTimeout(driveAutoSaveTimerRef.current);
        }
        driveAutoSaveTimerRef.current = setTimeout(() => {
          void savePayloadToDrive(payload, serialized);
        }, 1200);
      }
    },
    [currentUser?.uid, driveFileInfo?.fileId, driveLastBackupAt, driveConnected, driveAutoBackup, buildSyncPayload, serializeSyncPayload, savePayloadToDrive]
  );

  // Keep minimal UI language preference in localStorage solely for the sign-in screen
  useEffect(() => {
    try {
      localStorage.setItem('trading_app_language', language);
    } catch {
      // ignore
    }
  }, [language]);

  // Unified state hydration helper for Google Drive load & reload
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
        const mergedMap = new Map<string, Asset>();
        savedData.customAssets.forEach((a) => mergedMap.set(a.symbol, a));
        INITIAL_ASSETS.forEach((a) => {
          if (!mergedMap.has(a.symbol)) {
            mergedMap.set(a.symbol, a);
          }
        });
        restoredAssets = Array.from(mergedMap.values());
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

      if (Array.isArray(savedData.journalEntries)) {
        const filtered = savedData.journalEntries.filter((e) => !delJournalSet.has(e.id));
        if (isInitialLoad) {
          setJournalEntries(filtered);
        } else {
          setJournalEntries((prev) => (JSON.stringify(prev) !== JSON.stringify(filtered) ? filtered : prev));
        }
      }

      if (Array.isArray(savedData.portfolioStocks)) {
        const filtered = savedData.portfolioStocks.filter((s) => !delPortfolioSet.has(s.id));
        if (isInitialLoad) {
          setPortfolioStocks(filtered);
        } else {
          setPortfolioStocks((prev) => (JSON.stringify(prev) !== JSON.stringify(filtered) ? filtered : prev));
        }
      }

      if (Array.isArray(savedData.newsTickers)) setNewsTickers(savedData.newsTickers);
      if (savedData.newsSource) setNewsSource(savedData.newsSource as any);
      if (savedData.language && savedData.language !== language) setLanguage(savedData.language as any);
      if (savedData.timeframe) setTimeframe(savedData.timeframe as any);
      if (savedData.feedSource) setFeedSource(savedData.feedSource as any);
      if (savedData.indicators && typeof savedData.indicators === 'object') setIndicators(savedData.indicators);
      if (savedData.macroViewMode) setMacroViewMode('grid');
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
      if (savedData.notifPrefs && typeof savedData.notifPrefs === 'object') {
        const nextNotif: NotificationPrefs = {
          enabled: Boolean(savedData.notifPrefs.enabled),
          macroEnabled: savedData.notifPrefs.macroEnabled !== false,
          macroLeadMinutes: savedData.notifPrefs.macroLeadMinutes || 15,
          newsEnabled: savedData.notifPrefs.newsEnabled !== false,
          newsSources: sanitizeNewsSources(savedData.notifPrefs.newsSources),
        };
        setNotifPrefs(nextNotif);
        saveNotificationPrefs(nextNotif);
      }

      if (hasMeaningfulWorkspaceData(savedData, DEFAULT_SHORTCUT_SYMBOLS)) {
        driveHasRealDataRef.current = true;
      }

      const syncedSnapshot = buildSyncPayload({
        ...savedData,
        customAssets: restoredAssets,
      });
      const serialized = serializeSyncPayload(syncedSnapshot);
      lastSavedDataRef.current = serialized;
      lastDriveSerializedRef.current = serialized;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [buildSyncPayload, serializeSyncPayload, language, setLanguage]
  );

  // Reset all workspace data cleanly when signing out of Google Drive
  const resetWorkspaceState = useCallback(() => {
    setAssets(dedupeAssets(INITIAL_ASSETS));
    setActiveAsset(INITIAL_ASSETS[0]);
    setTimeframe('15m');
    setFeedSource('multiexchange');
    setIndicators(DEFAULT_INDICATORS);
    setActiveTab('chart');
    setJournalEntries(DEFAULT_JOURNAL_ENTRIES);
    setDeletedJournalIds([]);
    setPortfolioStocks(DEFAULT_PORTFOLIO_STOCKS);
    setDeletedPortfolioIds([]);
    setShortcutSymbols(DEFAULT_SHORTCUT_SYMBOLS);
    setNewsSource('all');
    setNewsTickers(['BTC', 'AAPL', 'NVDA', 'NAS100']);
    setMacroViewMode('grid');
    setMacroImpacts(['FORT', 'MOYEN', 'FAIBLE']);
    setMacroCurrencies(['ALL']);
    setMacroSelectedMonth(currentYearMonth);
    setJournalViewMode('LIST');
    setJournalPeriodFilter('ALL');
    setJournalFilterStatus('ALL');
    setJournalSelectedMonth(currentYearMonth);
    setPortfolioDisplayCurrency('USD');
    setPortfolioTypeFilter('ALL');
    setTaxActiveSubTab('strategies');
    setTaxChecklist({});
    setTaxAssetValue(500000);
    setTaxCashNeeded(100000);
    setTaxHoldInitialCapital(100000);
    setDriveFileInfo(null);
    setDriveLastBackupAt(null);
    setLastSyncedAt(null);
    lastSavedDataRef.current = '';
    lastDriveSerializedRef.current = '';
    driveHasRealDataRef.current = false;
    isDriveDataLoadedRef.current = false;
  }, [currentYearMonth]);

  // Keep latest callbacks in refs so the persistent auth listener stays subscribed cleanly
  const applyCloudDataRef = useRef(applyCloudDataToState);
  const buildSyncPayloadRef = useRef(buildSyncPayload);
  const serializeSyncPayloadRef = useRef(serializeSyncPayload);
  const handleDriveAuthExpiredRef = useRef(handleDriveAuthExpired);
  useEffect(() => {
    applyCloudDataRef.current = applyCloudDataToState;
    buildSyncPayloadRef.current = buildSyncPayload;
    serializeSyncPayloadRef.current = serializeSyncPayload;
    handleDriveAuthExpiredRef.current = handleDriveAuthExpired;
  }, [applyCloudDataToState, buildSyncPayload, serializeSyncPayload, handleDriveAuthExpired]);

  const reconcileAndSyncWithDrive = useCallback(async (uid: string, userEmail?: string | null) => {
    const [userCached, guestCached] = await Promise.all([
      loadLocalWorkspaceSnapshot(uid),
      loadLocalWorkspaceSnapshot(LOCAL_CACHE_UID),
    ]);

    const pendingUserData = userCached?.hasPendingLocalChanges && userCached?.data
      ? { ...userCached.data, updatedAt: userCached.data.updatedAt || userCached.savedAt }
      : null;

    const pendingGuestData =
      guestCached?.data &&
      (guestCached.hasPendingLocalChanges || hasMeaningfulWorkspaceData(guestCached.data, DEFAULT_SHORTCUT_SYMBOLS))
        ? { ...guestCached.data, updatedAt: guestCached.data.updatedAt || guestCached.savedAt }
        : null;

    let pendingLocalData: UserSavedData | null = null;
    if (pendingUserData && pendingGuestData) {
      pendingLocalData = mergeDriveData(uid, pendingUserData, pendingGuestData);
    } else {
      pendingLocalData = pendingUserData || pendingGuestData;
    }

    const { payload, fileInfo } = await loadFromGoogleDrive(DEFAULT_SHORTCUT_SYMBOLS);
    setDriveFileInfo(fileInfo);

    if (payload?.data) {
      if (pendingLocalData) {
        const merged = mergeDriveData(uid, payload.data, pendingLocalData);
        driveHasRealDataRef.current = hasMeaningfulWorkspaceData(merged, DEFAULT_SHORTCUT_SYMBOLS);
        applyCloudDataRef.current(merged, true);
        const saved = await backupToGoogleDrive({ ...merged, userId: uid }, userEmail);
        const syncedDate = new Date(saved.fileInfo.modifiedTime || saved.payload.backedUpAt || Date.now());
        setDriveFileInfo(saved.fileInfo);
        setDriveLastBackupAt(syncedDate);
        setLastSyncedAt(syncedDate);
        setDriveStatus('saved');
        setSyncStatus('synced');
        const syncedSerialized = serializeSyncPayloadRef.current(buildSyncPayloadRef.current({ ...merged, userId: uid }));
        lastSavedDataRef.current = syncedSerialized;
        lastDriveSerializedRef.current = syncedSerialized;
        await saveLocalWorkspaceSnapshot({
          uid,
          data: { ...merged, userId: uid, updatedAt: syncedDate.toISOString() },
          savedAt: syncedDate.toISOString(),
          driveFileId: saved.fileInfo.fileId,
          driveModifiedTime: saved.fileInfo.modifiedTime,
          hasPendingLocalChanges: false,
        });
        if (pendingGuestData) {
          await clearLocalWorkspaceSnapshot(LOCAL_CACHE_UID);
        }
      } else {
        driveHasRealDataRef.current = hasMeaningfulWorkspaceData(payload.data, DEFAULT_SHORTCUT_SYMBOLS);
        applyCloudDataRef.current(payload.data, true);
        const syncedDate = new Date(fileInfo?.modifiedTime || payload.backedUpAt || Date.now());
        setDriveLastBackupAt(syncedDate);
        setLastSyncedAt(syncedDate);
        setDriveStatus('saved');
        setSyncStatus('synced');
        await saveLocalWorkspaceSnapshot({
          uid,
          data: { ...payload.data, userId: uid },
          savedAt: syncedDate.toISOString(),
          driveFileId: fileInfo?.fileId,
          driveModifiedTime: fileInfo?.modifiedTime,
          hasPendingLocalChanges: false,
        });
      }
    } else if (pendingLocalData) {
      driveHasRealDataRef.current = hasMeaningfulWorkspaceData(pendingLocalData, DEFAULT_SHORTCUT_SYMBOLS);
      applyCloudDataRef.current(pendingLocalData, true);
      const saved = await backupToGoogleDrive({ ...pendingLocalData, userId: uid }, userEmail);
      const syncedDate = new Date(saved.fileInfo.modifiedTime || saved.payload.backedUpAt || Date.now());
      setDriveFileInfo(saved.fileInfo);
      setDriveLastBackupAt(syncedDate);
      setLastSyncedAt(syncedDate);
      setDriveStatus('saved');
      setSyncStatus('synced');
      const syncedSerialized = serializeSyncPayloadRef.current(buildSyncPayloadRef.current({ ...pendingLocalData, userId: uid }));
      lastSavedDataRef.current = syncedSerialized;
      lastDriveSerializedRef.current = syncedSerialized;
      await saveLocalWorkspaceSnapshot({
        uid,
        data: { ...pendingLocalData, userId: uid, updatedAt: syncedDate.toISOString() },
        savedAt: syncedDate.toISOString(),
        driveFileId: saved.fileInfo.fileId,
        driveModifiedTime: saved.fileInfo.modifiedTime,
        hasPendingLocalChanges: false,
      });
      if (pendingGuestData) {
        await clearLocalWorkspaceSnapshot(LOCAL_CACHE_UID);
      }
    } else {
      driveHasRealDataRef.current = false;
      const baseline = serializeSyncPayloadRef.current(buildSyncPayloadRef.current());
      lastSavedDataRef.current = baseline;
      lastDriveSerializedRef.current = baseline;
      setDriveLastBackupAt(null);
      setLastSyncedAt(null);
      setDriveStatus('idle');
      setSyncStatus('idle');
    }

    try {
      localStorage.removeItem(LOCAL_MODE_PREF_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const silentlyHydrateDriveData = useCallback(async (uid: string, userEmail?: string | null) => {
    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
      driveAutoSaveTimerRef.current = null;
    }
    isDriveDataLoadedRef.current = false;
    setDriveStatus('restoring');
    setSyncStatus('syncing');
    try {
      await reconcileAndSyncWithDrive(uid, userEmail);
      setDriveConnected(true);
      isDriveDataLoadedRef.current = true;
      window.dispatchEvent(new CustomEvent('account_connected_refresh'));
    } catch (err: any) {
      isDriveDataLoadedRef.current = true;
      if (err instanceof DriveAuthError || err?.status === 401) {
        handleDriveAuthExpiredRef.current();
      } else {
        setDriveStatus('error');
        setSyncStatus('local');
        setDriveError(err?.message || 'Erreur lors de la synchronisation Google Drive.');
      }
    }
  }, [reconcileAndSyncWithDrive]);

  const handleContinueLocal = useCallback(() => {
    try {
      localStorage.setItem(LOCAL_MODE_PREF_KEY, '1');
    } catch {
      // ignore storage errors
    }
    void (async () => {
      const guestCached = await loadLocalWorkspaceSnapshot(LOCAL_CACHE_UID);
      if (guestCached?.data) {
        applyCloudDataRef.current(guestCached.data, true);
        const cachedDate = new Date(guestCached.savedAt || Date.now());
        setLastSyncedAt(cachedDate);
      }
      isDriveDataLoadedRef.current = true;
      setNeedsAuth(false);
      setAuthNotice(null);
      setDriveConnected(false);
      setDriveStatus('idle');
      setSyncStatus('local');
    })();
  }, []);

  // Persistent Google session: once signed in, stay signed in across every app launch & update.
  // Restores local IndexedDB snapshot instantly, silently refreshes the Drive token
  // (via Play Services on Android or cached token on Windows/Web), and merges/syncs Drive.
  // When signed out, allows offline local-cache usage and auto-syncs once connected.
  useEffect(() => {
    let active = true;
    const unsub = initPersistentDriveAuth(
      (signedInUser, accessToken) => {
        if (!active) return;
        setCurrentUser(signedInUser);
        setNeedsAuth(false);
        setAuthNotice(null);

        void (async () => {
          const cached =
            (await loadLocalWorkspaceSnapshot(signedInUser.uid)) ||
            (await loadLocalWorkspaceSnapshot(LOCAL_CACHE_UID));
          if (!active) return;
          if (cached?.data) {
            applyCloudDataRef.current(cached.data, true);
            if (cached.driveFileId) {
              setDriveFileInfo({
                fileId: cached.driveFileId,
                name: 'tradinganalytics-backup.json',
                modifiedTime: cached.driveModifiedTime,
              });
            }
            const cachedDate = new Date(cached.driveModifiedTime || cached.savedAt || Date.now());
            setDriveLastBackupAt(cachedDate);
            setLastSyncedAt(cachedDate);
            isDriveDataLoadedRef.current = true;
          }
          setIsCheckingAuth(false);

          if (accessToken) {
            await silentlyHydrateDriveData(signedInUser.uid, signedInUser.email);
          } else {
            setDriveConnected(false);
            setDriveStatus(cached?.data ? 'expired' : 'idle');
            setSyncStatus('local');
            isDriveDataLoadedRef.current = true;
          }
        })();
      },
      () => {
        if (!active) return;
        setCurrentUser(null);
        setDriveConnected(false);
        setDriveStatus('idle');
        if (driveAutoSaveTimerRef.current) {
          clearTimeout(driveAutoSaveTimerRef.current);
          driveAutoSaveTimerRef.current = null;
        }
        void (async () => {
          const guestCached = await loadLocalWorkspaceSnapshot(LOCAL_CACHE_UID);
          if (!active) return;
          let prefersLocal = false;
          try {
            prefersLocal = localStorage.getItem(LOCAL_MODE_PREF_KEY) === '1';
          } catch {
            prefersLocal = false;
          }
          const hasGuestData = Boolean(
            guestCached?.data &&
              (guestCached.hasPendingLocalChanges || hasMeaningfulWorkspaceData(guestCached.data, DEFAULT_SHORTCUT_SYMBOLS))
          );
          if (guestCached?.data && (prefersLocal || hasGuestData)) {
            applyCloudDataRef.current(guestCached.data, true);
            setLastSyncedAt(new Date(guestCached.savedAt || Date.now()));
          }
          if (prefersLocal || hasGuestData) {
            isDriveDataLoadedRef.current = true;
            setNeedsAuth(false);
            setSyncStatus('local');
          } else {
            setSyncStatus('idle');
            setNeedsAuth(true);
          }
          setIsCheckingAuth(false);
        })();
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [silentlyHydrateDriveData]);

  // Auto-reconnect Google Drive silently when app resumes or comes back online
  useEffect(() => {
    if (!currentUser || driveConnected) return;
    let cancelled = false;
    const tryReconnect = () => {
      if (document.visibilityState === 'hidden') return;
      void silentRefreshDriveToken(currentUser).then((token) => {
        if (cancelled || !token) return;
        setDriveError(null);
        void silentlyHydrateDriveData(currentUser.uid, currentUser.email);
      });
    };
    window.addEventListener('online', tryReconnect);
    window.addEventListener('focus', tryReconnect);
    document.addEventListener('visibilitychange', tryReconnect);
    return () => {
      cancelled = true;
      window.removeEventListener('online', tryReconnect);
      window.removeEventListener('focus', tryReconnect);
      document.removeEventListener('visibilitychange', tryReconnect);
    };
  }, [currentUser, driveConnected, silentlyHydrateDriveData]);

  const currentBackupCounts = useMemo(
    () => computeBackupCounts(buildSyncPayload()),
    [buildSyncPayload]
  );

  const handleToggleDriveAutoBackup = useCallback((enabled: boolean) => {
    setDriveAutoBackup(enabled);
  }, []);

  // Primary Google Drive Sign-In flow (used by both the gate screen and modal reconnect)
  const handleConnectDrive = useCallback(async (options?: { switchAccount?: boolean; forceConsent?: boolean }) => {
    setDriveError(null);
    setAuthNotice(null);
    setIsSigningIn(true);
    try {
      // Cancel any pending auto-save and lock hydration BEFORE loading from Drive
      // so fresh-install defaults can NEVER overwrite an existing Google Drive backup.
      if (driveAutoSaveTimerRef.current) {
        clearTimeout(driveAutoSaveTimerRef.current);
        driveAutoSaveTimerRef.current = null;
      }
      isDriveDataLoadedRef.current = false;

      const loginHint = options?.switchAccount
        ? null
        : currentUser?.email || rememberedAccount?.email || null;
      const { user } = await connectGoogleDrive({
        forceConsent: Boolean(options?.forceConsent),
        switchAccount: Boolean(options?.switchAccount),
        loginHint,
      });
      setCurrentUser(user);
      setRememberedAccount(loadRememberedGoogleAccount());
      setNeedsAuth(false);
      setIsCheckingAuth(false);
      setDriveStatus('restoring');
      setSyncStatus('syncing');
      setIsLoadingDriveData(true);

      await reconcileAndSyncWithDrive(user.uid, user.email);

      setDriveConnected(true);
      isDriveDataLoadedRef.current = true;
      window.dispatchEvent(new CustomEvent('account_connected_refresh'));
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        if (err instanceof DriveAuthError && (err.reason === 'scope_missing' || err.status === 403)) {
          clearDriveAccessToken();
          setDriveConnected(false);
          setDriveStatus('expired');
          setSyncStatus('local');
          setDriveError(err.message);
        } else {
          handleDriveAuthExpired();
          if (err?.message) {
            setDriveError(err.message);
          }
        }
      } else {
        const msg =
          err?.code === 'auth/popup-closed-by-user'
            ? language === 'fr'
              ? 'Connexion Google Drive annulée.'
              : 'Google Drive sign-in cancelled.'
            : err?.code === 'auth/popup-blocked'
            ? language === 'fr'
              ? 'Popup bloqué par le navigateur. Autorisez les popups pour connecter Google Drive.'
              : 'Pop-up blocked by browser. Please allow pop-ups to connect Google Drive.'
            : err?.code === 'auth/unauthorized-domain'
            ? language === 'fr'
              ? `Domaine non autorisé dans Firebase Auth (${window.location.hostname}). Ajoutez-le dans Firebase Console → Authentication → Settings → Authorized domains.`
              : `Unauthorized domain in Firebase Auth (${window.location.hostname}). Add it in Firebase Console → Authentication → Settings → Authorized domains.`
            : err?.message || 'Impossible de connecter Google Drive.';
        setDriveError(msg);
        setDriveStatus('error');
        if (!currentUser) {
          setAuthNotice(msg);
          setNeedsAuth(true);
        }
      }
    } finally {
      setIsSigningIn(false);
      setIsLoadingDriveData(false);
    }
  }, [currentUser?.email, rememberedAccount?.email, reconcileAndSyncWithDrive, handleDriveAuthExpired, language]);

  const handleBackupToDriveNow = useCallback(async () => {
    const payload = buildSyncPayload();
    const ok = await savePayloadToDrive(payload, undefined, { allowEmptyOverwrite: true });
    if (!ok) {
      throw new Error(driveError || 'Erreur lors de la sauvegarde Google Drive.');
    }
  }, [buildSyncPayload, savePayloadToDrive, driveError]);

  const handleManualUserSync = useCallback(async (): Promise<SyncResult | void> => {
    if (!driveConnected) {
      const recovered = await silentRefreshDriveToken(currentUser);
      if (recovered && currentUser?.uid) {
        setDriveError(null);
        await silentlyHydrateDriveData(currentUser.uid, currentUser.email);
        return;
      }
      handleDriveAuthExpired();
      return;
    }
    const payload = buildSyncPayload();
    const ok = await savePayloadToDrive(payload);
    const now = new Date();
    return {
      ok,
      mode: ok ? 'drive' : 'error',
      data: payload,
      syncedAt: now,
      error: ok ? undefined : driveError || 'Échec de synchronisation Google Drive.',
    };
  }, [driveConnected, currentUser, silentlyHydrateDriveData, buildSyncPayload, savePayloadToDrive, driveError, handleDriveAuthExpired]);

  const handleRestoreFromDrive = useCallback(async () => {
    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
      driveAutoSaveTimerRef.current = null;
    }
    setDriveError(null);
    setDriveStatus('restoring');
    setSyncStatus('syncing');
    try {
      const backup = await restoreFromGoogleDrive();
      driveHasRealDataRef.current = hasMeaningfulWorkspaceData(backup.data, DEFAULT_SHORTCUT_SYMBOLS);
      applyCloudDataToState(backup.data, false);
      const syncedDate = new Date(backup.backedUpAt);
      setDriveLastBackupAt(syncedDate);
      setLastSyncedAt(syncedDate);
      setDriveStatus('saved');
      setSyncStatus('synced');
      if (currentUser?.uid) {
        void saveLocalWorkspaceSnapshot({
          uid: currentUser.uid,
          data: backup.data,
          savedAt: syncedDate.toISOString(),
          driveFileId: driveFileInfo?.fileId,
          driveModifiedTime: syncedDate.toISOString(),
        });
      }
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        handleDriveAuthExpired();
      } else {
        setDriveStatus('error');
        setSyncStatus('error');
        setDriveError(err?.message || 'Erreur lors du rechargement depuis Google Drive.');
      }
      throw err;
    }
  }, [currentUser?.uid, driveFileInfo?.fileId, applyCloudDataToState, handleDriveAuthExpired]);

  const handleExportLocalJson = useCallback(() => {
    const payloadData = buildSyncPayload();
    const backedUpAt = new Date().toISOString();
    const exportObj = {
      version: 2,
      app: 'TradingAnalytics',
      backedUpAt,
      userEmail: currentUser?.email || null,
      counts: computeBackupCounts(payloadData),
      data: payloadData,
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tradinganalytics-backup-${backedUpAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [buildSyncPayload, currentUser?.email]);

  const handleImportLocalJson = useCallback(
    async (importedData: UserSavedData) => {
      if (driveAutoSaveTimerRef.current) {
        clearTimeout(driveAutoSaveTimerRef.current);
        driveAutoSaveTimerRef.current = null;
      }
      setDriveError(null);
      driveHasRealDataRef.current = hasMeaningfulWorkspaceData(importedData, DEFAULT_SHORTCUT_SYMBOLS);
      applyCloudDataToState(importedData, false);
      const now = new Date();
      if (currentUser?.uid) {
        void saveLocalWorkspaceSnapshot({
          uid: currentUser.uid,
          data: importedData,
          savedAt: now.toISOString(),
          driveFileId: driveFileInfo?.fileId,
          driveModifiedTime: now.toISOString(),
        });
      }
      if (driveConnected) {
        await savePayloadToDrive(importedData, undefined, { allowEmptyOverwrite: true });
      }
    },
    [applyCloudDataToState, currentUser?.uid, driveFileInfo?.fileId, driveConnected, savePayloadToDrive]
  );

  const handleDeleteDriveBackup = useCallback(async () => {
    if (!driveFileInfo?.fileId) return;
    setDriveError(null);
    setDriveStatus('saving');
    try {
      await deleteDriveBackupFile(driveFileInfo.fileId);
      resetWorkspaceState();
      setDriveStatus('idle');
      setSyncStatus('idle');
    } catch (err: any) {
      if (err instanceof DriveAuthError || err?.status === 401) {
        handleDriveAuthExpired();
      } else {
        setDriveStatus('error');
        setDriveError(err?.message || 'Erreur lors de la suppression sur Google Drive.');
      }
      throw err;
    }
  }, [driveFileInfo?.fileId, resetWorkspaceState, handleDriveAuthExpired]);

  const handleSignOutDrive = useCallback(async () => {
    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
      driveAutoSaveTimerRef.current = null;
    }
    const uidToClear = currentUser?.uid;
    try {
      localStorage.removeItem(LOCAL_MODE_PREF_KEY);
    } catch {
      // ignore storage errors
    }
    await signOutGoogleDrive();
    await clearLocalWorkspaceSnapshot(uidToClear);
    resetWorkspaceState();
    setCurrentUser(null);
    setDriveConnected(false);
    setDriveStatus('idle');
    setDriveError(null);
    setSyncStatus('idle');
    setSyncError(null);
    setAuthNotice(null);
    setNeedsAuth(true);
  }, [currentUser?.uid, resetWorkspaceState]);

  // Automatic debounced save: writes to Google Drive when connected, or caches locally when offline/signed out
  // so changes are automatically merged & uploaded as soon as the user connects to Google Drive.
  useEffect(() => {
    if (!isDriveDataLoadedRef.current) return;
    const payload = buildSyncPayload();
    const serialized = serializeSyncPayload(payload);

    if (currentUser && driveConnected && serialized === lastDriveSerializedRef.current) return;

    const cacheUid = currentUser?.uid || LOCAL_CACHE_UID;
    if (!currentUser || !driveConnected || !driveAutoBackup) {
      if (serialized === lastSavedDataRef.current) return;
      lastSavedDataRef.current = serialized;
      const savedAtIso = new Date().toISOString();
      void saveLocalWorkspaceSnapshot({
        uid: cacheUid,
        data: { ...payload, userId: cacheUid, updatedAt: savedAtIso },
        savedAt: savedAtIso,
        driveFileId: driveFileInfo?.fileId,
        driveModifiedTime: driveLastBackupAt?.toISOString(),
        hasPendingLocalChanges: true,
      });
      if (!driveConnected) {
        setSyncStatus('local');
      }
      return;
    }

    if (driveAutoSaveTimerRef.current) {
      clearTimeout(driveAutoSaveTimerRef.current);
    }

    driveAutoSaveTimerRef.current = setTimeout(() => {
      void savePayloadToDrive(payload, serialized);
    }, 1500);

    return () => {
      if (driveAutoSaveTimerRef.current) {
        clearTimeout(driveAutoSaveTimerRef.current);
      }
    };
  }, [currentUser, driveFileInfo?.fileId, driveLastBackupAt, driveConnected, driveAutoBackup, buildSyncPayload, serializeSyncPayload, savePayloadToDrive]);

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

  const newsTickersRef = useRef<string[]>(newsTickers);
  useEffect(() => {
    newsTickersRef.current = newsTickers;
  }, [newsTickers]);

  const [isRefreshingAll, setIsRefreshingAll] = useState(false);
  const [liveMacroEvents, setLiveMacroEvents] = useState<EconomicCalendarEvent[]>([]);
  const [allLiveMacroEvents, setAllLiveMacroEvents] = useState<MacroEvent[]>([]);
  const [liveNewsItems, setLiveNewsItems] = useState<NewsItem[]>([]);
  const [notifPermission, setNotifPermission] = useState<'granted' | 'denied' | 'prompt'>('prompt');
  const [exactAlarmStatus, setExactAlarmStatus] = useState<'granted' | 'denied' | 'unsupported'>('unsupported');
  const [isNotifModalOpen, setIsNotifModalOpen] = useState(false);
  const [scheduledMacroCount, setScheduledMacroCount] = useState(0);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRule[]>(() => loadPriceAlerts());
  const [liveChartPrices, setLiveChartPrices] = useState<Record<string, number>>({});
  const notifPrefsRef = useRef<NotificationPrefs>(notifPrefs);
  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
  }, [notifPrefs]);

  useEffect(() => {
    savePriceAlerts(priceAlerts);
  }, [priceAlerts]);

  const handleLiveChartPriceUpdate = useCallback((symbol: string, price: number) => {
    const key = symbol.trim().toUpperCase();
    if (!key || !Number.isFinite(price) || price <= 0) return;
    setLiveChartPrices((prev) => (prev[key] === price ? prev : { ...prev, [key]: price }));
  }, []);

  useEffect(() => {
    if (priceAlerts.length === 0) return;
    const priceMap: Record<string, number> = { ...liveChartPrices };
    for (const a of assets) {
      if (a.price > 0) priceMap[a.symbol.trim().toUpperCase()] = a.price;
    }
    const { updated, triggeredNow } = evaluateTriggeredAlerts(priceAlerts, priceMap);
    if (triggeredNow.length > 0) {
      setPriceAlerts(updated);
      triggeredNow.forEach((alert) => {
        const livePrice = priceMap[alert.symbol.trim().toUpperCase()] || alert.targetPrice;
        void sendPriceAlertNotification(
          alert.symbol,
          alert.condition === 'ABOVE' ? 'above' : 'below',
          alert.targetPrice,
          livePrice,
          language === 'en' ? 'en' : 'fr'
        );
      });
    }
  }, [assets, liveChartPrices, priceAlerts, language]);

  const unreadTriggeredAlerts = useMemo(
    () => priceAlerts.filter((a) => a.triggered && a.read === false),
    [priceAlerts]
  );

  const activePriceAlertCount = useMemo(
    () => priceAlerts.filter((a) => !a.triggered).length,
    [priceAlerts]
  );

  const handleAddPriceAlert = useCallback(
    (symbol: string, condition: PriceAlertCondition, targetPrice: number) => {
      const cleanSymbol = symbol.trim().toUpperCase();
      if (!cleanSymbol || !Number.isFinite(targetPrice) || targetPrice <= 0) return;
      const newAlert: PriceAlertRule = {
        id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        symbol: cleanSymbol,
        condition,
        targetPrice,
        triggered: false,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setPriceAlerts((prev) => [newAlert, ...prev].slice(0, 50));

      // Request OS notification permission if not yet asked so alerts also reach the system notification bar
      if (notifPermission === 'prompt') {
        void requestNotificationPermission().then((granted) => {
          setNotifPermission(granted ? 'granted' : 'denied');
          if (granted && !notifPrefsRef.current.enabled) {
            const next = { ...notifPrefsRef.current, enabled: true };
            setNotifPrefs(next);
            saveNotificationPrefs(next);
          }
        });
      }
    },
    [notifPermission]
  );

  const handleDeletePriceAlert = useCallback((id: string) => {
    setPriceAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleResetPriceAlert = useCallback((id: string) => {
    setPriceAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? { ...a, triggered: false, triggeredAt: undefined, triggeredPrice: undefined, read: false }
          : a
      )
    );
  }, []);

  const handleMarkAlertRead = useCallback((id: string) => {
    setPriceAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
  }, []);

  const handleMarkAllAlertsRead = useCallback(() => {
    setPriceAlerts((prev) => prev.map((a) => (a.triggered ? { ...a, read: true } : a)));
  }, []);

  // Initialize notification channels & check notification + exact alarm permissions on mount & resume
  useEffect(() => {
    ensureNotificationChannels();
    checkNotificationPermission().then(setNotifPermission);
    checkExactAlarmPermission().then(setExactAlarmStatus);
    const onFocus = () => {
      checkNotificationPermission().then(setNotifPermission);
      checkExactAlarmPermission().then(setExactAlarmStatus);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  // Fetch live Forex Factory events for Decision Engine confluence & Android macro notifications
  const loadLiveMacroSummary = useCallback(async (forceRefresh = false) => {
    try {
      const result = await fetchForexFactoryEvents(forceRefresh);
      if (result && Array.isArray(result.events) && result.events.length > 0) {
        setAllLiveMacroEvents(result.events);
        const nowMs = Date.now();
        const getEventMs = (e: MacroEvent) => {
          if (typeof e.timestampMs === 'number' && Number.isFinite(e.timestampMs)) return e.timestampMs;
          if (e.date && e.time && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && /^\d{2}:\d{2}/.test(e.time)) {
            const ms = Date.parse(`${e.date}T${e.time.slice(0, 5)}:00Z`);
            if (Number.isFinite(ms)) return ms;
          }
          return Infinity;
        };
        const mapped: EconomicCalendarEvent[] = result.events
          .filter((e) => {
            if (e.impact !== 'FORT' && e.impact !== 'MOYEN') return false;
            const actualVal = (e.actual || '').trim();
            if (actualVal !== '' && actualVal !== '-') return false;
            return getEventMs(e) >= nowMs;
          })
          .sort((a, b) => getEventMs(a) - getEventMs(b))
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

  // Fetch live global news (FR + EN) tailored to News watchlist tickers, plus Forex Factory when selected as a notification source
  const loadLiveGeoNews = useCallback(async (forceRefresh = false) => {
    try {
      const tickersParam = newsTickersRef.current
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6)
        .join(',');
      const includeFF = (notifPrefsRef.current.newsSources || []).includes('forexfactory');

      const preferredLang: 'fr' | 'en' = language === 'en' ? 'en' : 'fr';
      let items: NewsItem[] = [];
      if (shouldUseNativeDirectFeeds()) {
        const payload = await fetchNativeNews({
          lang: 'all',
          preferredLang,
          tickers: tickersParam || undefined,
          forceRefresh,
        });
        if (Array.isArray(payload?.items)) {
          items = payload.items;
        }
      } else {
        const qs = new URLSearchParams({ lang: 'all', preferredLang });
        if (tickersParam) qs.set('tickers', tickersParam);
        if (forceRefresh) qs.set('refresh', '1');
        const url = getApiUrl(`/api/news?${qs.toString()}`);
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json();
        if (Array.isArray(payload?.items)) {
          items = payload.items as NewsItem[];
        }
      }

      if (includeFF) {
        try {
          const ffNews = await fetchForexFactoryNews(forceRefresh);
          if (ffNews.length > 0) {
            items = [...items, ...ffNews];
          }
        } catch {
          // ignore optional Forex Factory news fetch issues
        }
      }

      setLiveNewsItems(items);
    } catch {
      // keep existing live news items
    }
  }, [language]);

  // Fetch live Fear & Greed Index (Alternative.me via backend proxy or direct on native mobile)
  const loadLiveFearGreed = useCallback(async (forceRefresh = false) => {
    try {
      if (shouldUseNativeDirectFeeds()) {
        const res = await fetch('https://api.alternative.me/fng/?limit=1');
        if (!res.ok) return;
        const json = await res.json();
        const entry = json?.data?.[0];
        const value = Number(entry?.value);
        if (Number.isFinite(value) && value >= 0 && value <= 100) {
          setLiveFearGreed({
            value: Math.round(value),
            classification: String(entry?.value_classification || 'Neutral'),
            updatedAt: entry?.timestamp ? new Date(Number(entry.timestamp) * 1000).toISOString() : undefined,
            source: 'Alternative.me',
          });
        }
        return;
      }
      const res = await fetch(getApiUrl(`/api/fear-greed${forceRefresh ? '?refresh=1' : ''}`), {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Number.isFinite(Number(data?.value))) {
        setLiveFearGreed({
          value: Math.round(Number(data.value)),
          classification: String(data.classification || 'Neutral'),
          updatedAt: data.updatedAt,
          source: String(data.source || 'Alternative.me'),
        });
      }
    } catch {
      // keep fallback estimated sentiment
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

    setAssets((prevList) => {
      let changed = false;
      const nextList = prevList.map((asset) => {
        const binanceKey = toBinancePair(asset.symbol, asset.category);
        if (binanceKey && tickerMap && tickerMap[binanceKey]) {
          const data = tickerMap[binanceKey];
          if (
            asset.price === data.price &&
            asset.change24h === data.change24h &&
            asset.change24hAmount === data.change24hAmount &&
            asset.high24h === data.high24h &&
            asset.low24h === data.low24h &&
            asset.volume24h === data.volume24h
          ) {
            return asset;
          }
          changed = true;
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
          const nextHigh = pq.high24h || asset.high24h;
          const nextLow = pq.low24h || asset.low24h;
          const nextVol = pq.volume24h || asset.volume24h;
          if (
            asset.price === pq.price &&
            asset.change24h === pq.change24h &&
            asset.change24hAmount === pq.change24hAmount &&
            asset.high24h === nextHigh &&
            asset.low24h === nextLow &&
            asset.volume24h === nextVol
          ) {
            return asset;
          }
          changed = true;
          return {
            ...asset,
            price: pq.price,
            change24h: pq.change24h,
            change24hAmount: pq.change24hAmount,
            high24h: nextHigh,
            low24h: nextLow,
            volume24h: nextVol,
          };
        }
        return asset;
      });
      return changed ? nextList : prevList;
    });

    setActiveAsset((prev) => {
      const binanceKey = toBinancePair(prev.symbol, prev.category);
      if (binanceKey && tickerMap && tickerMap[binanceKey]) {
        const data = tickerMap[binanceKey];
        if (
          prev.price === data.price &&
          prev.change24h === data.change24h &&
          prev.change24hAmount === data.change24hAmount &&
          prev.high24h === data.high24h &&
          prev.low24h === data.low24h &&
          prev.volume24h === data.volume24h
        ) {
          return prev;
        }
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
        const nextHigh = pq.high24h || prev.high24h;
        const nextLow = pq.low24h || prev.low24h;
        const nextVol = pq.volume24h || prev.volume24h;
        if (
          prev.price === pq.price &&
          prev.change24h === pq.change24h &&
          prev.change24hAmount === pq.change24hAmount &&
          prev.high24h === nextHigh &&
          prev.low24h === nextLow &&
          prev.volume24h === nextVol
        ) {
          return prev;
        }
        return {
          ...prev,
          price: pq.price,
          change24h: pq.change24h,
          change24hAmount: pq.change24hAmount,
          high24h: nextHigh,
          low24h: nextLow,
          volume24h: nextVol,
        };
      }
      return prev;
    });
  }, []);

  // Periodic live ticker refresh on app open (pauses network polling when tab is hidden)
  useEffect(() => {
    refreshAllMarketQuotes(true);
    loadLiveMacroSummary(false);
    loadLiveGeoNews(false);
    loadLiveFearGreed(false);

    const runBinanceTick = async () => {
      if (document.hidden) return;
      const tickerMap = await fetchBinance24hTickers().catch(() => null);
      if (!tickerMap) return;
      setAssets((prevList) => {
        let changed = false;
        const nextList = prevList.map((asset) => {
          const binanceKey = toBinancePair(asset.symbol, asset.category);
          if (binanceKey && tickerMap[binanceKey]) {
            const data = tickerMap[binanceKey];
            if (
              asset.price === data.price &&
              asset.change24h === data.change24h &&
              asset.change24hAmount === data.change24hAmount &&
              asset.high24h === data.high24h &&
              asset.low24h === data.low24h &&
              asset.volume24h === data.volume24h
            ) {
              return asset;
            }
            changed = true;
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
        });
        return changed ? nextList : prevList;
      });
    };

    const fastBinanceInterval = setInterval(runBinanceTick, 5000);

    const publicQuotesInterval = setInterval(() => {
      if (!document.hidden) refreshAllMarketQuotes(false);
    }, 15000);

    const macroInterval = setInterval(() => {
      if (!document.hidden) loadLiveMacroSummary(false);
    }, 300000);

    const geoNewsInterval = setInterval(() => {
      if (!document.hidden) loadLiveGeoNews(false);
    }, 60000);

    const fearGreedInterval = setInterval(() => {
      if (!document.hidden) loadLiveFearGreed(false);
    }, 600000);

    let lastVisibleRefreshAt = Date.now();
    const handleVisibilityRefresh = () => {
      if (document.hidden) return;
      const elapsed = Date.now() - lastVisibleRefreshAt;
      if (elapsed >= 15000) {
        lastVisibleRefreshAt = Date.now();
        void runBinanceTick();
        refreshAllMarketQuotes(false);
      }
      if (elapsed >= 60000) {
        loadLiveGeoNews(false);
      }
      if (elapsed >= 300000) {
        loadLiveMacroSummary(false);
      }
      if (elapsed >= 600000) {
        loadLiveFearGreed(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      clearInterval(fastBinanceInterval);
      clearInterval(publicQuotesInterval);
      clearInterval(macroInterval);
      clearInterval(geoNewsInterval);
      clearInterval(fearGreedInterval);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [refreshAllMarketQuotes, loadLiveMacroSummary, loadLiveGeoNews, loadLiveFearGreed]);

  // Sync scheduled Android notifications whenever macro events, selected impacts/currencies, or prefs change
  useEffect(() => {
    let active = true;
    syncMacroNotifications(
      allLiveMacroEvents,
      macroImpacts,
      macroCurrencies,
      notifPrefs,
      language === 'en' ? 'en' : 'fr'
    ).then((count) => {
      if (active) setScheduledMacroCount(count);
    });
    return () => {
      active = false;
    };
  }, [allLiveMacroEvents, macroImpacts, macroCurrencies, notifPrefs, language]);

  // Fire Android / Web notifications strictly for newly published news matching News watchlist tickers (or chosen sources), silent while open
  useEffect(() => {
    if (liveNewsItems.length === 0) return;
    notifyFavoriteNews(
      liveNewsItems,
      newsTickers,
      assetsRef.current,
      notifPrefs,
      language === 'en' ? 'en' : 'fr'
    );
  }, [liveNewsItems, newsTickers, notifPrefs, language]);

  // Keep native Android background JobScheduler synced with latest News watchlist tickers, source rules, prefs & language
  // so alerts arrive even when the app is completely closed.
  useEffect(() => {
    syncBackgroundNewsConfig(
      newsTickers,
      assetsRef.current,
      notifPrefs,
      language === 'en' ? 'en' : 'fr'
    );
  }, [newsTickers, notifPrefs, language]);

  const handleToggleNotificationsMaster = useCallback(async () => {
    if (!notifPrefs.enabled) {
      const granted = await requestNotificationPermission();
      setNotifPermission(granted ? 'granted' : 'denied');
      if (!granted) return;
      const next = { ...notifPrefs, enabled: true };
      setNotifPrefs(next);
      saveNotificationPrefs(next);
    } else {
      const next = { ...notifPrefs, enabled: false };
      setNotifPrefs(next);
      saveNotificationPrefs(next);
    }
  }, [notifPrefs]);

  const handleUpdateNotificationPrefs = useCallback((patch: Partial<NotificationPrefs>) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveNotificationPrefs(next);
      return next;
    });
  }, []);

  const handleRequestExactAlarm = useCallback(async () => {
    const status = await requestExactAlarmPermission();
    setExactAlarmStatus(status);
  }, []);

  const handleSendTestNotification = useCallback(async () => {
    const ok = await sendTestNotification(language === 'en' ? 'en' : 'fr');
    setNotifPermission(ok ? 'granted' : await checkNotificationPermission());
    return ok;
  }, [language]);

  // Global manual + app-open/focus refresh coordinator (refreshes Markets, News & Macro together)
  const lastFocusRefreshRef = useRef<number>(Date.now());
  const hasStartupRefreshedRef = useRef<boolean>(false);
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
        loadLiveGeoNews(true),
        loadLiveFearGreed(true),
        shouldUseNativeDirectFeeds()
          ? fetchNativeEconomicCalendar(true)
          : fetch(getApiUrl('/api/economic-calendar?refresh=1'), { cache: 'no-store' }),
        currentUser?.uid ? handleManualUserSync() : Promise.resolve(),
      ]);
    } finally {
      setTimeout(() => setIsRefreshingAll(false), 450);
    }
  }, [refreshAllMarketQuotes, loadLiveMacroSummary, loadLiveGeoNews, loadLiveFearGreed, currentUser?.uid, handleManualUserSync]);

  // Automatically refresh Markets, News & Macro once right when the app opens (authenticated)
  useEffect(() => {
    if (!currentUser?.uid || hasStartupRefreshedRef.current) return;
    hasStartupRefreshedRef.current = true;
    lastFocusRefreshRef.current = Date.now();
    handleRefreshAll();
  }, [currentUser?.uid, handleRefreshAll]);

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

  // Derive relevant macro events strictly from Macro favorites/filters OR currencies linked to user's favorited assets
  const favoriteMacroEvents = useMemo<EconomicCalendarEvent[]>(() => {
    if (allLiveMacroEvents.length === 0) return liveMacroEvents;

    const FIAT_CODES = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'CNY']);
    const allowedCurrencies = new Set<string>();

    // 1. Explicit currencies chosen in Macro filters (when not 'ALL')
    const hasSpecificMacroCurrencies =
      macroCurrencies.length > 0 && !macroCurrencies.includes('ALL');
    if (hasSpecificMacroCurrencies) {
      macroCurrencies.forEach((c) => {
        const up = c.toUpperCase();
        if (FIAT_CODES.has(up)) allowedCurrencies.add(up);
      });
    }

    // 2. Currencies linked to the user's favorited assets (shortcutSymbols)
    shortcutSymbols.forEach((rawSym) => {
      const sym = rawSym.toUpperCase();
      // Extract any fiat code in pairs like EUR/USD, GBP/JPY, XAU/USD, BTC/USD, WTI/USD
      sym.split(/[/\-_ ]+/).forEach((part) => {
        if (FIAT_CODES.has(part)) allowedCurrencies.add(part);
      });
      // Map common non-slash tickers / indices / commodities / stocks
      if (/\b(DXY|USDX|SPX|US500|NDX|NAS100|US100|DJI|US30|WTI|USOIL|BRENT|NGAS|GOLD|SILVER|XAU|XAG)\b/.test(sym)) {
        allowedCurrencies.add('USD');
      } else if (/\b(DAX|DE40|CAC|CAC40|FR40|EU50|SX5E)\b/.test(sym)) {
        allowedCurrencies.add('EUR');
      } else if (/\b(FTSE|UK100)\b/.test(sym)) {
        allowedCurrencies.add('GBP');
      } else if (/\b(NIKKEI|JP225|NI225)\b/.test(sym)) {
        allowedCurrencies.add('JPY');
      } else if (/\b(ASX|AU200)\b/.test(sym)) {
        allowedCurrencies.add('AUD');
      } else if (/\b(TSX)\b/.test(sym)) {
        allowedCurrencies.add('CAD');
      } else {
        const found = assets.find((a) => a.symbol.toUpperCase() === sym);
        if (found && (found.category === 'stocks' || found.category === 'crypto' || found.category === 'commodities')) {
          allowedCurrencies.add('USD');
        }
      }
    });

    const allowedImpacts = new Set(
      macroImpacts.length > 0 ? macroImpacts : ['FORT', 'MOYEN']
    );

    const nowMs = Date.now();
    const getEventMs = (e: MacroEvent) => {
      if (typeof e.timestampMs === 'number' && Number.isFinite(e.timestampMs)) return e.timestampMs;
      if (e.date && e.time && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && /^\d{2}:\d{2}/.test(e.time)) {
        const ms = Date.parse(`${e.date}T${e.time.slice(0, 5)}:00Z`);
        if (Number.isFinite(ms)) return ms;
      }
      return Infinity;
    };

    const filtered = allLiveMacroEvents
      .filter((e) => {
        if (!allowedImpacts.has(e.impact)) return false;
        const actualVal = (e.actual || '').trim();
        if (actualVal !== '' && actualVal !== '-') return false;
        if (getEventMs(e) < nowMs) return false;
        if (allowedCurrencies.size > 0) {
          return allowedCurrencies.has((e.currency || '').toUpperCase());
        }
        return e.impact === 'FORT' || e.impact === 'MOYEN';
      })
      .sort((a, b) => getEventMs(a) - getEventMs(b));

    return filtered.slice(0, 10).map((e) => ({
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
  }, [allLiveMacroEvents, liveMacroEvents, macroCurrencies, macroImpacts, shortcutSymbols, assets]);

  // Evaluate Decision Engine with live assets, favorite-scoped macro calendar, live geopolitical news & live Fear & Greed
  const decisionScore = evaluateMarketDecision(
    candles,
    activeAsset,
    assets,
    favoriteMacroEvents,
    liveNewsItems,
    liveFearGreed,
    language === 'en' ? 'en' : 'fr'
  );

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

  if (isCheckingAuth) {
    return <GoogleDriveLoadingScreen />;
  }

  if (isLoadingDriveData) {
    return (
      <GoogleDriveLoadingScreen
        message={
          language === 'fr'
            ? 'Chargement de vos données depuis Google Drive...'
            : 'Loading your data from Google Drive...'
        }
      />
    );
  }

  if (needsAuth) {
    return (
      <GoogleDriveGate
        onSignIn={() => void handleConnectDrive()}
        onSwitchAccount={() => void handleConnectDrive({ switchAccount: true })}
        onContinueLocal={handleContinueLocal}
        rememberedAccount={rememberedAccount}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-slate-950 text-slate-100 font-sans flex flex-col selection:bg-cyan-500/35 selection:text-slate-100 relative overflow-x-clip">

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
        onOpenAuthModal={() => setIsDriveModalOpen(true)}
        onSyncUserData={handleManualUserSync}
        currentUser={currentUser}
        lastSyncedAt={lastSyncedAt}
        syncStatus={syncStatus}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        shortcutSymbols={shortcutSymbols}
        onAddShortcutSymbol={handleAddShortcutSymbol}
        onRemoveShortcutSymbol={handleRemoveShortcutSymbol}
        onRefreshAll={handleRefreshAll}
        isRefreshingAll={isRefreshingAll}
        onOpenDriveBackup={() => setIsDriveModalOpen(true)}
        driveConnected={driveConnected}
        driveStatus={driveStatus}
        driveLastBackupAt={driveLastBackupAt}
        onOpenNotifications={() => setIsNotifModalOpen(true)}
        notificationsEnabled={notifPrefs.enabled && notifPermission === 'granted'}
        unreadAlertCount={unreadTriggeredAlerts.length}
        activePriceAlertCount={activePriceAlertCount}
        onOpenUpdateModal={handleOpenUpdateModal}
        hasAppUpdate={Boolean(updateInfo?.hasUpdate)}
        latestAppTag={updateInfo?.latestTag || null}
        onOpenDailyMindset={handleOpenDailyMindset}
        hasUnreadDailyMindset={hasUnreadDailyMindset}
      />

      {/* In-app Notification Bar for Triggered Price Alerts */}
      {unreadTriggeredAlerts.length > 0 && (
        <div className="px-2.5 sm:px-4 pt-2.5 space-y-1.5">
          {unreadTriggeredAlerts.slice(0, 3).map((alert) => (
            <div
              key={`bar-${alert.id}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-100 text-xs shadow-sm"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-bold text-amber-300 shrink-0">
                  {alert.symbol}
                </span>
                <span className="truncate">
                  {language === 'en'
                    ? `${alert.condition === 'ABOVE' ? 'crossed above' : 'crossed below'} ${alert.targetPrice}`
                    : `${alert.condition === 'ABOVE' ? 'a franchi à la hausse' : 'a franchi à la baisse'} ${alert.targetPrice}`}
                  {alert.triggeredPrice ? ` (${alert.triggeredPrice})` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = assets.find(
                      (a) => a.symbol.trim().toUpperCase() === alert.symbol.trim().toUpperCase()
                    );
                    if (target) {
                      setActiveAsset(target);
                      setActiveTab('chart');
                    }
                    handleMarkAlertRead(alert.id);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-amber-100 font-semibold text-[11px] transition-colors cursor-pointer"
                >
                  {language === 'en' ? 'View' : 'Voir'}
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkAlertRead(alert.id)}
                  className="px-2 py-1 rounded-lg text-amber-200/80 hover:text-white hover:bg-slate-800/60 text-[11px] transition-colors cursor-pointer"
                  aria-label={language === 'en' ? 'Dismiss' : 'Fermer'}
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 p-2.5 sm:p-4 md:p-5 pb-20 md:pb-6 w-full space-y-3 sm:space-y-4 min-w-0">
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

            {/* Real-time Google Finance-style Interactive Asset Price Chart */}
            <AssetPriceChartCard
              asset={activeAsset}
              allAssets={assets}
              isFavorite={shortcutSymbols.includes(activeAsset.symbol)}
              onAddFavorite={handleAddShortcutSymbol}
              onRemoveFavorite={handleRemoveShortcutSymbol}
              priceAlerts={priceAlerts}
              onAddPriceAlert={handleAddPriceAlert}
              onDeletePriceAlert={handleDeletePriceAlert}
              onLivePriceUpdate={handleLiveChartPriceUpdate}
            />

            {/* Algorithmic Decision Engine & Quantitative Signals */}
            <DecisionEngineCard
              decision={decisionScore}
              asset={activeAsset}
              candles={candles}
              onRefresh={() => {
                handleRefreshAll();
              }}
            />
          </div>
        )}

        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'macro' && (
            <EconomicDataSection
              activeAsset={activeAsset}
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
              onOpenAuthModal={() => setIsDriveModalOpen(true)}
              onResetDefaultPortfolio={() => setPortfolioStocks(DEFAULT_PORTFOLIO_STOCKS)}
              displayCurrency={portfolioDisplayCurrency}
              onChangeDisplayCurrency={setPortfolioDisplayCurrency}
              typeFilter={portfolioTypeFilter}
              onChangeTypeFilter={setPortfolioTypeFilter}
              journalEntries={journalEntries}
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

          {activeTab === 'basics' && <MacroBasicsForDummiesCard />}
        </Suspense>
      </main>

      {/* Unified Account & Google Drive Storage Modal (lazy-mounted when open) */}
      <Suspense fallback={null}>
        {isDriveModalOpen && (
          <GoogleDriveBackupModal
            isOpen={isDriveModalOpen}
            onClose={() => setIsDriveModalOpen(false)}
            currentUser={currentUser}
            isConnected={driveConnected}
            autoBackupEnabled={driveAutoBackup}
            onToggleAutoBackup={handleToggleDriveAutoBackup}
            driveStatus={driveStatus}
            driveError={driveError}
            lastBackupAt={driveLastBackupAt}
            fileInfo={driveFileInfo}
            currentCounts={currentBackupCounts}
            onConnect={handleConnectDrive}
            onBackupNow={handleBackupToDriveNow}
            onRestoreNow={handleRestoreFromDrive}
            onDeleteBackup={handleDeleteDriveBackup}
            onSignOut={handleSignOutDrive}
            onExportJson={handleExportLocalJson}
            onImportJson={handleImportLocalJson}
          />
        )}
        {isNotifModalOpen && (
          <NotificationsModal
            isOpen={isNotifModalOpen}
            onClose={() => setIsNotifModalOpen(false)}
            prefs={notifPrefs}
            permissionStatus={notifPermission}
            selectedImpacts={macroImpacts}
            selectedCurrencies={macroCurrencies}
            favoriteSymbols={newsTickers}
            scheduledMacroCount={scheduledMacroCount}
            exactAlarmStatus={exactAlarmStatus}
            onRequestExactAlarm={handleRequestExactAlarm}
            onToggleMaster={handleToggleNotificationsMaster}
            onUpdatePrefs={handleUpdateNotificationPrefs}
            onSendTest={handleSendTestNotification}
            priceAlerts={priceAlerts}
            availableAlertSymbols={assets.map((a) => ({
              symbol: a.symbol,
              name: a.name,
              category: a.category,
              price: a.price,
              decimals: a.decimals,
            }))}
            activeAssetSymbol={activeAsset.symbol}
            onAddPriceAlert={handleAddPriceAlert}
            onDeletePriceAlert={handleDeletePriceAlert}
            onResetPriceAlert={handleResetPriceAlert}
            onMarkAllAlertsRead={handleMarkAllAlertsRead}
          />
        )}
        {isUpdateModalOpen && (
          <AppUpdateModal
            isOpen={isUpdateModalOpen}
            onClose={() => setIsUpdateModalOpen(false)}
            updateInfo={updateInfo}
            isChecking={isCheckingUpdate}
            onCheckNow={() => handleCheckForAppUpdate(false)}
          />
        )}
        {isMindsetModalOpen && (
          <DailyWealthMindsetModal
            isOpen={isMindsetModalOpen}
            onClose={() => setIsMindsetModalOpen(false)}
            dayKey={todayDateKey}
          />
        )}
      </Suspense>
      <OfflineIndicator />
    </div>
  );
}
