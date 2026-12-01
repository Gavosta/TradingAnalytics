import {
  db,
  auth,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  handleFirestoreError,
  isFirestoreQuotaError,
  OperationType,
} from './firebase';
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
  createdAt?: any;
  updatedAt?: any;
}

export interface SyncResult {
  ok: boolean;
  mode: 'cloud' | 'local' | 'quota';
  data: UserSavedData;
  syncedAt: Date;
  error?: string;
}

// Strict allowlist matching firebase-blueprint.json & firestore.rules
const VALID_ACTIVE_TABS = new Set(['chart', 'news', 'macro', 'journal', 'portfolio', 'fiscal']);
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
const FIRESTORE_SAFE_BYTE_LIMIT = 820_000;

// In-Memory Fast L1 Cache & State Tracking
const memoryCache = new Map<string, { data: UserSavedData; timestamp: number }>();
const pendingSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const pendingSaveResolvers = new Map<string, Array<(ok: boolean) => void>>();
const pendingPayloads = new Map<string, UserSavedData>();
const knownExistingUsers = new Set<string>();

let isQuotaExceeded = false;

function isPermissionError(err: unknown): boolean {
  if (!err) return false;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code = typeof (err as any)?.code === 'string' ? (err as any).code.toLowerCase() : '';
  return code.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

function normalizeTimestampToIso(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as any)?.toDate === 'function') {
    try {
      return (val as any).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof (val as any)?.seconds === 'number') {
    return new Date((val as any).seconds * 1000).toISOString();
  }
  return undefined;
}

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
 * Normalizes and validates payload fields against firebase-blueprint.json & firestore.rules constraints.
 */
export function normalizeUserSavedData(userId: string, raw: UserSavedData): UserSavedData {
  const cleaned = removeUndefinedDeep(raw || {});
  const out: UserSavedData = { userId };

  const shortcutSymbols = sanitizeStringArray(cleaned.shortcutSymbols, 100, 32);
  if (shortcutSymbols) out.shortcutSymbols = shortcutSymbols;

  if (Array.isArray(cleaned.customAssets)) {
    out.customAssets = cleaned.customAssets
      .filter((a) => a && typeof a === 'object' && typeof a.symbol === 'string')
      .slice(0, 250);
  }

  if (typeof cleaned.activeTab === 'string' && VALID_ACTIVE_TABS.has(cleaned.activeTab)) {
    out.activeTab = cleaned.activeTab;
  }

  const utcOffsetHours = clampNumber(cleaned.utcOffsetHours, -14, 14);
  if (utcOffsetHours !== undefined) out.utcOffsetHours = utcOffsetHours;

  if (typeof cleaned.language === 'string' && VALID_LANGUAGES.has(cleaned.language)) {
    out.language = cleaned.language as 'fr' | 'en';
  }

  const newsTickers = sanitizeStringArray(cleaned.newsTickers, 50, 32);
  if (newsTickers) out.newsTickers = newsTickers;

  if (typeof cleaned.newsSource === 'string' && VALID_NEWS_SOURCES.has(cleaned.newsSource)) {
    out.newsSource = cleaned.newsSource;
  }

  const deletedJournalIds = sanitizeStringArray(cleaned.deletedJournalIds, 500, 128) || [];
  const deletedJournalSet = new Set(deletedJournalIds);
  if (deletedJournalIds.length > 0) {
    out.deletedJournalIds = deletedJournalIds;
  } else if (Array.isArray(cleaned.deletedJournalIds)) {
    out.deletedJournalIds = [];
  }

  if (Array.isArray(cleaned.journalEntries)) {
    out.journalEntries = cleaned.journalEntries
      .filter((e) => e && typeof e === 'object' && typeof e.id === 'string' && !deletedJournalSet.has(e.id))
      .slice(0, 1000);
  }

  const deletedPortfolioIds = sanitizeStringArray(cleaned.deletedPortfolioIds, 500, 128) || [];
  const deletedPortfolioSet = new Set(deletedPortfolioIds);
  if (deletedPortfolioIds.length > 0) {
    out.deletedPortfolioIds = deletedPortfolioIds;
  } else if (Array.isArray(cleaned.deletedPortfolioIds)) {
    out.deletedPortfolioIds = [];
  }

  if (Array.isArray(cleaned.portfolioStocks)) {
    out.portfolioStocks = cleaned.portfolioStocks
      .filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && !deletedPortfolioSet.has(s.id))
      .slice(0, 500);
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
    const entries = Object.entries(cleaned.indicators).slice(0, 20);
    out.indicators = Object.fromEntries(entries);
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
      .slice(0, 200);
    out.taxChecklist = Object.fromEntries(entries);
  }

  const taxAssetValue = clampNumber(cleaned.taxAssetValue, 0, 1_000_000_000_000);
  if (taxAssetValue !== undefined) out.taxAssetValue = taxAssetValue;

  const taxCashNeeded = clampNumber(cleaned.taxCashNeeded, 0, 1_000_000_000_000);
  if (taxCashNeeded !== undefined) out.taxCashNeeded = taxCashNeeded;

  const taxHoldInitialCapital = clampNumber(cleaned.taxHoldInitialCapital, 0, 1_000_000_000_000);
  if (taxHoldInitialCapital !== undefined) out.taxHoldInitialCapital = taxHoldInitialCapital;

  const createdIso = normalizeTimestampToIso(cleaned.createdAt);
  if (createdIso) out.createdAt = createdIso;

  const updatedIso = normalizeTimestampToIso(cleaned.updatedAt);
  if (updatedIso) out.updatedAt = updatedIso;

  return out;
}

/**
 * Ensures Firestore payload stays strictly under the 1 MiB document size limit by stripping large inline Base64 screenshots if needed.
 */
function enforceFirestoreSizeBudget(data: UserSavedData): UserSavedData {
  const clone: UserSavedData = { ...data };
  const serializedSize = (obj: unknown) => {
    try {
      return new Blob([JSON.stringify(obj)]).size;
    } catch {
      return JSON.stringify(obj).length * 2;
    }
  };

  if (serializedSize(clone) <= FIRESTORE_SAFE_BYTE_LIMIT) {
    return clone;
  }

  if (Array.isArray(clone.journalEntries)) {
    const trimmed = clone.journalEntries.map((entry) => ({
      ...entry,
      screenshots: Array.isArray(entry.screenshots)
        ? entry.screenshots.filter((src) => typeof src === 'string' && !src.startsWith('data:image/') && src.length < 1024)
        : [],
    }));
    clone.journalEntries = trimmed;
  }

  if (serializedSize(clone) > FIRESTORE_SAFE_BYTE_LIMIT && Array.isArray(clone.journalEntries)) {
    clone.journalEntries = clone.journalEntries.slice(0, 500);
  }

  return clone;
}

function readLocalStorageUserBundle(userId: string): UserSavedData | null {
  let localData: UserSavedData | null = null;
  let hasAnyLocalData = false;
  try {
    const localSaved = localStorage.getItem(`trading_app_user_cloud_data_${userId}`);
    if (localSaved) {
      localData = JSON.parse(localSaved);
      if (localData && typeof localData === 'object') {
        hasAnyLocalData = true;
      }
    }
  } catch {
    // ignore
  }

  try {
    const userJournalSaved = localStorage.getItem(`trading_journal_entries_${userId}`);
    const journalSaved = userJournalSaved || (!hasAnyLocalData ? localStorage.getItem('trading_journal_entries_v2') : null);
    const journalBackup = !hasAnyLocalData && !userJournalSaved ? localStorage.getItem('trading_journal_entries_permanent_backup') : null;
    const deletedJournalRaw = localStorage.getItem(`trading_deleted_journal_ids_${userId}`);

    const userPortfolioSaved = localStorage.getItem(`stock_portfolio_${userId}`);
    const portfolioSaved = userPortfolioSaved || (!hasAnyLocalData ? localStorage.getItem('stock_portfolio_v2') : null);
    const portfolioBackup = !hasAnyLocalData && !userPortfolioSaved ? localStorage.getItem('stock_portfolio_permanent_backup') : null;
    const deletedPortfolioRaw = localStorage.getItem(`trading_deleted_portfolio_ids_${userId}`);

    if (!journalSaved && !journalBackup && !deletedJournalRaw && !portfolioSaved && !portfolioBackup && !deletedPortfolioRaw && !hasAnyLocalData) {
      return null;
    }

    if (!localData) localData = {};

    const deletedJournalSet = new Set<string>(
      Array.isArray(localData.deletedJournalIds) ? localData.deletedJournalIds : []
    );
    if (deletedJournalRaw) {
      try {
        const parsedDel = JSON.parse(deletedJournalRaw);
        if (Array.isArray(parsedDel) && parsedDel.length > 0) {
          hasAnyLocalData = true;
          parsedDel.forEach((id) => typeof id === 'string' && deletedJournalSet.add(id));
        }
      } catch {}
    }
    if (deletedJournalSet.size > 0) {
      localData.deletedJournalIds = Array.from(deletedJournalSet).slice(-500);
    }

    const collectedJournal: TradingJournalEntry[] = Array.isArray(localData.journalEntries)
      ? localData.journalEntries.filter((e) => e && e.id && !deletedJournalSet.has(e.id))
      : [];
    const journalIds = new Set(collectedJournal.map((e) => e.id));

    for (const rawStr of [journalSaved, journalBackup]) {
      if (!rawStr) continue;
      try {
        const parsed = JSON.parse(rawStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          hasAnyLocalData = true;
          parsed.forEach((e) => {
            if (e && e.id && !deletedJournalSet.has(e.id) && !journalIds.has(e.id)) {
              collectedJournal.push(e);
              journalIds.add(e.id);
            }
          });
        }
      } catch {}
    }
    if (collectedJournal.length > 0 || Array.isArray(localData.journalEntries)) {
      localData.journalEntries = collectedJournal;
    }

    const deletedPortfolioSet = new Set<string>(
      Array.isArray(localData.deletedPortfolioIds) ? localData.deletedPortfolioIds : []
    );
    if (deletedPortfolioRaw) {
      try {
        const parsedDel = JSON.parse(deletedPortfolioRaw);
        if (Array.isArray(parsedDel) && parsedDel.length > 0) {
          hasAnyLocalData = true;
          parsedDel.forEach((id) => typeof id === 'string' && deletedPortfolioSet.add(id));
        }
      } catch {}
    }
    if (deletedPortfolioSet.size > 0) {
      localData.deletedPortfolioIds = Array.from(deletedPortfolioSet).slice(-500);
    }

    const collectedPortfolio: StockPortfolioItem[] = Array.isArray(localData.portfolioStocks)
      ? localData.portfolioStocks.filter((s) => s && s.id && !deletedPortfolioSet.has(s.id))
      : [];
    const portfolioIds = new Set(collectedPortfolio.map((s) => s.id));

    for (const rawStr of [portfolioSaved, portfolioBackup]) {
      if (!rawStr) continue;
      try {
        const parsed = JSON.parse(rawStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          hasAnyLocalData = true;
          parsed.forEach((s) => {
            if (s && s.id && !deletedPortfolioSet.has(s.id) && !portfolioIds.has(s.id)) {
              collectedPortfolio.push(s);
              portfolioIds.add(s.id);
            }
          });
        }
      } catch {}
    }
    if (collectedPortfolio.length > 0 || Array.isArray(localData.portfolioStocks)) {
      localData.portfolioStocks = collectedPortfolio;
    }
  } catch {
    // ignore
  }

  return hasAnyLocalData ? localData : null;
}

export function persistUserBundleToLocalStorage(userId: string, data: UserSavedData): void {
  try {
    localStorage.setItem(`trading_app_user_cloud_data_${userId}`, JSON.stringify(data));

    if (Array.isArray(data.journalEntries)) {
      localStorage.setItem(`trading_journal_entries_${userId}`, JSON.stringify(data.journalEntries));
      localStorage.setItem('trading_journal_entries_v2', JSON.stringify(data.journalEntries));
      localStorage.setItem('trading_journal_entries_permanent_backup', JSON.stringify(data.journalEntries));
    }
    if (Array.isArray(data.deletedJournalIds)) {
      localStorage.setItem(`trading_deleted_journal_ids_${userId}`, JSON.stringify(data.deletedJournalIds));
    }
    if (Array.isArray(data.portfolioStocks)) {
      localStorage.setItem(`stock_portfolio_${userId}`, JSON.stringify(data.portfolioStocks));
      localStorage.setItem('stock_portfolio_v2', JSON.stringify(data.portfolioStocks));
      localStorage.setItem('stock_portfolio_permanent_backup', JSON.stringify(data.portfolioStocks));
    }
    if (Array.isArray(data.deletedPortfolioIds)) {
      localStorage.setItem(`trading_deleted_portfolio_ids_${userId}`, JSON.stringify(data.deletedPortfolioIds));
    }
    if (Array.isArray(data.shortcutSymbols)) {
      localStorage.setItem('trading_app_shortcut_symbols', JSON.stringify(data.shortcutSymbols));
    }
    if (Array.isArray(data.customAssets) && data.customAssets.length > 0) {
      localStorage.setItem('trading_app_custom_assets_v1', JSON.stringify(data.customAssets));
    }
    if (data.activeAssetSymbol) {
      localStorage.setItem('trading_app_active_asset_symbol', data.activeAssetSymbol);
    }
    if (data.timeframe) {
      localStorage.setItem('trading_app_active_timeframe', data.timeframe);
    }
    if (data.activeTab) {
      localStorage.setItem('trading_app_active_tab', data.activeTab);
    }
    if (data.feedSource) {
      localStorage.setItem('trading_app_feed_source', data.feedSource);
    }
    if (data.indicators) {
      localStorage.setItem('trading_app_indicators', JSON.stringify(data.indicators));
    }
    if (typeof data.utcOffsetHours === 'number') {
      localStorage.setItem('trading_app_utc_offset', String(data.utcOffsetHours));
    }
    if (data.language) {
      localStorage.setItem('trading_app_language', data.language);
    }
    if (Array.isArray(data.newsTickers)) {
      localStorage.setItem('trading_app_news_tickers', JSON.stringify(data.newsTickers));
    }
    if (data.newsSource) {
      localStorage.setItem('trading_app_news_source', data.newsSource);
    }
    if (data.macroViewMode) {
      localStorage.setItem('trading_app_macro_view_mode', data.macroViewMode);
    }
    if (Array.isArray(data.macroImpacts)) {
      localStorage.setItem('trading_app_macro_impacts', JSON.stringify(data.macroImpacts));
    }
    if (Array.isArray(data.macroCurrencies)) {
      localStorage.setItem('trading_app_macro_currencies', JSON.stringify(data.macroCurrencies));
    }
    if (data.macroSelectedMonth) {
      localStorage.setItem('trading_app_macro_month', data.macroSelectedMonth);
    }
    if (data.taxChecklist) {
      localStorage.setItem('trading_app_tax_checklist', JSON.stringify(data.taxChecklist));
    }
  } catch {
    // ignore storage quota issues
  }
}

/**
 * Bi-directional reconciliation respecting deletion tombstones and newer timestamps.
 */
export function mergeCloudAndLocalData(
  userId: string,
  cloudRaw: UserSavedData,
  localRaw: UserSavedData | null
): UserSavedData {
  const cloud = normalizeUserSavedData(userId, cloudRaw);
  if (!localRaw) return cloud;
  const local = normalizeUserSavedData(userId, localRaw);

  const deletedJournalSet = new Set<string>([
    ...(cloud.deletedJournalIds || []),
    ...(local.deletedJournalIds || []),
  ]);

  const deletedPortfolioSet = new Set<string>([
    ...(cloud.deletedPortfolioIds || []),
    ...(local.deletedPortfolioIds || []),
  ]);

  const cloudJournals = (cloud.journalEntries || []).filter((e) => !deletedJournalSet.has(e.id));
  const mergedJournalMap = new Map<string, TradingJournalEntry>();
  cloudJournals.forEach((e) => mergedJournalMap.set(e.id, e));
  (local.journalEntries || []).forEach((le) => {
    if (!deletedJournalSet.has(le.id) && !mergedJournalMap.has(le.id)) {
      mergedJournalMap.set(le.id, le);
    }
  });

  const cloudPortfolio = (cloud.portfolioStocks || []).filter((s) => !deletedPortfolioSet.has(s.id));
  const mergedPortfolioMap = new Map<string, StockPortfolioItem>();
  cloudPortfolio.forEach((s) => mergedPortfolioMap.set(s.id, s));
  (local.portfolioStocks || []).forEach((ls) => {
    if (!deletedPortfolioSet.has(ls.id) && !mergedPortfolioMap.has(ls.id)) {
      mergedPortfolioMap.set(ls.id, ls);
    }
  });

  const cloudTime = Date.parse(String(cloud.updatedAt || '')) || 0;
  const localTime = Date.parse(String(local.updatedAt || '')) || 0;
  const base = localTime > cloudTime ? { ...cloud, ...local } : { ...local, ...cloud };

  return normalizeUserSavedData(userId, {
    ...base,
    userId,
    journalEntries: Array.from(mergedJournalMap.values()),
    deletedJournalIds: Array.from(deletedJournalSet).slice(-500),
    portfolioStocks: Array.from(mergedPortfolioMap.values()),
    deletedPortfolioIds: Array.from(deletedPortfolioSet).slice(-500),
    createdAt: cloud.createdAt || local.createdAt,
    updatedAt: cloudTime >= localTime ? cloud.updatedAt : local.updatedAt,
  });
}

async function writeToFirestore(userId: string, normalized: UserSavedData): Promise<boolean> {
  const path = `users/${userId}`;
  const bounded = enforceFirestoreSizeBudget(normalized);

  // Strip ISO createdAt/updatedAt strings before replacing with serverTimestamp()
  const { createdAt: _ignoredCreated, updatedAt: _ignoredUpdated, ...payloadFields } = bounded;
  const userDocRef = doc(db, 'users', userId);

  const buildFirestoreDoc = (includeCreatedAt: boolean) => ({
    ...payloadFields,
    userId,
    updatedAt: serverTimestamp(),
    ...(includeCreatedAt ? { createdAt: serverTimestamp() } : {}),
  });

  try {
    let isCreate = !knownExistingUsers.has(userId);
    if (isCreate) {
      try {
        const snap = await getDocFromServer(userDocRef);
        if (snap.exists()) {
          knownExistingUsers.add(userId);
          isCreate = false;
        }
      } catch (checkErr) {
        if (isFirestoreQuotaError(checkErr)) {
          throw checkErr;
        }
        // If offline check fails, fall back to cached getDoc
        const cachedSnap = await getDoc(userDocRef).catch(() => null);
        if (cachedSnap?.exists()) {
          knownExistingUsers.add(userId);
          isCreate = false;
        }
      }
    }

    await setDoc(userDocRef, buildFirestoreDoc(isCreate), { merge: true });
    knownExistingUsers.add(userId);
    return true;
  } catch (err: any) {
    if (isFirestoreQuotaError(err)) {
      isQuotaExceeded = true;
      console.warn('[Persistence] Quota limit reached - trades & portfolio saved to LocalStorage.');
      return true;
    }

    // Retry once without createdAt if a concurrent create raced
    if (isPermissionError(err)) {
      try {
        const snap = await getDocFromServer(userDocRef);
        if (snap.exists()) {
          knownExistingUsers.add(userId);
          await setDoc(userDocRef, buildFirestoreDoc(false), { merge: true });
          return true;
        }
      } catch (retryErr) {
        if (isFirestoreQuotaError(retryErr)) {
          isQuotaExceeded = true;
          return true;
        }
        handleFirestoreError(retryErr, OperationType.WRITE, path);
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }

    console.warn('[Persistence] Firestore write error:', err?.message || err);
    return false;
  }
}

export function isFirebaseCloudUser(userId?: string | null): boolean {
  return Boolean(userId && auth.currentUser && auth.currentUser.uid === userId);
}

/**
 * Load user data document from Firestore (0ms L1 Memory & L2 LocalStorage cache + Firestore fetch)
 */
export async function loadUserData(
  userId: string,
  options?: { bypassCache?: boolean }
): Promise<UserSavedData | null> {
  const cacheKey = `user_data_${userId}`;

  if (!options?.bypassCache) {
    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < 10000) {
      return cached.data;
    }
  }

  const localData = readLocalStorageUserBundle(userId);

  if (isQuotaExceeded || !isFirebaseCloudUser(userId)) {
    return localData ? normalizeUserSavedData(userId, localData) : null;
  }

  const path = `users/${userId}`;
  try {
    const userDocRef = doc(db, 'users', userId);
    const snap = options?.bypassCache
      ? await getDocFromServer(userDocRef).catch(() => getDoc(userDocRef))
      : await getDoc(userDocRef);

    if (snap.exists()) {
      knownExistingUsers.add(userId);
      const rawCloud = snap.data() as UserSavedData;
      const merged = mergeCloudAndLocalData(userId, rawCloud, localData);

      memoryCache.set(cacheKey, { data: merged, timestamp: Date.now() });
      persistUserBundleToLocalStorage(userId, merged);
      return merged;
    }
  } catch (err: any) {
    if (isFirestoreQuotaError(err)) {
      isQuotaExceeded = true;
      console.warn('[Persistence] Quota limit active - using local storage sync mode.');
    } else if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, path);
    } else {
      console.warn('[Persistence] Firestore read notice:', err?.message || err);
    }
  }

  return localData ? normalizeUserSavedData(userId, localData) : null;
}

/**
 * Save / Update user data document in Firestore (supports immediate flush or single-stage debounce)
 */
export async function saveUserData(
  userId: string,
  data: UserSavedData,
  options?: { immediate?: boolean }
): Promise<boolean> {
  const normalized = normalizeUserSavedData(userId, {
    ...data,
    userId,
    updatedAt: new Date().toISOString(),
  });

  memoryCache.set(`user_data_${userId}`, { data: normalized, timestamp: Date.now() });
  persistUserBundleToLocalStorage(userId, normalized);

  if (isQuotaExceeded || !isFirebaseCloudUser(userId)) {
    return true;
  }

  pendingPayloads.set(userId, normalized);

  if (options?.immediate) {
    if (pendingSaveTimers.has(userId)) {
      clearTimeout(pendingSaveTimers.get(userId));
      pendingSaveTimers.delete(userId);
    }
    const existingResolvers = pendingSaveResolvers.get(userId) || [];
    pendingSaveResolvers.delete(userId);
    pendingPayloads.delete(userId);

    const ok = await writeToFirestore(userId, normalized);
    existingResolvers.forEach((res) => res(ok));
    return ok;
  }

  return new Promise((resolve) => {
    if (pendingSaveTimers.has(userId)) {
      clearTimeout(pendingSaveTimers.get(userId));
    }

    const resolvers = pendingSaveResolvers.get(userId) || [];
    resolvers.push(resolve);
    pendingSaveResolvers.set(userId, resolvers);

    const timer = setTimeout(async () => {
      pendingSaveTimers.delete(userId);
      const latestPayload = pendingPayloads.get(userId) || normalized;
      pendingPayloads.delete(userId);
      const waitingResolvers = pendingSaveResolvers.get(userId) || [];
      pendingSaveResolvers.delete(userId);

      try {
        const ok = await writeToFirestore(userId, latestPayload);
        waitingResolvers.forEach((res) => res(ok));
      } catch (err) {
        waitingResolvers.forEach((res) => res(false));
        console.error('Deferred Firestore save error:', err);
      }
    }, 650);

    pendingSaveTimers.set(userId, timer);
  });
}

/**
 * Flush any debounced writes synchronously/immediately (used on beforeunload & sign-out)
 */
export async function flushPendingSaves(userId: string, fallbackPayload?: UserSavedData): Promise<boolean> {
  const payload = pendingPayloads.get(userId) || fallbackPayload;
  if (!payload) return true;
  return saveUserData(userId, payload, { immediate: true });
}

/**
 * Full bi-directional cloud synchronization:
 * 1. Pulls latest server doc (bypassing 10s cache)
 * 2. Reconciles tombstones & unique entries between server and local state
 * 3. Pushes reconciled state immediately to Firestore & L2 localStorage
 */
export async function syncUserDataNow(userId: string, localPayload: UserSavedData): Promise<SyncResult> {
  const normalizedLocal = normalizeUserSavedData(userId, {
    ...localPayload,
    userId,
    updatedAt: new Date().toISOString(),
  });

  if (isQuotaExceeded) {
    persistUserBundleToLocalStorage(userId, normalizedLocal);
    memoryCache.set(`user_data_${userId}`, { data: normalizedLocal, timestamp: Date.now() });
    return {
      ok: true,
      mode: 'quota',
      data: normalizedLocal,
      syncedAt: new Date(),
    };
  }

  if (!isFirebaseCloudUser(userId)) {
    persistUserBundleToLocalStorage(userId, normalizedLocal);
    memoryCache.set(`user_data_${userId}`, { data: normalizedLocal, timestamp: Date.now() });
    return {
      ok: true,
      mode: 'local',
      data: normalizedLocal,
      syncedAt: new Date(),
    };
  }

  const path = `users/${userId}`;
  try {
    const userDocRef = doc(db, 'users', userId);
    let reconciled = normalizedLocal;

    const snap = await getDocFromServer(userDocRef).catch(() => getDoc(userDocRef));
    if (snap.exists()) {
      knownExistingUsers.add(userId);
      const cloudData = snap.data() as UserSavedData;
      reconciled = mergeCloudAndLocalData(userId, cloudData, normalizedLocal);
      reconciled.updatedAt = new Date().toISOString();
    }

    const ok = await saveUserData(userId, reconciled, { immediate: true });
    return {
      ok,
      mode: isQuotaExceeded ? 'quota' : 'cloud',
      data: reconciled,
      syncedAt: new Date(),
      error: ok ? undefined : 'Échec de synchronisation avec Firestore.',
    };
  } catch (err: any) {
    if (isFirestoreQuotaError(err)) {
      isQuotaExceeded = true;
      persistUserBundleToLocalStorage(userId, normalizedLocal);
      return {
        ok: true,
        mode: 'quota',
        data: normalizedLocal,
        syncedAt: new Date(),
      };
    }
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return {
      ok: false,
      mode: 'local',
      data: normalizedLocal,
      syncedAt: new Date(),
      error: err?.message || 'Erreur réseau lors de la synchronisation.',
    };
  }
}

/**
 * Real-time listener for user data in Firestore
 */
export function subscribeUserData(
  userId: string,
  onData: (data: UserSavedData) => void,
  onError?: (err: Error) => void
): () => void {
  if (isQuotaExceeded || !isFirebaseCloudUser(userId)) {
    return () => {};
  }

  const path = `users/${userId}`;
  try {
    const userDocRef = doc(db, 'users', userId);
    return onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.metadata.hasPendingWrites) {
          return;
        }
        if (snap.exists()) {
          knownExistingUsers.add(userId);
          const rawCloud = snap.data() as UserSavedData;
          const normalized = normalizeUserSavedData(userId, rawCloud);
          memoryCache.set(`user_data_${userId}`, { data: normalized, timestamp: Date.now() });
          persistUserBundleToLocalStorage(userId, normalized);
          onData(normalized);
        }
      },
      (err: any) => {
        if (isFirestoreQuotaError(err)) {
          isQuotaExceeded = true;
          console.warn('[Persistence] Quota limit active on listener - falling back to local mode.');
        } else if (isPermissionError(err)) {
          try {
            handleFirestoreError(err, OperationType.GET, path);
          } catch (wrappedErr: any) {
            if (onError) onError(wrappedErr);
          }
        } else {
          console.warn('[Persistence] Snapshot listener notice:', err?.message || err);
        }
      }
    );
  } catch (err: any) {
    if (isFirestoreQuotaError(err)) {
      isQuotaExceeded = true;
    } else if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    return () => {};
  }
}
