import { Asset, TradingJournalEntry, StockPortfolioItem } from '../types';

export interface UserSavedData {
  userId?: string;
  shortcutSymbols?: string[];
  customAssets?: Asset[];
  activeTab?: string;
  utcOffsetHours?: number;
  journalEntries?: TradingJournalEntry[];
  deletedJournalIds?: string[];
  portfolioStocks?: StockPortfolioItem[];
  deletedPortfolioIds?: string[];
  newsTickers?: string[];
  newsSource?: string;
  language?: 'fr' | 'en';
  activeAssetSymbol?: string;
  timeframe?: string;
  feedSource?: string;
  indicators?: any;
  macroViewMode?: string;
  macroImpacts?: string[];
  macroCurrencies?: string[];
  macroSelectedMonth?: string;
  journalViewMode?: string;
  journalPeriodFilter?: string;
  journalFilterStatus?: string;
  journalSelectedMonth?: string;
  portfolioDisplayCurrency?: string;
  portfolioTypeFilter?: string;
  portfolioViewMode?: string;
  taxActiveSubTab?: string;
  taxChecklist?: Record<string, boolean>;
  taxAssetValue?: number;
  taxCashNeeded?: number;
  taxHoldInitialCapital?: number;
  notifPrefs?: {
    enabled: boolean;
    macroEnabled: boolean;
    macroLeadMinutes: 5 | 15 | 30 | 60;
    newsEnabled: boolean;
    newsSources?: string[];
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface SyncResult {
  ok: boolean;
  mode: 'drive' | 'error';
  data: UserSavedData;
  syncedAt: Date;
  error?: string;
}

const VALID_ACTIVE_TABS = new Set(['chart', 'news', 'macro', 'journal', 'portfolio', 'fiscal', 'basics']);
const VALID_LANGUAGES = new Set(['fr', 'en']);
const VALID_NEWS_SOURCES = new Set(['forexfactory', 'yahoo', 'all']);
const VALID_TIMEFRAMES = new Set(['1m', '5m', '15m', '1h', '4h', '1D']);
const VALID_FEED_SOURCES = new Set(['tradingview', 'binance', 'multiexchange']);
const VALID_MACRO_VIEW_MODES = new Set(['grid', 'list', 'today']);
const VALID_JOURNAL_VIEW_MODES = new Set(['LIST', 'CALENDAR', 'STATS']);
const VALID_JOURNAL_PERIODS = new Set(['ALL', 'TODAY', 'THIS_WEEK', 'THIS_MONTH', 'SPECIFIC_MONTH']);
const VALID_JOURNAL_STATUS = new Set(['ALL', 'WIN', 'LOSS', 'OPEN']);
const VALID_PORTFOLIO_TYPES = new Set(['ALL', 'ACTION', 'CRYPTO', 'INDICE', 'ETF', 'FOREX']);
const VALID_TAX_TABS = new Set(['strategies', 'simulators', 'profiles', 'succession', 'checklist']);
const YEAR_MONTH_RE = /^[0-9]{4}-[0-9]{2}$/;

function removeUndefinedDeep<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(removeUndefinedDeep) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined && typeof val !== 'function') {
      clean[key] = removeUndefinedDeep(val);
    }
  }
  return clean as T;
}

function sanitizeStringArray(arr: unknown, maxItems: number, maxLen: number): string[] | undefined {
  if (!Array.isArray(arr)) return undefined;
  return arr
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

function clampNumber(val: unknown, min: number, max: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
  return Math.min(max, Math.max(min, val));
}

/**
 * Validates and normalizes the application snapshot stored in Google Drive.
 * Full-resolution journal screenshots/photos are preserved without Firestore size caps.
 */
export function normalizeUserSavedData(userId: string, raw: UserSavedData): UserSavedData {
  const cleaned = removeUndefinedDeep(raw || {});
  const out: UserSavedData = { userId };

  const shortcutSymbols = sanitizeStringArray(cleaned.shortcutSymbols, 200, 32);
  if (shortcutSymbols) out.shortcutSymbols = shortcutSymbols;

  if (Array.isArray(cleaned.customAssets)) {
    out.customAssets = cleaned.customAssets
      .filter((a) => a && typeof a === 'object' && typeof a.symbol === 'string')
      .slice(0, 500);
  }

  if (typeof cleaned.activeTab === 'string' && VALID_ACTIVE_TABS.has(cleaned.activeTab)) {
    out.activeTab = cleaned.activeTab;
  }

  const utcOffsetHours = clampNumber(cleaned.utcOffsetHours, -14, 14);
  if (utcOffsetHours !== undefined) out.utcOffsetHours = utcOffsetHours;

  if (typeof cleaned.language === 'string' && VALID_LANGUAGES.has(cleaned.language)) {
    out.language = cleaned.language as 'fr' | 'en';
  }

  const newsTickers = sanitizeStringArray(cleaned.newsTickers, 100, 32);
  if (newsTickers) out.newsTickers = newsTickers;

  if (typeof cleaned.newsSource === 'string' && VALID_NEWS_SOURCES.has(cleaned.newsSource)) {
    out.newsSource = cleaned.newsSource;
  }

  const deletedJournalIds = sanitizeStringArray(cleaned.deletedJournalIds, 1000, 128) || [];
  const deletedJournalSet = new Set(deletedJournalIds);
  if (deletedJournalIds.length > 0 || Array.isArray(cleaned.deletedJournalIds)) {
    out.deletedJournalIds = deletedJournalIds;
  }

  if (Array.isArray(cleaned.journalEntries)) {
    out.journalEntries = cleaned.journalEntries.filter(
      (e) => e && typeof e === 'object' && typeof e.id === 'string' && !deletedJournalSet.has(e.id)
    );
  }

  const deletedPortfolioIds = sanitizeStringArray(cleaned.deletedPortfolioIds, 1000, 128) || [];
  const deletedPortfolioSet = new Set(deletedPortfolioIds);
  if (deletedPortfolioIds.length > 0 || Array.isArray(cleaned.deletedPortfolioIds)) {
    out.deletedPortfolioIds = deletedPortfolioIds;
  }

  if (Array.isArray(cleaned.portfolioStocks)) {
    out.portfolioStocks = cleaned.portfolioStocks.filter(
      (s) => s && typeof s === 'object' && typeof s.id === 'string' && !deletedPortfolioSet.has(s.id)
    );
  }

  if (typeof cleaned.activeAssetSymbol === 'string' && cleaned.activeAssetSymbol.trim().length > 0) {
    out.activeAssetSymbol = cleaned.activeAssetSymbol.trim().slice(0, 32);
  }

  if (typeof cleaned.timeframe === 'string' && VALID_TIMEFRAMES.has(cleaned.timeframe)) {
    out.timeframe = cleaned.timeframe;
  }

  if (typeof cleaned.feedSource === 'string' && VALID_FEED_SOURCES.has(cleaned.feedSource)) {
    out.feedSource = cleaned.feedSource;
  }

  if (cleaned.indicators && typeof cleaned.indicators === 'object' && !Array.isArray(cleaned.indicators)) {
    out.indicators = cleaned.indicators;
  }

  if (typeof cleaned.macroViewMode === 'string' && VALID_MACRO_VIEW_MODES.has(cleaned.macroViewMode)) {
    out.macroViewMode = cleaned.macroViewMode;
  }

  const macroImpacts = sanitizeStringArray(cleaned.macroImpacts, 10, 16);
  if (macroImpacts) out.macroImpacts = macroImpacts;

  const macroCurrencies = sanitizeStringArray(cleaned.macroCurrencies, 30, 16);
  if (macroCurrencies) out.macroCurrencies = macroCurrencies;

  if (typeof cleaned.macroSelectedMonth === 'string' && YEAR_MONTH_RE.test(cleaned.macroSelectedMonth)) {
    out.macroSelectedMonth = cleaned.macroSelectedMonth;
  }

  if (typeof cleaned.journalViewMode === 'string' && VALID_JOURNAL_VIEW_MODES.has(cleaned.journalViewMode)) {
    out.journalViewMode = cleaned.journalViewMode;
  }

  if (typeof cleaned.journalPeriodFilter === 'string' && VALID_JOURNAL_PERIODS.has(cleaned.journalPeriodFilter)) {
    out.journalPeriodFilter = cleaned.journalPeriodFilter;
  }

  if (typeof cleaned.journalFilterStatus === 'string' && VALID_JOURNAL_STATUS.has(cleaned.journalFilterStatus)) {
    out.journalFilterStatus = cleaned.journalFilterStatus;
  }

  if (typeof cleaned.journalSelectedMonth === 'string' && YEAR_MONTH_RE.test(cleaned.journalSelectedMonth)) {
    out.journalSelectedMonth = cleaned.journalSelectedMonth;
  }

  if (typeof cleaned.portfolioDisplayCurrency === 'string' && cleaned.portfolioDisplayCurrency.trim().length > 0) {
    out.portfolioDisplayCurrency = cleaned.portfolioDisplayCurrency.trim().slice(0, 16);
  }

  if (typeof cleaned.portfolioTypeFilter === 'string' && VALID_PORTFOLIO_TYPES.has(cleaned.portfolioTypeFilter)) {
    out.portfolioTypeFilter = cleaned.portfolioTypeFilter;
  }

  if (typeof cleaned.portfolioViewMode === 'string' && cleaned.portfolioViewMode.trim().length > 0) {
    out.portfolioViewMode = cleaned.portfolioViewMode.trim().slice(0, 24);
  }

  if (typeof cleaned.taxActiveSubTab === 'string' && VALID_TAX_TABS.has(cleaned.taxActiveSubTab)) {
    out.taxActiveSubTab = cleaned.taxActiveSubTab;
  }

  if (cleaned.taxChecklist && typeof cleaned.taxChecklist === 'object' && !Array.isArray(cleaned.taxChecklist)) {
    const entries = Object.entries(cleaned.taxChecklist)
      .filter(([k, v]) => typeof k === 'string' && typeof v === 'boolean')
      .slice(0, 500);
    out.taxChecklist = Object.fromEntries(entries);
  }

  const taxAssetValue = clampNumber(cleaned.taxAssetValue, 0, 1_000_000_000_000);
  if (taxAssetValue !== undefined) out.taxAssetValue = taxAssetValue;

  const taxCashNeeded = clampNumber(cleaned.taxCashNeeded, 0, 1_000_000_000_000);
  if (taxCashNeeded !== undefined) out.taxCashNeeded = taxCashNeeded;

  const taxHoldInitialCapital = clampNumber(cleaned.taxHoldInitialCapital, 0, 1_000_000_000_000);
  if (taxHoldInitialCapital !== undefined) out.taxHoldInitialCapital = taxHoldInitialCapital;

  if (cleaned.notifPrefs && typeof cleaned.notifPrefs === 'object' && !Array.isArray(cleaned.notifPrefs)) {
    const np = cleaned.notifPrefs as Record<string, any>;
    const lead = Number(np.macroLeadMinutes);
    const validLead: 5 | 15 | 30 | 60 =
      lead === 5 || lead === 15 || lead === 30 || lead === 60 ? lead : 15;
    out.notifPrefs = {
      enabled: Boolean(np.enabled),
      macroEnabled: np.macroEnabled !== false,
      macroLeadMinutes: validLead,
      newsEnabled: np.newsEnabled !== false,
      newsSources: sanitizeStringArray(np.newsSources, 20, 32) || [],
    };
  }

  if (typeof cleaned.createdAt === 'string') out.createdAt = cleaned.createdAt;
  if (typeof cleaned.updatedAt === 'string') out.updatedAt = cleaned.updatedAt;

  return out;
}

/**
 * Reconciles Google Drive data with current in-memory edits, respecting deletion tombstones.
 */
export function mergeDriveData(
  userId: string,
  driveRaw: UserSavedData,
  memoryRaw: UserSavedData | null
): UserSavedData {
  const drive = normalizeUserSavedData(userId, driveRaw);
  if (!memoryRaw) return drive;
  const memory = normalizeUserSavedData(userId, memoryRaw);

  const deletedJournalSet = new Set<string>([
    ...(drive.deletedJournalIds || []),
    ...(memory.deletedJournalIds || []),
  ]);

  const deletedPortfolioSet = new Set<string>([
    ...(drive.deletedPortfolioIds || []),
    ...(memory.deletedPortfolioIds || []),
  ]);

  const mergedJournalMap = new Map<string, TradingJournalEntry>();
  (drive.journalEntries || [])
    .filter((e) => !deletedJournalSet.has(e.id))
    .forEach((e) => mergedJournalMap.set(e.id, e));
  (memory.journalEntries || [])
    .filter((e) => !deletedJournalSet.has(e.id) && !mergedJournalMap.has(e.id))
    .forEach((e) => mergedJournalMap.set(e.id, e));

  const mergedPortfolioMap = new Map<string, StockPortfolioItem>();
  (drive.portfolioStocks || [])
    .filter((s) => !deletedPortfolioSet.has(s.id))
    .forEach((s) => mergedPortfolioMap.set(s.id, s));
  (memory.portfolioStocks || [])
    .filter((s) => !deletedPortfolioSet.has(s.id) && !mergedPortfolioMap.has(s.id))
    .forEach((s) => mergedPortfolioMap.set(s.id, s));

  const mergedCustomAssetsMap = new Map<string, Asset>();
  (drive.customAssets || []).forEach((a) => {
    if (a?.symbol) mergedCustomAssetsMap.set(a.symbol, a);
  });
  (memory.customAssets || []).forEach((a) => {
    if (a?.symbol && !mergedCustomAssetsMap.has(a.symbol)) {
      mergedCustomAssetsMap.set(a.symbol, a);
    }
  });

  const driveTime = Date.parse(String(drive.updatedAt || '')) || 0;
  const memoryTime = Date.parse(String(memory.updatedAt || '')) || 0;
  const base = memoryTime > driveTime ? { ...drive, ...memory } : { ...memory, ...drive };

  const primaryShortcuts = memoryTime > driveTime ? memory.shortcutSymbols : drive.shortcutSymbols;
  const secondaryShortcuts = memoryTime > driveTime ? drive.shortcutSymbols : memory.shortcutSymbols;
  const mergedShortcuts =
    primaryShortcuts || secondaryShortcuts
      ? Array.from(new Set([...(primaryShortcuts || []), ...(secondaryShortcuts || [])]))
      : undefined;

  const mergedTaxChecklist =
    drive.taxChecklist || memory.taxChecklist
      ? memoryTime > driveTime
        ? { ...(drive.taxChecklist || {}), ...(memory.taxChecklist || {}) }
        : { ...(memory.taxChecklist || {}), ...(drive.taxChecklist || {}) }
      : undefined;

  return normalizeUserSavedData(userId, {
    ...base,
    userId,
    shortcutSymbols: mergedShortcuts,
    customAssets: mergedCustomAssetsMap.size > 0 ? Array.from(mergedCustomAssetsMap.values()) : undefined,
    taxChecklist: mergedTaxChecklist,
    journalEntries: Array.from(mergedJournalMap.values()),
    deletedJournalIds: Array.from(deletedJournalSet).slice(-1000),
    portfolioStocks: Array.from(mergedPortfolioMap.values()),
    deletedPortfolioIds: Array.from(deletedPortfolioSet).slice(-1000),
    createdAt: drive.createdAt || memory.createdAt,
    updatedAt: driveTime >= memoryTime ? drive.updatedAt : memory.updatedAt,
  });
}
