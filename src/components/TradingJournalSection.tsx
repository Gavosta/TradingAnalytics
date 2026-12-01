import React, { useState, useEffect, useMemo } from 'react';
import { TradingJournalEntry } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  BookOpen,
  Plus,
  Search,
  Trash2,
  Edit2,
  TrendingUp,
  TrendingDown,
  Upload,
  X,
  Maximize2,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Calendar as CalendarIcon,
  Layers,
  FileText,
  DollarSign,
  PieChart,
  Hash,
  ArrowUpRight,
  ArrowDownRight,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Grid,
  List as ListIcon,
  Clock,
  Sparkles,
  Calculator,
  Zap,
  Download,
  FileSpreadsheet,
  BarChart3,
  Target,
  Award,
  Activity,
  Percent,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { exportTradingJournalToCSV, downloadJournalCSV, convertJournalEntriesToCSV, downloadCSVFile } from '../utils/csvExport';
import { parseTradingJournalCSV, getTradingJournalCSVTemplate } from '../utils/csvImport';

export { downloadJournalCSV, convertJournalEntriesToCSV };

/**
 * Helper to import journal entries from a CSV string while maintaining 'id' and 'createdAt' generation logic.
 */
export function importJournalEntriesFromCSV(
  csvContent: string,
  existingEntries: TradingJournalEntry[] = []
): TradingJournalEntry[] {
  const parsed = parseTradingJournalCSV(csvContent);
  const now = Date.now();
  const newItems: TradingJournalEntry[] = parsed.map((item, index) => ({
    ...item,
    id: `j-${now}-${index}`,
    createdAt: new Date(now + index).toISOString(),
  }));
  return [...newItems, ...existingEntries];
}

interface TradingJournalSectionProps {
  entries: TradingJournalEntry[];
  onAddEntry: (entry: Omit<TradingJournalEntry, 'id' | 'createdAt'>) => void;
  onImportEntries?: (entries: Omit<TradingJournalEntry, 'id' | 'createdAt'>[]) => void;
  onUpdateEntry: (id: string, entry: Partial<TradingJournalEntry>) => void;
  onDeleteEntry: (id: string) => void;
  activeSymbol?: string;
  viewMode?: 'LIST' | 'CALENDAR' | 'STATS';
  onChangeViewMode?: (mode: 'LIST' | 'CALENDAR' | 'STATS') => void;
  periodFilter?: 'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH';
  onChangePeriodFilter?: (filter: 'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH') => void;
  filterStatus?: 'ALL' | 'WIN' | 'LOSS' | 'OPEN';
  onChangeFilterStatus?: (status: 'ALL' | 'WIN' | 'LOSS' | 'OPEN') => void;
  selectedMonthYear?: string;
  onChangeSelectedMonthYear?: (month: string) => void;
}

export const TradingJournalSection: React.FC<TradingJournalSectionProps> = ({
  entries,
  onAddEntry,
  onImportEntries,
  onUpdateEntry,
  onDeleteEntry,
  activeSymbol,
  viewMode: controlledViewMode,
  onChangeViewMode,
  periodFilter: controlledPeriodFilter,
  onChangePeriodFilter,
  filterStatus: controlledFilterStatus,
  onChangeFilterStatus,
  selectedMonthYear: controlledMonthYear,
  onChangeSelectedMonthYear,
}) => {
  const { language, t } = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // CSV Import State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<Omit<TradingJournalEntry, 'id' | 'createdAt'>[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchTarget, setSearchTarget] = useState<'ALL' | 'SYMBOL' | 'STRATEGY'>('ALL');
  const [selectedStrategyFilter, setSelectedStrategyFilter] = useState<string>('ALL');

  // Extract unique strategies and symbols from journal entries
  const availableStrategies = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      const s = e.strategy?.trim();
      if (s) set.add(s);
    });
    return Array.from(set);
  }, [entries]);

  const availableSymbols = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      const s = e.symbol?.trim().toUpperCase();
      if (s) set.add(s);
    });
    return Array.from(set);
  }, [entries]);
  const [localFilterStatus, setLocalFilterStatus] = useState<'ALL' | 'WIN' | 'LOSS' | 'OPEN'>('ALL');
  const filterStatus = controlledFilterStatus !== undefined ? controlledFilterStatus : localFilterStatus;
  const setFilterStatus = (st: 'ALL' | 'WIN' | 'LOSS' | 'OPEN') => {
    if (onChangeFilterStatus) onChangeFilterStatus(st);
    else setLocalFilterStatus(st);
  };
  
  // New Time Period & Calendar State
  const [localPeriodFilter, setLocalPeriodFilter] = useState<'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH'>('ALL');
  const periodFilter = controlledPeriodFilter !== undefined ? controlledPeriodFilter : localPeriodFilter;
  const setPeriodFilter = (pf: 'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'SPECIFIC_MONTH') => {
    if (onChangePeriodFilter) onChangePeriodFilter(pf);
    else setLocalPeriodFilter(pf);
  };

  const currentYearMonth = new Date().toISOString().substring(0, 7);
  const [localMonthYear, setLocalMonthYear] = useState<string>(currentYearMonth);
  const selectedMonthYear = controlledMonthYear !== undefined ? controlledMonthYear : localMonthYear;
  const setSelectedMonthYear = (my: string) => {
    if (onChangeSelectedMonthYear) onChangeSelectedMonthYear(my);
    else setLocalMonthYear(my);
  };

  const [localViewMode, setLocalViewMode] = useState<'LIST' | 'CALENDAR' | 'STATS'>('LIST');
  const viewMode = controlledViewMode !== undefined ? controlledViewMode : localViewMode;
  const setViewMode = (vm: 'LIST' | 'CALENDAR' | 'STATS') => {
    if (onChangeViewMode) onChangeViewMode(vm);
    else setLocalViewMode(vm);
  };

  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(null);
  const [selectedScreenshot, setSelectedScreenshot] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Equity Curve Controls State
  const [equityMetric, setEquityMetric] = useState<'PNL' | 'PIPS'>('PNL');
  const [equityScope, setEquityScope] = useState<'ALL' | 'FILTERED'>('ALL');
  const [isEquityCurveExpanded, setIsEquityCurveExpanded] = useState<boolean>(true);

  // Form State
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [symbol, setSymbol] = useState<string>(activeSymbol || '');
  const [type, setType] = useState<'BUY' | 'SELL'>('BUY');
  const [lotSize, setLotSize] = useState<number>(0.1);
  const [pips, setPips] = useState<number>(0);
  const [entryPrice, setEntryPrice] = useState<number>(0);
  const [exitPrice, setExitPrice] = useState<number>(0);
  const [pnl, setPnl] = useState<number>(0);
  const [status, setStatus] = useState<'WIN' | 'LOSS' | 'OPEN' | 'BREAKEVEN'>('OPEN');
  const [strategy, setStrategy] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [pipFactorOverride, setPipFactorOverride] = useState<number | null>(null);

  // Helper pour détecter automatiquement la valeur d'un pip selon le symbole
  const getAutoPipFactor = (sym: string) => {
    const clean = (sym || '').toUpperCase().trim();
    if (clean.includes('JPY')) {
      return { factor: 100, label: 'JPY (2ème décimale = 0.01 / pip)', code: 'JPY' };
    }
    if (
      clean.includes('XAU') ||
      clean.includes('GOLD') ||
      clean.includes('OR') ||
      clean.includes('XAG') ||
      clean.includes('SILVER')
    ) {
      return { factor: 10, label: 'Or & Métaux (1ère décimale = 0.10 / pip)', code: 'GOLD' };
    }
    if (
      clean.includes('BTC') ||
      clean.includes('ETH') ||
      clean.includes('CRYPTO') ||
      clean.includes('US30') ||
      clean.includes('NAS100') ||
      clean.includes('SP500') ||
      clean.includes('GER40') ||
      clean.includes('DAX') ||
      clean.includes('US500')
    ) {
      return { factor: 1, label: 'Indices & Crypto (Unité = 1.0 / pt)', code: 'INDICES' };
    }
    return { factor: 10000, label: 'Forex Standard (4ème décimale = 0.0001 / pip)', code: 'FOREX' };
  };

  const currentPipFactorObj = getAutoPipFactor(symbol);
  const effectivePipFactor = pipFactorOverride !== null ? pipFactorOverride : currentPipFactorObj.factor;

  // Calculs automatiques
  const directionalDelta = type === 'BUY' ? exitPrice - entryPrice : entryPrice - exitPrice;
  const computedPips = entryPrice > 0 && exitPrice > 0 ? Number((directionalDelta * effectivePipFactor).toFixed(1)) : 0;

  let computedPnl = 0;
  if (entryPrice > 0 && exitPrice > 0 && lotSize > 0) {
    if (effectivePipFactor === 10000) {
      computedPnl = Number((computedPips * lotSize * 10).toFixed(2));
    } else if (effectivePipFactor === 100) {
      computedPnl = Number(((directionalDelta / entryPrice) * 100000 * lotSize).toFixed(2));
    } else if (effectivePipFactor === 10) {
      computedPnl = Number((directionalDelta * 100 * lotSize).toFixed(2));
    } else {
      computedPnl = Number((directionalDelta * lotSize).toFixed(2));
    }
  }

  // Recalcul automatique lorsque les prix ou variables changent
  useEffect(() => {
    if (isModalOpen && entryPrice > 0 && exitPrice > 0) {
      setPips(computedPips);
      setPnl(computedPnl);
      if (computedPnl > 0 || computedPips > 0) {
        setStatus('WIN');
      } else if (computedPnl < 0 || computedPips < 0) {
        setStatus('LOSS');
      } else {
        setStatus('BREAKEVEN');
      }
    }
  }, [entryPrice, exitPrice, type, symbol, lotSize, effectivePipFactor, isModalOpen]);

  const handleApplyAutoCalc = () => {
    setPips(computedPips);
    setPnl(computedPnl);
    if (computedPnl > 0 || computedPips > 0) {
      setStatus('WIN');
    } else if (computedPnl < 0 || computedPips < 0) {
      setStatus('LOSS');
    } else {
      setStatus('BREAKEVEN');
    }
  };

  const resetForm = () => {
    setDate(new Date().toISOString().split('T')[0]);
    setSymbol(activeSymbol || '');
    setType('BUY');
    setLotSize(0.1);
    setPips(0);
    setEntryPrice(0);
    setExitPrice(0);
    setPnl(0);
    setStatus('OPEN');
    setStrategy('');
    setNotes('');
    setScreenshots([]);
    setEditingId(null);
    setPipFactorOverride(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: TradingJournalEntry) => {
    setEditingId(item.id);
    setDate(item.date);
    setSymbol(item.symbol);
    setType(item.type);
    setLotSize(item.lotSize);
    setPips(item.pips);
    setEntryPrice(item.entryPrice);
    setExitPrice(item.exitPrice);
    setPnl(item.pnl);
    setStatus(item.status);
    setStrategy(item.strategy || '');
    setNotes(item.notes || '');
    setScreenshots(item.screenshots || []);
    setIsModalOpen(true);
  };

  const handleFileUpload = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((file) => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (e) => {
          if (e.target?.result) {
            setScreenshots((prev) => [...prev, e.target!.result as string]);
          }
        };
        reader.readAsDataURL(file);
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tradeData = {
      date,
      symbol: symbol.toUpperCase().trim(),
      type,
      lotSize: Number(lotSize),
      pips: Number(pips),
      entryPrice: Number(entryPrice),
      exitPrice: Number(exitPrice),
      pnl: Number(pnl),
      status,
      strategy,
      notes,
      screenshots,
    };

    if (editingId) {
      onUpdateEntry(editingId, tradeData);
      setSuccessToast(language === 'fr' ? 'Trade mis à jour avec succès et synchronisé !' : 'Trade updated successfully and synced!');
    } else {
      onAddEntry(tradeData);
      setSuccessToast(language === 'fr' ? 'Trade enregistré avec succès dans votre journal et synchronisé !' : 'Trade successfully saved to your journal and synced!');
      // Reset restrictive filters so the newly recorded trade is immediately visible
      setSelectedCalendarDay(null);
      if (periodFilter !== 'ALL') {
        const tradeMonth = date.substring(0, 7);
        if (periodFilter === 'SPECIFIC_MONTH' && selectedMonthYear !== tradeMonth) {
          setSelectedMonthYear(tradeMonth);
        }
      }
    }
    setIsModalOpen(false);
    resetForm();
    setTimeout(() => {
      setSuccessToast(null);
    }, 4000);
  };

  // Date Filtering Helper
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  const getWeekRange = () => {
    const d = new Date();
    const day = d.getDay();
    const diffToMonday = d.getDate() - day + (day === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diffToMonday));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      start: monday.toISOString().split('T')[0],
      end: sunday.toISOString().split('T')[0],
    };
  };

  const currentMonthStr = todayStr.substring(0, 7); // YYYY-MM

  const filteredEntries = entries.filter((e) => {
    const q = searchQuery.toLowerCase().trim();

    // 1. Text Search Filter (filter by symbol or specific strategy name)
    if (q) {
      const matchesSymbol = e.symbol.toLowerCase().includes(q);
      const matchesStrategy = Boolean(e.strategy && e.strategy.toLowerCase().includes(q));
      const matchesNotes = Boolean(e.notes && e.notes.toLowerCase().includes(q));

      if (searchTarget === 'SYMBOL' && !matchesSymbol) return false;
      if (searchTarget === 'STRATEGY' && !matchesStrategy) return false;
      if (searchTarget === 'ALL' && !matchesSymbol && !matchesStrategy && !matchesNotes) return false;
    }

    // 2. Specific Strategy Dropdown Filter
    if (selectedStrategyFilter !== 'ALL' && e.strategy !== selectedStrategyFilter) {
      return false;
    }

    // 2. Win / Loss / Open Status Filter
    if (filterStatus !== 'ALL' && e.status !== filterStatus) return false;

    // 3. Calendar Day selection override if active
    if (selectedCalendarDay) {
      if (e.date !== selectedCalendarDay) return false;
    }

    // 4. Period Filter
    if (periodFilter === 'TODAY') {
      return e.date === todayStr;
    } else if (periodFilter === 'THIS_WEEK') {
      const { start, end } = getWeekRange();
      return e.date >= start && e.date <= end;
    } else if (periodFilter === 'THIS_MONTH') {
      return e.date.startsWith(currentMonthStr);
    } else if (periodFilter === 'SPECIFIC_MONTH') {
      return e.date.startsWith(selectedMonthYear);
    }

    return true;
  });

  // Calculate stats based on filtered selection & current journal entries
  const globalTotalTrades = entries.length;
  const globalWins = entries.filter((e) => e.status === 'WIN').length;
  const globalLosses = entries.filter((e) => e.status === 'LOSS').length;
  const globalBreakevens = entries.filter((e) => e.status === 'BREAKEVEN').length;
  const globalOpens = entries.filter((e) => e.status === 'OPEN').length;
  const globalWinLossRatio = globalLosses > 0
    ? (globalWins / globalLosses).toFixed(2)
    : globalWins > 0
    ? `${globalWins}:0`
    : '0.00';
  const globalTotalProfitLoss = entries.reduce((acc, e) => acc + (e.pnl || 0), 0);
  const globalAverageTradeReturn = globalTotalTrades > 0
    ? globalTotalProfitLoss / globalTotalTrades
    : 0;
  const globalTotalPips = entries.reduce((acc, e) => acc + (e.pips || 0), 0);
  const globalWinRate = globalTotalTrades > 0 ? ((globalWins / globalTotalTrades) * 100).toFixed(1) : '0.0';

  // Current active filtered stats
  const totalTrades = filteredEntries.length;
  const wins = filteredEntries.filter((e) => e.status === 'WIN').length;
  const losses = filteredEntries.filter((e) => e.status === 'LOSS').length;
  const breakevens = filteredEntries.filter((e) => e.status === 'BREAKEVEN').length;
  const opens = filteredEntries.filter((e) => e.status === 'OPEN').length;
  const winRate = totalTrades > 0 ? ((wins / totalTrades) * 100).toFixed(1) : '0.0';
  const winLossRatio = losses > 0
    ? (wins / losses).toFixed(2)
    : wins > 0
    ? `${wins}:0`
    : '0.00';
  const totalPips = filteredEntries.reduce((acc, e) => acc + (e.pips || 0), 0);
  const totalPnl = filteredEntries.reduce((acc, e) => acc + (e.pnl || 0), 0);
  const totalLots = filteredEntries.reduce((acc, e) => acc + (e.lotSize || 0), 0);
  const averageTradeReturn = totalTrades > 0 ? totalPnl / totalTrades : 0;
  const avgPips = totalTrades > 0 ? totalPips / totalTrades : 0;

  // In-depth trade analytics
  const winningTrades = filteredEntries.filter((e) => (e.pnl || 0) > 0);
  const losingTrades = filteredEntries.filter((e) => (e.pnl || 0) < 0);
  const grossProfit = winningTrades.reduce((acc, e) => acc + (e.pnl || 0), 0);
  const grossLoss = Math.abs(losingTrades.reduce((acc, e) => acc + (e.pnl || 0), 0));
  const profitFactor = grossLoss > 0 ? (grossProfit / grossLoss).toFixed(2) : grossProfit > 0 ? 'MAX' : '0.00';
  const avgWin = winningTrades.length > 0 ? grossProfit / winningTrades.length : 0;
  const avgLoss = losingTrades.length > 0 ? grossLoss / losingTrades.length : 0;
  const bestTrade = filteredEntries.reduce((max, e) => (e.pnl || 0) > max ? (e.pnl || 0) : max, 0);
  const worstTrade = filteredEntries.reduce((min, e) => (e.pnl || 0) < min ? (e.pnl || 0) : min, 0);

  // Strategy breakdown for detailed stats
  const strategyStats = useMemo(() => {
    const map: Record<string, { count: number; wins: number; losses: number; pnl: number; pips: number; lots: number }> = {};
    filteredEntries.forEach((e) => {
      const key = e.strategy?.trim() || (language === 'fr' ? 'Sans Stratégie' : 'No Strategy');
      if (!map[key]) {
        map[key] = { count: 0, wins: 0, losses: 0, pnl: 0, pips: 0, lots: 0 };
      }
      map[key].count += 1;
      map[key].pnl += e.pnl || 0;
      map[key].pips += e.pips || 0;
      map[key].lots += e.lotSize || 0;
      if (e.status === 'WIN') map[key].wins += 1;
      if (e.status === 'LOSS') map[key].losses += 1;
    });
    return Object.entries(map).map(([name, s]) => ({
      name,
      ...s,
      winLossRatio: s.losses > 0 ? (s.wins / s.losses).toFixed(2) : s.wins > 0 ? `${s.wins}:0` : '0.00',
      winRate: s.count > 0 ? ((s.wins / s.count) * 100).toFixed(1) : '0.0',
      avgReturn: s.count > 0 ? s.pnl / s.count : 0,
    })).sort((a, b) => b.pnl - a.pnl);
  }, [filteredEntries, language]);

  // Symbol breakdown for detailed stats
  const symbolStats = useMemo(() => {
    const map: Record<string, { count: number; wins: number; losses: number; pnl: number; pips: number; lots: number }> = {};
    filteredEntries.forEach((e) => {
      const key = e.symbol?.trim().toUpperCase() || 'UNKNOWN';
      if (!map[key]) {
        map[key] = { count: 0, wins: 0, losses: 0, pnl: 0, pips: 0, lots: 0 };
      }
      map[key].count += 1;
      map[key].pnl += e.pnl || 0;
      map[key].pips += e.pips || 0;
      map[key].lots += e.lotSize || 0;
      if (e.status === 'WIN') map[key].wins += 1;
      if (e.status === 'LOSS') map[key].losses += 1;
    });
    return Object.entries(map).map(([name, s]) => ({
      name,
      ...s,
      winLossRatio: s.losses > 0 ? (s.wins / s.losses).toFixed(2) : s.wins > 0 ? `${s.wins}:0` : '0.00',
      winRate: s.count > 0 ? ((s.wins / s.count) * 100).toFixed(1) : '0.0',
      avgReturn: s.count > 0 ? s.pnl / s.count : 0,
    })).sort((a, b) => b.pnl - a.pnl);
  }, [filteredEntries]);

  // Direction breakdown (BUY vs SELL)
  const buyTrades = filteredEntries.filter((e) => e.type === 'BUY');
  const sellTrades = filteredEntries.filter((e) => e.type === 'SELL');
  const buyPnl = buyTrades.reduce((acc, e) => acc + (e.pnl || 0), 0);
  const sellPnl = sellTrades.reduce((acc, e) => acc + (e.pnl || 0), 0);
  const buyWins = buyTrades.filter((e) => e.status === 'WIN').length;
  const sellWins = sellTrades.filter((e) => e.status === 'WIN').length;
  const buyWinRate = buyTrades.length > 0 ? ((buyWins / buyTrades.length) * 100).toFixed(1) : '0.0';
  const sellWinRate = sellTrades.length > 0 ? ((sellWins / sellTrades.length) * 100).toFixed(1) : '0.0';

  // Visual Equity Curve calculation based on closed journal entries
  const equityCurveData = useMemo(() => {
    const sourceEntries = equityScope === 'ALL' ? entries : filteredEntries;
    // Filter closed trades only (status WIN, LOSS, BREAKEVEN or non-OPEN)
    const closed = sourceEntries.filter((e) => e.status !== 'OPEN');
    if (closed.length === 0) return [];

    // Chronological order: oldest date first
    const sorted = [...closed].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      if (!isNaN(dateA) && !isNaN(dateB) && dateA !== dateB) return dateA - dateB;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

    let runningPnl = 0;
    let runningPips = 0;
    let peakPnl = 0;

    const firstTradeDate = sorted[0]?.date || 'T0';
    const points: {
      tradeIndex: number;
      tradeLabel: string;
      date: string;
      displayDate: string;
      symbol: string;
      type: 'BUY' | 'SELL' | 'BASELINE';
      status: 'WIN' | 'LOSS' | 'OPEN' | 'BREAKEVEN' | 'BASE';
      tradePnl: number;
      cumulativePnl: number;
      tradePips: number;
      cumulativePips: number;
      peakPnl: number;
      drawdown: number;
    }[] = [
      {
        tradeIndex: 0,
        tradeLabel: 'Départ',
        date: firstTradeDate,
        displayDate: firstTradeDate.length >= 10 ? firstTradeDate.substring(5) : firstTradeDate,
        symbol: 'Baseline',
        type: 'BASELINE',
        status: 'BASE',
        tradePnl: 0,
        cumulativePnl: 0,
        tradePips: 0,
        cumulativePips: 0,
        peakPnl: 0,
        drawdown: 0,
      },
    ];

    sorted.forEach((trade, idx) => {
      const pnl = Number(trade.pnl || 0);
      const pips = Number(trade.pips || 0);
      runningPnl += pnl;
      runningPips += pips;
      if (runningPnl > peakPnl) peakPnl = runningPnl;
      const dd = Math.max(0, peakPnl - runningPnl);

      points.push({
        tradeIndex: idx + 1,
        tradeLabel: `#${idx + 1} (${trade.symbol})`,
        date: trade.date,
        displayDate: trade.date.length >= 10 ? trade.date.substring(5) : trade.date,
        symbol: trade.symbol,
        type: trade.type,
        status: trade.status,
        tradePnl: pnl,
        cumulativePnl: Number(runningPnl.toFixed(2)),
        tradePips: pips,
        cumulativePips: Number(runningPips.toFixed(1)),
        peakPnl: Number(peakPnl.toFixed(2)),
        drawdown: Number(dd.toFixed(2)),
      });
    });

    return points;
  }, [entries, filteredEntries, equityScope]);

  const equitySummary = useMemo(() => {
    if (equityCurveData.length <= 1) {
      return {
        closedCount: 0,
        finalPnl: 0,
        finalPips: 0,
        peakPnl: 0,
        maxDrawdown: 0,
        isProfitable: true,
      };
    }
    const lastPoint = equityCurveData[equityCurveData.length - 1];
    let maxDd = 0;
    equityCurveData.forEach((pt) => {
      if (pt.drawdown > maxDd) maxDd = pt.drawdown;
    });

    return {
      closedCount: equityCurveData.length - 1,
      finalPnl: lastPoint.cumulativePnl,
      finalPips: lastPoint.cumulativePips,
      peakPnl: lastPoint.peakPnl,
      maxDrawdown: maxDd,
      isProfitable: lastPoint.cumulativePnl >= 0,
    };
  }, [equityCurveData]);

  // Build Calendar Matrix for selectedMonthYear
  const [calYearStr, calMonthStr] = selectedMonthYear.split('-');
  const calYear = parseInt(calYearStr) || 2026;
  const calMonth = parseInt(calMonthStr) || 8; // 1 - 12

  const daysInMonth = new Date(calYear, calMonth, 0).getDate();
  const firstDayIndex = (new Date(calYear, calMonth - 1, 1).getDay() + 6) % 7; // Monday = 0

  const calendarDays = [];
  for (let i = 0; i < firstDayIndex; i++) {
    calendarDays.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dayFormatted = d < 10 ? `0${d}` : `${d}`;
    const dateKey = `${selectedMonthYear}-${dayFormatted}`;
    calendarDays.push(dateKey);
  }

  // Aggregate stats per day for the calendar
  const dayStats: Record<string, { count: number; pnl: number; pips: number; wins: number; losses: number }> = {};
  entries.forEach((e) => {
    if (!dayStats[e.date]) {
      dayStats[e.date] = { count: 0, pnl: 0, pips: 0, wins: 0, losses: 0 };
    }
    dayStats[e.date].count += 1;
    dayStats[e.date].pnl += e.pnl || 0;
    dayStats[e.date].pips += e.pips || 0;
    if (e.status === 'WIN') dayStats[e.date].wins += 1;
    if (e.status === 'LOSS') dayStats[e.date].losses += 1;
  });

  const handleExportJournalCSV = (onlyFiltered: boolean = false) => {
    const targetEntries = onlyFiltered ? filteredEntries : entries;
    const filterDesc = onlyFiltered
      ? `${periodFilter !== 'ALL' ? periodFilter : ''} ${filterStatus !== 'ALL' ? filterStatus : ''}`.trim() || 'Filtrés'
      : 'Tous les trades';
    const result = exportTradingJournalToCSV(targetEntries, {
      filterLabel: filterDesc,
    });
    setSuccessToast(
      result.count > 0
        ? (language === 'fr'
            ? `Export CSV réussi ! ${result.count} trades téléchargés (${result.filename}).`
            : `CSV export successful! ${result.count} trades downloaded (${result.filename}).`)
        : (language === 'fr'
            ? `Fichier CSV du journal généré (${result.filename}) !`
            : `Trading journal CSV file generated (${result.filename})!`)
    );
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleCSVFileChange = (file: File) => {
    setImportFile(file);
    setImportError(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = parseTradingJournalCSV(text);
        if (parsed.length === 0) {
          setImportError(
            language === 'fr'
              ? 'Aucun trade valide détecté dans le fichier CSV. Vérifiez que votre fichier contient des colonnes comme Symbole, Date, Type, Lot, Prix, PnL.'
              : 'No valid trades found in the CSV file. Please ensure it has columns like Symbol, Date, Type, Lot, Price, PnL.'
          );
        } else {
          setImportPreview(parsed);
        }
      } catch (err) {
        setImportError(
          language === 'fr'
            ? 'Erreur lors de la lecture du fichier CSV.'
            : 'Error reading the CSV file.'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (importPreview.length === 0) return;

    if (onImportEntries) {
      onImportEntries(importPreview);
    } else {
      // Maintain existing id and createdAt generation logic
      importPreview.forEach((trade) => {
        onAddEntry(trade);
      });
    }

    setSuccessToast(
      language === 'fr'
        ? `Importation réussie : ${importPreview.length} trade(s) historique(s) ajouté(s) au journal !`
        : `Import successful: ${importPreview.length} historical trade(s) added to your journal!`
    );
    setTimeout(() => setSuccessToast(null), 4000);
    setIsImportModalOpen(false);
    setImportFile(null);
    setImportPreview([]);
    setImportError(null);
  };

  const handleDownloadTemplate = () => {
    const template = getTradingJournalCSVTemplate();
    downloadCSVFile('modele_journal_de_trading.csv', template);
  };

  return (
    <div className="space-y-6">
      {/* Real-time sync feedback toast */}
      {successToast && (
        <div className="flex items-center justify-between gap-3 bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 px-4 py-3 rounded-xl shadow-lg backdrop-blur animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-sm font-semibold">{successToast}</span>
          </div>
          <button
            onClick={() => setSuccessToast(null)}
            className="text-emerald-400 hover:text-emerald-200 text-xs font-bold px-2 py-1 rounded-md hover:bg-emerald-900/50"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="glass-panel rounded-2xl p-3.5 sm:p-6 relative overflow-hidden shadow-2xl border border-slate-800/80">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-2xl font-black text-slate-100 flex items-center gap-2">
                    <span>{t('journal.title', 'Journal de Trading & Calendrier d\'Exécution')}</span>
                  </h2>
                  <span className="text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 px-2.5 py-0.5 rounded-full shadow-sm">
                    {totalTrades} Trades {periodFilter !== 'ALL' ? t('journal.filtered', 'Filtrés') : t('journal.total', 'Total')}
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                    Audit & PnL Temps Réel
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  {t('journal.subtitle', 'Enregistrement chronologique avec indicateurs visuels vert/rouge, analyse automatique des pips, captures d\'écran et métriques de rentabilité.')}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* View Mode Switch (List vs Calendar vs Statistics Summary) */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 w-full sm:w-auto justify-between sm:justify-start">
              <button
                onClick={() => setViewMode('LIST')}
                className={`flex-1 sm:flex-initial justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'LIST'
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
                <span>{t('journal.viewList', 'Liste')}</span>
              </button>
              <button
                onClick={() => setViewMode('CALENDAR')}
                className={`flex-1 sm:flex-initial justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'CALENDAR'
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" />
                <span>{t('journal.viewCalendar', 'Calendrier')}</span>
              </button>
              <button
                onClick={() => setViewMode('STATS')}
                data-testid="view-statistics-summary-button"
                className={`flex-1 sm:flex-initial justify-center flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'STATS'
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Afficher la vue Résumé des Statistiques"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? 'Stats' : 'Stats'}</span>
              </button>
            </div>

            {/* Download Journal CSV Button */}
            <button
              onClick={() => {
                const res = downloadJournalCSV(entries);
                setSuccessToast(
                  res.count > 0
                    ? (language === 'fr'
                        ? `Export CSV réussi ! ${res.count} trades téléchargés (${res.filename}).`
                        : `CSV export successful! ${res.count} trades downloaded (${res.filename}).`)
                    : (language === 'fr'
                        ? `Fichier CSV du journal généré (${res.filename}) !`
                        : `Trading journal CSV file generated (${res.filename})!`)
                );
                setTimeout(() => setSuccessToast(null), 4000);
              }}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 font-bold text-xs px-3 py-2.5 rounded-xl border border-cyan-500/40 transition-all hover:scale-[1.02] active:scale-95 shrink-0 shadow-md shadow-cyan-500/10"
              title="Download Journal CSV"
              aria-label="Download Journal CSV"
              data-testid="download-journal-csv-button"
            >
              <Download className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="whitespace-nowrap">Download Journal CSV</span>
            </button>

            {/* Import Journal CSV Button */}
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs px-3 py-2.5 rounded-xl border border-emerald-500/40 transition-all hover:scale-[1.02] active:scale-95 shrink-0 shadow-md shadow-emerald-500/10"
              title="Importer des trades depuis un fichier CSV"
              aria-label="Import Journal CSV"
              data-testid="import-journal-csv-button"
            >
              <Upload className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="whitespace-nowrap">{language === 'fr' ? 'Importer CSV' : 'Import CSV'}</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-lg shadow-cyan-500/20 transition-all hover:scale-[1.02] active:scale-95 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t('journal.newTrade', 'Nouveau Trade')}</span>
            </button>
          </div>
        </div>

        {/* Statistics Summary View */}
        <div
          id="statistics-summary"
          data-testid="statistics-summary-view"
          className="mt-6 pt-5 border-t border-slate-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 uppercase tracking-wide font-mono">
              <Calculator className="w-4 h-4 text-cyan-400" />
              <span>{language === 'fr' ? 'Résumé des Statistiques' : 'Statistics Summary'}</span>
              <span className="text-[10px] lowercase text-slate-400 font-normal">
                ({periodFilter !== 'ALL' || filterStatus !== 'ALL' || searchQuery ? (language === 'fr' ? 'vue filtrée' : 'filtered view') : (language === 'fr' ? 'global' : 'all entries')})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono text-slate-400">
              <span className="text-slate-500">{language === 'fr' ? 'Global Journal :' : 'All Trades :'} </span>
              <span className="text-slate-300">W/L: <strong className="text-cyan-300 font-bold">{globalWinLossRatio}</strong></span>
              <span className="text-slate-600">|</span>
              <span>P&L: <strong className={globalTotalProfitLoss >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{globalTotalProfitLoss >= 0 ? `+$${globalTotalProfitLoss.toFixed(2)}` : `-$${Math.abs(globalTotalProfitLoss).toFixed(2)}`}</strong></span>
              <span className="text-slate-600">|</span>
              <span>Moy: <strong className={globalAverageTradeReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{globalAverageTradeReturn >= 0 ? `+$${globalAverageTradeReturn.toFixed(2)}` : `-$${Math.abs(globalAverageTradeReturn).toFixed(2)}`}</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* 1. Win/Loss Ratio */}
            <div
              data-testid="stat-win-loss-ratio"
              className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-cyan-500/40 transition-all"
            >
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Ratio V/D (W/L)' : 'Win/Loss Ratio'}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <div className="text-lg font-black font-mono mt-1 text-cyan-300">
                {winLossRatio}
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                <span className="text-emerald-400">{wins}W</span> / <span className="text-rose-400">{losses}L</span>
              </div>
            </div>

            {/* 2. Win Rate */}
            <div
              data-testid="stat-win-rate"
              className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-emerald-500/40 transition-all"
            >
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Win Rate %' : 'Win Rate %'}</span>
                <PieChart className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-lg font-black font-mono mt-1 text-slate-100">
                {winRate}%
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                {wins + losses} {language === 'fr' ? 'clos' : 'closed'}
              </div>
            </div>

            {/* 3. Total Profit/Loss */}
            <div
              data-testid="stat-total-profit-loss"
              className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-emerald-500/40 transition-all"
            >
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Profit/Perte Total' : 'Total Profit/Loss'}</span>
                <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div
                className={`text-lg font-black font-mono mt-1 ${
                  totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {totalPnl >= 0 ? `+$${totalPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(totalPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                {filteredEntries.length} {language === 'fr' ? 'trades' : 'trades'}
              </div>
            </div>

            {/* 4. Average Trade Return */}
            <div
              data-testid="stat-avg-trade-return"
              className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-purple-500/40 transition-all"
            >
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Rendement Moyen' : 'Avg Trade Return'}</span>
                <TrendingUp className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <div
                className={`text-lg font-black font-mono mt-1 ${
                  averageTradeReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {averageTradeReturn >= 0 ? `+$${averageTradeReturn.toFixed(2)}` : `-$${Math.abs(averageTradeReturn).toFixed(2)}`}
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                {avgPips >= 0 ? `+${avgPips.toFixed(1)}` : avgPips.toFixed(1)} pips/trade
              </div>
            </div>

            {/* 5. Total Pips */}
            <div className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-cyan-500/40 transition-all">
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Total Pips' : 'Total Pips'}</span>
                <Hash className="w-3.5 h-3.5 text-cyan-400" />
              </div>
              <div
                className={`text-lg font-black font-mono mt-1 ${
                  totalPips >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {totalPips >= 0 ? `+${totalPips.toFixed(1)}` : totalPips.toFixed(1)}
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                {totalLots.toFixed(2)} {language === 'fr' ? 'lots' : 'lots'}
              </div>
            </div>

            {/* 6. Profit Factor */}
            <div className="bg-slate-950/85 border border-slate-800 p-3 rounded-xl hover:border-amber-500/40 transition-all">
              <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
                <span>{language === 'fr' ? 'Facteur Profit' : 'Profit Factor'}</span>
                <Award className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="text-lg font-black font-mono mt-1 text-amber-300">
                {profitFactor}
              </div>
              <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                {entries.reduce((acc, e) => acc + (e.screenshots?.length || 0), 0)} {language === 'fr' ? 'images' : 'charts'}
              </div>
            </div>
          </div>

          {/* Visual 'Equity Curve' Chart in Statistics Summary Section */}
          <div
            data-testid="equity-curve-chart"
            className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 sm:p-5 mt-4 space-y-4 shadow-xl relative overflow-hidden"
          >
            {/* Header: Title, Metrics & Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-850">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm sm:text-base font-black text-slate-100 font-mono tracking-tight flex items-center gap-2">
                      <span>{language === 'fr' ? 'Courbe de Capital (Equity Curve)' : 'Equity Curve'}</span>
                    </h4>
                    <span className="text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 px-2 py-0.5 rounded-full">
                      {equitySummary.closedCount} {language === 'fr' ? 'trades clôturés' : 'closed trades'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {language === 'fr'
                      ? 'Évolution chronologique du profit/perte cumulé basée sur les positions fermées.'
                      : 'Chronological progression of cumulative profit/loss based on closed journal entries.'}
                  </p>
                </div>
              </div>

              {/* Toggles & Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Metric Selector: P&L vs Pips */}
                <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setEquityMetric('PNL')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      equityMetric === 'PNL'
                        ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    $ P&L
                  </button>
                  <button
                    type="button"
                    onClick={() => setEquityMetric('PIPS')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      equityMetric === 'PIPS'
                        ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Pips
                  </button>
                </div>

                {/* Scope Selector: Filtered vs All */}
                <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setEquityScope('ALL')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      equityScope === 'ALL'
                        ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Tracer la courbe sur l'ensemble des trades"
                  >
                    {language === 'fr' ? 'Tout' : 'All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEquityScope('FILTERED')}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      equityScope === 'FILTERED'
                        ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                    title="Tracer la courbe sur la sélection filtrée"
                  >
                    {language === 'fr' ? 'Filtre' : 'Filtered'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEquityCurveExpanded(!isEquityCurveExpanded)}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-850 text-slate-400 hover:text-slate-200 border border-slate-800 text-xs"
                  title={isEquityCurveExpanded ? 'Réduire' : 'Agrandir'}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Performance Indicators Banner */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono">
              <div className="bg-slate-900/80 border border-slate-800/80 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">
                  {equityMetric === 'PNL' ? (language === 'fr' ? 'P&L Net Final' : 'Net Final P&L') : 'Pips Nets'}
                </span>
                <span
                  className={`text-base font-black ${
                    (equityMetric === 'PNL' ? equitySummary.finalPnl : equitySummary.finalPips) >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {equityMetric === 'PNL'
                    ? equitySummary.finalPnl >= 0
                      ? `+$${equitySummary.finalPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : `-$${Math.abs(equitySummary.finalPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : equitySummary.finalPips >= 0
                    ? `+${equitySummary.finalPips.toFixed(1)} pips`
                    : `${equitySummary.finalPips.toFixed(1)} pips`}
                </span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800/80 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">
                  {language === 'fr' ? 'Sommet (Peak)' : 'Peak (High Water)'}
                </span>
                <span className="text-base font-black text-cyan-300">
                  ${equitySummary.peakPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800/80 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">
                  {language === 'fr' ? 'Max Drawdown' : 'Max Drawdown'}
                </span>
                <span className="text-base font-black text-rose-400">
                  {equitySummary.maxDrawdown > 0 ? `-$${equitySummary.maxDrawdown.toFixed(2)}` : '$0.00'}
                </span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800/80 p-2.5 rounded-xl">
                <span className="text-[10px] text-slate-400 block uppercase font-bold">
                  {language === 'fr' ? 'Positions Analysées' : 'Analyzed Trades'}
                </span>
                <span className="text-base font-black text-slate-200">
                  {equitySummary.closedCount} {language === 'fr' ? 'clos' : 'closed'}
                </span>
              </div>
            </div>

            {/* Recharts Area Plot */}
            {isEquityCurveExpanded && (
              <div className="pt-2">
                {equityCurveData.length <= 1 ? (
                  <div className="py-12 px-4 rounded-xl border border-dashed border-slate-800 bg-slate-950/60 text-center space-y-3">
                    <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center mx-auto text-slate-500">
                      <TrendingUp className="w-6 h-6 text-cyan-400/60" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-300">
                        {language === 'fr'
                          ? 'Aucun trade clôturé pour tracer la courbe de capital'
                          : 'No closed trades to plot the equity curve'}
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        {language === 'fr'
                          ? 'Ajoutez ou importez vos trades passés (statut WIN, LOSS ou BREAKEVEN) pour visualiser l\'évolution de vos gains au fil du temps.'
                          : 'Add or import historical trades (WIN, LOSS or BREAKEVEN status) to visualize your cumulative profit/loss over time.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="h-56 sm:h-72 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={equityCurveData}
                        margin={{ top: 12, right: 15, left: -5, bottom: 5 }}
                      >
                        <defs>
                          <linearGradient id="equityGradGreen" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                            <stop offset="60%" stopColor="#10b981" stopOpacity={0.15} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="equityGradRed" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} vertical={false} />
                        <XAxis
                          dataKey="displayDate"
                          stroke="#64748b"
                          tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                          tickLine={{ stroke: '#475569' }}
                        />
                        <YAxis
                          stroke="#64748b"
                          tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                          tickLine={{ stroke: '#475569' }}
                          tickFormatter={(v) => (equityMetric === 'PNL' ? `$${v}` : `${v}p`)}
                        />
                        <RechartsTooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const d = payload[0].payload;
                              if (d.status === 'BASE') {
                                return (
                                  <div className="bg-slate-900 border border-slate-700 p-2.5 rounded-xl shadow-xl text-xs font-mono">
                                    <span className="text-slate-400 font-bold">{language === 'fr' ? 'Ligne de base (Départ)' : 'Starting baseline'}</span>
                                    <div className="text-slate-200 mt-1">P&L: $0.00</div>
                                  </div>
                                );
                              }
                              const isWin = d.tradePnl > 0 || d.status === 'WIN';
                              const isLoss = d.tradePnl < 0 || d.status === 'LOSS';
                              return (
                                <div className="bg-slate-900/95 border border-slate-750 p-2.5 sm:p-3 rounded-xl shadow-2xl backdrop-blur-md text-xs font-mono space-y-1.5 min-w-[160px] sm:min-w-[210px] max-w-[calc(100vw-2.5rem)]">
                                  <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                    <span className="font-bold text-slate-200">
                                      {d.date} • #{d.tradeIndex}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                        isWin
                                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                          : isLoss
                                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      }`}
                                    >
                                      {d.symbol} ({d.status})
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">{language === 'fr' ? 'Trade P&L :' : 'Trade P&L:'}</span>
                                    <span
                                      className={`font-black ${
                                        d.tradePnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {d.tradePnl >= 0 ? `+$${d.tradePnl.toFixed(2)}` : `-$${Math.abs(d.tradePnl).toFixed(2)}`}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">{language === 'fr' ? 'P&L Cumulé :' : 'Cumulative P&L:'}</span>
                                    <span
                                      className={`font-black text-sm ${
                                        d.cumulativePnl >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                      }`}
                                    >
                                      {d.cumulativePnl >= 0 ? `+$${d.cumulativePnl.toFixed(2)}` : `-$${Math.abs(d.cumulativePnl).toFixed(2)}`}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">{language === 'fr' ? 'Pips Cumulés :' : 'Cumulative Pips:'}</span>
                                    <span
                                      className={`font-bold ${
                                        d.cumulativePips >= 0 ? 'text-cyan-400' : 'text-rose-400'
                                      }`}
                                    >
                                      {d.cumulativePips >= 0 ? `+${d.cumulativePips.toFixed(1)}` : d.cumulativePips.toFixed(1)} pips
                                    </span>
                                  </div>

                                  {d.drawdown > 0 && (
                                    <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[11px]">
                                      <span className="text-rose-400/80">Drawdown :</span>
                                      <span className="text-rose-400 font-bold">-${d.drawdown.toFixed(2)}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" strokeWidth={1.5} />
                        {equitySummary.peakPnl > 0 && equityMetric === 'PNL' && (
                          <ReferenceLine
                            y={equitySummary.peakPnl}
                            stroke="#10b981"
                            strokeDasharray="2 2"
                            strokeOpacity={0.6}
                            label={{
                              value: `Peak $${equitySummary.peakPnl}`,
                              fill: '#10b981',
                              fontSize: 9,
                              position: 'insideTopRight',
                            }}
                          />
                        )}
                        <Area
                          type="monotone"
                          dataKey={equityMetric === 'PNL' ? 'cumulativePnl' : 'cumulativePips'}
                          stroke={equitySummary.isProfitable ? '#06b6d4' : '#f43f5e'}
                          strokeWidth={2.5}
                          fill={equitySummary.isProfitable ? 'url(#equityGradGreen)' : 'url(#equityGradRed)'}
                          dot={
                            equityCurveData.length <= 40
                              ? {
                                  stroke: equitySummary.isProfitable ? '#06b6d4' : '#f43f5e',
                                  strokeWidth: 2,
                                  r: 3,
                                  fill: '#020617',
                                }
                              : false
                          }
                          activeDot={{ r: 6, stroke: '#38bdf8', strokeWidth: 2, fill: '#ffffff' }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Period Filter Toolbar */}
      <div className="bg-slate-900 border border-slate-800 p-3 sm:p-4 rounded-2xl shadow-lg space-y-3">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          {/* Quick Period Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto">
            <span className="text-xs font-bold text-slate-400 flex items-center gap-1 mr-1">
              <Clock className="w-3.5 h-3.5 text-cyan-400" /> {language === 'fr' ? 'Période :' : 'Period:'}
            </span>

            <button
              onClick={() => {
                setPeriodFilter('ALL');
                setSelectedCalendarDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'ALL' && !selectedCalendarDay
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {language === 'fr' ? 'Tous' : 'All'}
            </button>

            <button
              onClick={() => {
                setPeriodFilter('TODAY');
                setSelectedCalendarDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'TODAY'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {language === 'fr' ? "Aujourd'hui" : 'Today'}
            </button>

            <button
              onClick={() => {
                setPeriodFilter('THIS_WEEK');
                setSelectedCalendarDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'THIS_WEEK'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {language === 'fr' ? 'Cette Semaine' : 'This Week'}
            </button>

            <button
              onClick={() => {
                setPeriodFilter('THIS_MONTH');
                setSelectedCalendarDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                periodFilter === 'THIS_MONTH'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {language === 'fr' ? 'Ce Mois-ci' : 'This Month'}
            </button>

            {/* Selector for specific past months */}
            <div className="flex items-center gap-1 bg-slate-950 px-2 py-1 rounded-lg border border-slate-800">
              <span className="text-[11px] text-slate-400 font-medium">{language === 'fr' ? 'Mois :' : 'Month:'}</span>
              <input
                type="month"
                value={selectedMonthYear}
                onChange={(e) => {
                  setSelectedMonthYear(e.target.value);
                  setPeriodFilter('SPECIFIC_MONTH');
                  setSelectedCalendarDay(null);
                }}
                className="bg-transparent text-xs font-mono font-bold text-slate-200 focus:outline-none cursor-pointer"
              />
            </div>

            {selectedCalendarDay && (
              <button
                onClick={() => setSelectedCalendarDay(null)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40"
              >
                <span>{language === 'fr' ? 'Jour:' : 'Day:'} {selectedCalendarDay}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Search Input, Strategy Filter & Status Filter */}
          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto">
            {/* Main Search Bar: filter by symbol or specific strategy name */}
            <div className="relative w-full sm:flex-1 sm:w-72 lg:w-80 min-w-0">
              <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-2.5" />
              <input
                type="text"
                data-testid="journal-search-input"
                aria-label="Filter journal entries by symbol or strategy"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  searchTarget === 'SYMBOL'
                    ? (language === 'fr' ? 'Filtrer par symbole (ex: EURUSD, NVDA)...' : 'Filter by symbol (e.g. EURUSD, NVDA)...')
                    : searchTarget === 'STRATEGY'
                    ? (language === 'fr' ? 'Filtrer par nom de stratégie...' : 'Filter by strategy name...')
                    : (language === 'fr' ? 'Filtrer par symbole ou stratégie...' : 'Filter by symbol or strategy name...')
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500/30 transition-all font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300 p-0.5 rounded-full hover:bg-slate-800"
                  title="Effacer la recherche"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Search Target Scope Selector (All / Symbol / Strategy) */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-[11px] font-bold w-full sm:w-auto justify-between sm:justify-start">
              <button
                type="button"
                onClick={() => setSearchTarget('ALL')}
                className={`flex-1 sm:flex-initial px-2 py-1 rounded-lg transition-all ${
                  searchTarget === 'ALL'
                    ? 'bg-slate-800 text-cyan-300 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Rechercher dans les symboles et stratégies"
              >
                {language === 'fr' ? 'Tout' : 'All'}
              </button>
              <button
                type="button"
                onClick={() => setSearchTarget('SYMBOL')}
                className={`flex-1 sm:flex-initial px-2 py-1 rounded-lg transition-all ${
                  searchTarget === 'SYMBOL'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Filtrer uniquement par symbole d'actif"
              >
                {language === 'fr' ? 'Symbole' : 'Symbol'}
              </button>
              <button
                type="button"
                onClick={() => setSearchTarget('STRATEGY')}
                className={`flex-1 sm:flex-initial px-2 py-1 rounded-lg transition-all ${
                  searchTarget === 'STRATEGY'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Filtrer uniquement par nom de stratégie"
              >
                {language === 'fr' ? 'Stratégie' : 'Strategy'}
              </button>
            </div>

            {/* Strategy Dropdown Selector (if strategies exist) */}
            {availableStrategies.length > 0 && (
              <div className="relative w-full sm:w-auto">
                <select
                  value={selectedStrategyFilter}
                  onChange={(e) => setSelectedStrategyFilter(e.target.value)}
                  className="w-full sm:w-auto bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-2 text-xs text-slate-200 font-medium focus:outline-none focus:border-cyan-500 cursor-pointer"
                  title="Sélectionner une stratégie spécifique"
                >
                  <option value="ALL">
                    {language === 'fr' ? '🎯 Toutes les Stratégies' : '🎯 All Strategies'} ({availableStrategies.length})
                  </option>
                  {availableStrategies.map((strat) => (
                    <option key={strat} value={strat}>
                      {strat}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs w-full sm:w-auto">
              {(['ALL', 'WIN', 'LOSS', 'OPEN'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`flex-1 sm:flex-initial px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    filterStatus === st
                      ? 'bg-slate-800 text-cyan-300 shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st === 'ALL' ? (language === 'fr' ? 'Tous' : 'All') : st}
                </button>
              ))}
            </div>

            {/* Quick Export Filtered Trades button */}
            <button
              onClick={() => handleExportJournalCSV(true)}
              className="flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-cyan-300 border border-slate-800 hover:border-cyan-500/40 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 active:scale-95"
              title="Exporter les trades filtrés au format CSV"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>CSV ({filteredEntries.length})</span>
            </button>
          </div>
        </div>

        {/* Suggestion Chips and Active Search Filter Bar */}
        {(searchQuery || selectedStrategyFilter !== 'ALL' || availableStrategies.length > 0 || availableSymbols.length > 0) && (
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                <Filter className="w-3 h-3 text-cyan-400" />
                {language === 'fr' ? 'Suggestions :' : 'Quick filters:'}
              </span>

              {/* Symbol chips */}
              {availableSymbols.slice(0, 5).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    setSearchQuery(sym);
                    setSearchTarget('SYMBOL');
                  }}
                  className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold transition-all border ${
                    searchQuery.toUpperCase() === sym && searchTarget === 'SYMBOL'
                      ? 'bg-cyan-500/25 text-cyan-300 border-cyan-500'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border-slate-800'
                  }`}
                >
                  {sym}
                </button>
              ))}

              {/* Strategy chips */}
              {availableStrategies.slice(0, 4).map((strat) => (
                <button
                  key={strat}
                  type="button"
                  onClick={() => {
                    setSelectedStrategyFilter(strat);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-all border ${
                    selectedStrategyFilter === strat
                      ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border-slate-800'
                  }`}
                >
                  {strat}
                </button>
              ))}
            </div>

            {/* Active search counter & reset button */}
            {(searchQuery || selectedStrategyFilter !== 'ALL') && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded-lg border border-cyan-500/20">
                  {filteredEntries.length} {language === 'fr' ? 'trade(s) trouvé(s)' : 'match(es)'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedStrategyFilter('ALL');
                    setSearchTarget('ALL');
                  }}
                  className="text-[11px] text-rose-400 hover:text-rose-300 hover:underline font-semibold flex items-center gap-0.5"
                >
                  <X className="w-3 h-3" />
                  {language === 'fr' ? 'Effacer filtres' : 'Clear search'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CALENDAR VIEW SECTION */}
      {viewMode === 'CALENDAR' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-5 shadow-xl space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-cyan-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                {language === 'fr' ? 'Calendrier des Performances :' : 'Performance Calendar:'} <span className="text-cyan-400 font-mono">{selectedMonthYear}</span>
              </h3>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 font-mono">
              {language === 'fr' ? 'Cliquez sur n\'importe quel jour pour isoler les trades du jour.' : 'Click on any day to isolate trades for that day.'}
            </div>
          </div>

          {/* Calendar Grid Header (Days of week) */}
          <div className="grid grid-cols-7 gap-1 text-center font-mono font-bold text-[10px] sm:text-xs text-slate-400 py-1.5 sm:py-2 bg-slate-950 rounded-xl border border-slate-850">
            <div>{language === 'fr' ? 'LUN' : 'MON'}</div>
            <div>{language === 'fr' ? 'MAR' : 'TUE'}</div>
            <div>{language === 'fr' ? 'MER' : 'WED'}</div>
            <div>{language === 'fr' ? 'JEU' : 'THU'}</div>
            <div>{language === 'fr' ? 'VEN' : 'FRI'}</div>
            <div>{language === 'fr' ? 'SAM' : 'SAT'}</div>
            <div>{language === 'fr' ? 'DIM' : 'SUN'}</div>
          </div>

          {/* Calendar Days Matrix */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDays.map((dateKey, index) => {
              if (!dateKey) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-[54px] sm:h-24 rounded-lg sm:rounded-xl bg-slate-950/40 border border-slate-900/50"
                  />
                );
              }

              const dayNum = parseInt(dateKey.split('-')[2]);
              const stats = dayStats[dateKey];
              const isSelected = selectedCalendarDay === dateKey;
              const isToday = dateKey === todayStr;

              // Contour Green for Positive, Red for Negative
              let borderClass = 'border-slate-800 hover:border-slate-700 bg-slate-950/80';
              if (stats) {
                if (stats.pnl > 0) {
                  borderClass = 'border-2 border-emerald-500/80 shadow-[0_0_12px_rgba(16,185,129,0.2)] bg-emerald-950/20';
                } else if (stats.pnl < 0) {
                  borderClass = 'border-2 border-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.2)] bg-rose-950/20';
                } else {
                  borderClass = 'border-2 border-amber-500/70 bg-amber-950/10';
                }
              }

              return (
                <div
                  key={dateKey}
                  onClick={() => {
                    if (stats) {
                      setSelectedCalendarDay(isSelected ? null : dateKey);
                      setViewMode('LIST');
                    }
                  }}
                  className={`min-h-[54px] sm:h-24 rounded-lg sm:rounded-xl p-1 sm:p-2 flex flex-col justify-between transition-all cursor-pointer relative overflow-hidden min-w-0 ${borderClass} ${
                    isSelected ? 'ring-2 ring-cyan-400' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5">
                    <span
                      className={`text-[10px] sm:text-xs font-bold font-mono px-1 sm:px-1.5 py-0.5 rounded ${
                        isToday
                          ? 'bg-cyan-500 text-slate-950 font-black'
                          : 'text-slate-300 bg-slate-900'
                      }`}
                    >
                      {dayNum}
                    </span>

                    {stats && (
                      <span className="hidden sm:inline text-[10px] font-mono font-bold bg-slate-800 text-slate-300 px-1.5 rounded">
                        {stats.count}T
                      </span>
                    )}
                  </div>

                  {stats ? (
                    <div className="space-y-0.5 min-w-0">
                      <div
                        className={`text-[9px] sm:text-xs font-black font-mono tracking-tight truncate ${
                          stats.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {stats.pnl >= 0 ? `+$${stats.pnl}` : `-$${Math.abs(stats.pnl)}`}
                      </div>

                      <div
                        className={`hidden sm:block text-[10px] font-mono font-bold truncate ${
                          stats.pips >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {stats.pips >= 0 ? `+${stats.pips.toFixed(1)}` : stats.pips.toFixed(1)} Pips
                      </div>

                      <div className="hidden sm:flex text-[9px] text-slate-400 items-center gap-1 font-mono">
                        <span className="text-emerald-400">{stats.wins}W</span>/
                        <span className="text-rose-400">{stats.losses}L</span>
                      </div>
                    </div>
                  ) : (
                    <div className="hidden sm:block text-[10px] text-slate-600 font-mono italic">Pas de trade</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DETAILED STATISTICS SUMMARY VIEW (when viewMode === 'STATS') */}
      {viewMode === 'STATS' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Header Banner & Quick Actions */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-6 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black text-slate-100 flex flex-wrap items-center gap-2">
                    <span>{language === 'fr' ? 'Rapport Analytique Complet des Statistiques' : 'Complete Statistics Summary Report'}</span>
                    <span className="text-xs font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/35 px-2.5 py-0.5 rounded-full">
                      {filteredEntries.length} {language === 'fr' ? 'Trades Analysés' : 'Trades Analyzed'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {language === 'fr'
                      ? 'Synthèse détaillée : Ratio Victoires/Défaites, Profit/Perte total, Rendement moyen par trade et performance par stratégie/actif.'
                      : 'Detailed synthesis: Win/Loss ratio, total profit/loss, average trade return, and performance breakdown by strategy/asset.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={() => handleExportJournalCSV(true)}
                  className="flex-1 sm:flex-initial justify-center flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 text-cyan-300 border border-cyan-500/40 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow"
                  title="Exporter ce rapport au format CSV"
                >
                  <Download className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>{language === 'fr' ? 'Exporter Rapport (.CSV)' : 'Export Report (.CSV)'}</span>
                </button>
                <button
                  onClick={() => setViewMode('LIST')}
                  className="flex-1 sm:flex-initial justify-center flex items-center gap-1.5 bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-all"
                >
                  <ListIcon className="w-4 h-4 text-slate-300 shrink-0" />
                  <span>{language === 'fr' ? 'Retour Liste' : 'Back to List'}</span>
                </button>
              </div>
            </div>

            {/* Core 3 Metrics Banner */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {/* 1. Win/Loss Ratio */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-cyan-500/30 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/10 rounded-full blur-2xl" />
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono flex items-center justify-between">
                  <span>{language === 'fr' ? 'Ratio Victoires / Défaites' : 'Win / Loss Ratio'}</span>
                  <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-3xl sm:text-4xl font-black font-mono mt-3 text-cyan-300">
                  {winLossRatio} <span className="text-xs font-normal text-slate-400">: 1</span>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-300 font-mono pt-3 border-t border-slate-900">
                  <span className="text-emerald-400 font-bold">{wins} {language === 'fr' ? 'Gagnés' : 'Wins'}</span>
                  <span className="text-rose-400 font-bold">{losses} {language === 'fr' ? 'Perdus' : 'Losses'}</span>
                  <span className="text-slate-400">{breakevens} BE / {opens} OPEN</span>
                </div>
              </div>

              {/* 2. Total Profit/Loss */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-emerald-500/30 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl" />
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono flex items-center justify-between">
                  <span>{language === 'fr' ? 'Profit / Perte Total' : 'Total Profit / Loss'}</span>
                  <DollarSign className="w-4 h-4 text-emerald-400" />
                </div>
                <div
                  className={`text-3xl sm:text-4xl font-black font-mono mt-3 ${
                    totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {totalPnl >= 0 ? `+$${totalPnl.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `-$${Math.abs(totalPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-300 font-mono pt-3 border-t border-slate-900">
                  <span>{language === 'fr' ? 'Gain Brut' : 'Gross Profit'}: <strong className="text-emerald-400">+${grossProfit.toFixed(2)}</strong></span>
                  <span>{language === 'fr' ? 'Perte Brute' : 'Gross Loss'}: <strong className="text-rose-400">-${grossLoss.toFixed(2)}</strong></span>
                </div>
              </div>

              {/* 3. Average Trade Return */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-purple-500/30 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl" />
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono flex items-center justify-between">
                  <span>{language === 'fr' ? 'Rendement Moyen par Trade' : 'Average Trade Return'}</span>
                  <TrendingUp className="w-4 h-4 text-purple-400" />
                </div>
                <div
                  className={`text-3xl sm:text-4xl font-black font-mono mt-3 ${
                    averageTradeReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {averageTradeReturn >= 0 ? `+$${averageTradeReturn.toFixed(2)}` : `-$${Math.abs(averageTradeReturn).toFixed(2)}`}
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-300 font-mono pt-3 border-t border-slate-900">
                  <span>{language === 'fr' ? 'Gain Moyen' : 'Avg Win'}: <strong className="text-emerald-400">+${avgWin.toFixed(2)}</strong></span>
                  <span>{language === 'fr' ? 'Perte Moy' : 'Avg Loss'}: <strong className="text-rose-400">-${avgLoss.toFixed(2)}</strong></span>
                </div>
              </div>
            </div>

            {/* Secondary KPI Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
                <span className="text-[11px] text-slate-400 font-semibold font-mono uppercase">{language === 'fr' ? 'Taux de Réussite' : 'Win Rate'}</span>
                <div className="text-xl font-black font-mono text-slate-100 mt-1">{winRate}%</div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{wins}/{wins+losses} {language === 'fr' ? 'trades clos' : 'closed'}</div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
                <span className="text-[11px] text-slate-400 font-semibold font-mono uppercase">{language === 'fr' ? 'Facteur de Profit' : 'Profit Factor'}</span>
                <div className="text-xl font-black font-mono text-amber-300 mt-1">{profitFactor}</div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{language === 'fr' ? 'Ratio Gain/Perte' : 'Gain/Loss Ratio'}</div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
                <span className="text-[11px] text-slate-400 font-semibold font-mono uppercase">{language === 'fr' ? 'Meilleur Trade' : 'Best Trade'}</span>
                <div className="text-xl font-black font-mono text-emerald-400 mt-1">{bestTrade > 0 ? `+$${bestTrade.toFixed(2)}` : '$0.00'}</div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{language === 'fr' ? 'Pire' : 'Worst'}: {worstTrade < 0 ? `-$${Math.abs(worstTrade).toFixed(2)}` : '$0.00'}</div>
              </div>
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
                <span className="text-[11px] text-slate-400 font-semibold font-mono uppercase">{language === 'fr' ? 'Pips Cumulés' : 'Total Pips'}</span>
                <div className={`text-xl font-black font-mono mt-1 ${totalPips >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {totalPips >= 0 ? `+${totalPips.toFixed(1)}` : totalPips.toFixed(1)}
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">{avgPips >= 0 ? `+${avgPips.toFixed(1)}` : avgPips.toFixed(1)} pips/trade</div>
              </div>
            </div>

            {/* Visual 'Equity Curve' Chart in Detailed Report */}
            <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-850">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-cyan-400" />
                  <div>
                    <h4 className="text-sm font-black font-mono text-slate-100 uppercase tracking-wider flex items-center gap-2">
                      <span>{language === 'fr' ? 'Courbe de Progression du Capital (Equity Curve)' : 'Equity Curve Capital Progression'}</span>
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      {language === 'fr'
                        ? 'Traçage temporel du P&L cumulé au fil des trades clôturés.'
                        : 'Temporal plotting of cumulative P&L across closed trades.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEquityMetric('PNL')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        equityMetric === 'PNL'
                          ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      $ P&L
                    </button>
                    <button
                      type="button"
                      onClick={() => setEquityMetric('PIPS')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        equityMetric === 'PIPS'
                          ? 'bg-slate-800 text-cyan-300 shadow font-black border border-cyan-500/30'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Pips
                    </button>
                  </div>
                </div>
              </div>

              {equityCurveData.length <= 1 ? (
                <div className="py-12 px-4 rounded-xl border border-dashed border-slate-800 text-center space-y-2">
                  <p className="text-xs font-bold text-slate-400">
                    {language === 'fr'
                      ? 'Aucune position clôturée pour tracer la courbe'
                      : 'No closed positions to plot the curve'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {language === 'fr'
                      ? 'Les trades en cours (OPEN) sont exclus jusqu\'à leur clôture.'
                      : 'Open trades are excluded until they are closed.'}
                  </p>
                </div>
              ) : (
                <div className="h-56 sm:h-72 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={equityCurveData}
                      margin={{ top: 10, right: 15, left: -5, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="equityGradDetailed" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                          <stop offset="60%" stopColor="#10b981" stopOpacity={0.12} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} vertical={false} />
                      <XAxis
                        dataKey="displayDate"
                        stroke="#64748b"
                        tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                      />
                      <YAxis
                        stroke="#64748b"
                        tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
                        tickFormatter={(v) => (equityMetric === 'PNL' ? `$${v}` : `${v}p`)}
                      />
                      <RechartsTooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const d = payload[0].payload;
                            return (
                              <div className="bg-slate-900 border border-slate-700 p-2.5 rounded-xl shadow-xl text-xs font-mono space-y-1">
                                <div className="text-slate-300 font-bold border-b border-slate-800 pb-1">
                                  {d.date} • Trade #{d.tradeIndex} ({d.symbol})
                                </div>
                                <div className="text-slate-400">
                                  Trade: <strong className={d.tradePnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{d.tradePnl >= 0 ? `+$${d.tradePnl.toFixed(2)}` : `-$${Math.abs(d.tradePnl).toFixed(2)}`}</strong>
                                </div>
                                <div className="text-slate-300">
                                  Cumulé: <strong className={d.cumulativePnl >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{d.cumulativePnl >= 0 ? `+$${d.cumulativePnl.toFixed(2)}` : `-$${Math.abs(d.cumulativePnl).toFixed(2)}`}</strong>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
                      <Area
                        type="monotone"
                        dataKey={equityMetric === 'PNL' ? 'cumulativePnl' : 'cumulativePips'}
                        stroke="#06b6d4"
                        strokeWidth={2.5}
                        fill="url(#equityGradDetailed)"
                        dot={{ r: 3, stroke: '#06b6d4', strokeWidth: 1.5, fill: '#0f172a' }}
                        activeDot={{ r: 5, stroke: '#38bdf8', strokeWidth: 2, fill: '#ffffff' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Long vs Short Comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="bg-slate-950/90 border border-emerald-500/20 p-3.5 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-emerald-400 uppercase font-mono flex items-center gap-1.5">
                    <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                    {language === 'fr' ? 'Positions Long (BUY)' : 'Long Positions (BUY)'}
                  </span>
                  <div className="text-base sm:text-lg font-black font-mono text-slate-100 mt-1">
                    {buyTrades.length} trades ({buyWinRate}% win)
                  </div>
                </div>
                <div className={`text-lg sm:text-xl font-black font-mono ${buyPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {buyPnl >= 0 ? `+$${buyPnl.toFixed(2)}` : `-$${Math.abs(buyPnl).toFixed(2)}`}
                </div>
              </div>

              <div className="bg-slate-950/90 border border-rose-500/20 p-3.5 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-rose-400 uppercase font-mono flex items-center gap-1.5">
                    <ArrowDownRight className="w-4 h-4 text-rose-400" />
                    {language === 'fr' ? 'Positions Short (SELL)' : 'Short Positions (SELL)'}
                  </span>
                  <div className="text-base sm:text-lg font-black font-mono text-slate-100 mt-1">
                    {sellTrades.length} trades ({sellWinRate}% win)
                  </div>
                </div>
                <div className={`text-lg sm:text-xl font-black font-mono ${sellPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {sellPnl >= 0 ? `+$${sellPnl.toFixed(2)}` : `-$${Math.abs(sellPnl).toFixed(2)}`}
                </div>
              </div>
            </div>
          </div>

          {/* Strategy Breakdown Table */}
          {strategyStats.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-xl space-y-3">
              <h4 className="text-sm font-black text-slate-200 uppercase tracking-wider font-mono flex items-center gap-2">
                <Target className="w-4 h-4 text-cyan-400" />
                <span>{language === 'fr' ? 'Performance par Stratégie' : 'Performance by Strategy'}</span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3 rounded-l-lg">{language === 'fr' ? 'Stratégie' : 'Strategy'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Trades' : 'Trades'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Ratio V/D' : 'W/L Ratio'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Win Rate' : 'Win Rate'}</th>
                      <th className="py-2.5 px-3 text-right">{language === 'fr' ? 'Rendement Moyen' : 'Avg Return'}</th>
                      <th className="py-2.5 px-3 text-right rounded-r-lg">{language === 'fr' ? 'P&L Total' : 'Total P&L'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {strategyStats.map((st) => (
                      <tr key={st.name} className="hover:bg-slate-850/50 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-200">{st.name}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">{st.count}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-cyan-300">{st.winLossRatio}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">{st.winRate}%</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold ${st.avgReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {st.avgReturn >= 0 ? `+$${st.avgReturn.toFixed(2)}` : `-$${Math.abs(st.avgReturn).toFixed(2)}`}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-black ${st.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {st.pnl >= 0 ? `+$${st.pnl.toFixed(2)}` : `-$${Math.abs(st.pnl).toFixed(2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Symbol Breakdown Table */}
          {symbolStats.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-xl space-y-3">
              <h4 className="text-sm font-black text-slate-200 uppercase tracking-wider font-mono flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <span>{language === 'fr' ? 'Performance par Actif / Symbole' : 'Performance by Asset / Symbol'}</span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase font-mono text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3 rounded-l-lg">{language === 'fr' ? 'Symbole' : 'Symbol'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Trades' : 'Trades'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Ratio V/D' : 'W/L Ratio'}</th>
                      <th className="py-2.5 px-3 text-center">{language === 'fr' ? 'Win Rate' : 'Win Rate'}</th>
                      <th className="py-2.5 px-3 text-right">{language === 'fr' ? 'Rendement Moyen' : 'Avg Return'}</th>
                      <th className="py-2.5 px-3 text-right rounded-r-lg">{language === 'fr' ? 'P&L Total' : 'Total P&L'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {symbolStats.map((sy) => (
                      <tr key={sy.name} className="hover:bg-slate-850/50 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-black text-cyan-300">{sy.name}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">{sy.count}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-cyan-300">{sy.winLossRatio}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-300">{sy.winRate}%</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold ${sy.avgReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {sy.avgReturn >= 0 ? `+$${sy.avgReturn.toFixed(2)}` : `-$${Math.abs(sy.avgReturn).toFixed(2)}`}
                        </td>
                        <td className={`py-2.5 px-3 text-right font-mono font-black ${sy.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {sy.pnl >= 0 ? `+$${sy.pnl.toFixed(2)}` : `-$${Math.abs(sy.pnl).toFixed(2)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Trades Table & Grid View with Green/Red Borders and clear Pips/Prices */}
      {viewMode !== 'STATS' && (
        <>
          {filteredEntries.length === 0 ? (
        <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-slate-850 flex items-center justify-center mx-auto text-slate-500">
            <BookOpen className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-300">
            {searchQuery || selectedStrategyFilter !== 'ALL'
              ? (language === 'fr'
                  ? `Aucun trade trouvé pour la recherche "${searchQuery || selectedStrategyFilter}"`
                  : `No trades found matching "${searchQuery || selectedStrategyFilter}"`)
              : (language === 'fr' ? 'Aucun trade ne correspond à cette sélection' : 'No trades match this selection')}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {searchQuery || selectedStrategyFilter !== 'ALL'
              ? (language === 'fr'
                  ? 'Vérifiez le symbole boursier (ex: EURUSD, NVDA) ou le nom de la stratégie, ou réinitialisez la recherche.'
                  : 'Check the asset symbol (e.g. EURUSD, NVDA) or the strategy name, or clear your search.')
              : (language === 'fr'
                  ? 'Ajustez les filtres de période ou le champ de recherche pour voir vos opérations, ou ajoutez un nouveau trade.'
                  : 'Adjust the period filters or search box to view trades, or record a new trade.')}
          </p>
          {searchQuery || selectedStrategyFilter !== 'ALL' ? (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedStrategyFilter('ALL');
                setSearchTarget('ALL');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition-all"
            >
              <X className="w-4 h-4" />
              <span>{language === 'fr' ? 'Effacer la recherche' : 'Clear search'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={handleOpenAdd}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter votre Premier Trade</span>
              </button>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold hover:bg-emerald-500/30 transition-all"
              >
                <Upload className="w-4 h-4" />
                <span>{language === 'fr' ? 'Importer un fichier CSV' : 'Import CSV File'}</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEntries.map((item) => {
            const isWin = item.status === 'WIN' || item.pnl > 0 || item.pips > 0;
            const isLoss = item.status === 'LOSS' || item.pnl < 0 || item.pips < 0;
            const isBreakeven = item.status === 'BREAKEVEN';

            // Outer Card Border styling (Green for WIN, Red for LOSS)
            let cardBorderStyle = 'border-2 border-slate-800 hover:border-slate-700 bg-slate-900';
            if (isWin) {
              cardBorderStyle =
                'border-2 border-emerald-500/90 shadow-[0_0_20px_rgba(16,185,129,0.2)] bg-slate-900/95';
            } else if (isLoss) {
              cardBorderStyle =
                'border-2 border-rose-500/90 shadow-[0_0_20px_rgba(244,63,94,0.2)] bg-slate-900/95';
            } else if (isBreakeven) {
              cardBorderStyle =
                'border-2 border-amber-500/80 shadow-[0_0_15px_rgba(245,158,11,0.15)] bg-slate-900/95';
            }

            // Price delta calculation
            const priceDelta = (item.exitPrice - item.entryPrice).toFixed(4);

            return (
              <div
                key={item.id}
                className={`rounded-2xl p-3.5 sm:p-5 transition-all shadow-xl space-y-4 ${cardBorderStyle}`}
              >
                {/* Row Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <div
                      className={`px-3 py-1 rounded-xl text-xs font-black uppercase font-mono flex items-center gap-1.5 border shadow-sm ${
                        item.type === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                      }`}
                    >
                      {item.type === 'BUY' ? (
                        <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4 text-rose-400" />
                      )}
                      <span>{item.type}</span>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-black text-slate-100 font-mono tracking-wide">
                          {item.symbol}
                        </h4>
                        {/* Status Label Badge */}
                        <div
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border font-mono flex items-center gap-1 ${
                            isWin
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                              : isLoss
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500'
                              : isBreakeven
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                              : 'bg-cyan-500/20 text-cyan-300 border-cyan-500'
                          }`}
                        >
                          {isWin && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                          {isLoss && <XCircle className="w-3.5 h-3.5 text-rose-400" />}
                          {isBreakeven && <HelpCircle className="w-3.5 h-3.5 text-amber-400" />}
                          <span>{item.status}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                        <span className="flex items-center gap-1 font-mono">
                          <CalendarIcon className="w-3 h-3 text-cyan-400" />
                          {item.date}
                        </span>
                        {item.strategy && (
                          <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-[11px] font-semibold">
                            {item.strategy}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Action Edit/Delete */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors"
                        title="Éditer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeleteEntry(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Data Grid with Green & Red Border Indicators for Pips, Prices, and PnL */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                  {/* Indicator Box 1: Pips (+/-) */}
                  <div
                    className={`p-3 rounded-xl border flex flex-col justify-between ${
                      item.pips >= 0
                        ? 'bg-emerald-950/30 border-emerald-500/60 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
                        : 'bg-rose-950/30 border-rose-500/60 shadow-[0_0_10px_rgba(244,63,94,0.1)]'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400 font-bold uppercase font-mono flex items-center justify-between">
                      <span>Nombre de Pips</span>
                      <Hash className="w-3 h-3" />
                    </div>
                    <div
                      className={`text-base font-black font-mono mt-1 ${
                        item.pips >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {item.pips >= 0 ? `+${item.pips}` : item.pips} Pips
                    </div>
                  </div>

                  {/* Indicator Box 2: Prices (Entrée & Sortie) */}
                  <div
                    className={`p-3 rounded-xl border flex flex-col justify-between col-span-2 sm:col-span-2 lg:col-span-2 ${
                      item.exitPrice >= item.entryPrice && item.type === 'BUY'
                        ? 'bg-emerald-950/30 border-emerald-500/60'
                        : item.exitPrice <= item.entryPrice && item.type === 'SELL'
                        ? 'bg-emerald-950/30 border-emerald-500/60'
                        : 'bg-rose-950/30 border-rose-500/60'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400 font-bold uppercase font-mono flex items-center justify-between">
                      <span>Prix d'Entrée & Prix de Sortie</span>
                      <TrendingUp className="w-3 h-3 text-cyan-400" />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-1 font-mono">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Entrée</span>
                        <span className="text-xs font-bold text-slate-200">${item.entryPrice}</span>
                      </div>
                      <span className="text-slate-500 font-bold">➔</span>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Sortie</span>
                        <span className="text-xs font-bold text-slate-100">${item.exitPrice}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Écart</span>
                        <span
                          className={`text-xs font-black ${
                            parseFloat(priceDelta) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {parseFloat(priceDelta) >= 0 ? `+${priceDelta}` : priceDelta}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Indicator Box 3: P&L ($) */}
                  <div
                    className={`p-3 rounded-xl border flex flex-col justify-between ${
                      item.pnl >= 0
                        ? 'bg-emerald-950/40 border-emerald-500/80 shadow-[0_0_12px_rgba(16,185,129,0.15)]'
                        : 'bg-rose-950/40 border-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.15)]'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400 font-bold uppercase font-mono flex items-center justify-between">
                      <span>Profit & Perte ($)</span>
                      <DollarSign className="w-3 h-3 text-emerald-400" />
                    </div>
                    <div
                      className={`text-base font-black font-mono mt-1 ${
                        item.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {item.pnl >= 0 ? `+$${item.pnl}` : `-$${Math.abs(item.pnl)}`}
                    </div>
                  </div>

                  {/* Indicator Box 4: Lot size */}
                  <div className="p-3 rounded-xl border border-slate-800 bg-slate-950 flex flex-col justify-between">
                    <div className="text-[10px] text-slate-400 font-bold uppercase font-mono">
                      Lot & Stratégie
                    </div>
                    <div className="text-xs font-bold font-mono text-purple-300 mt-1">
                      {item.lotSize} Lot{item.lotSize > 1 ? 's' : ''}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {item.strategy || 'Standard'}
                    </div>
                  </div>
                </div>

                {/* Notes & Screenshots */}
                {item.notes && (
                  <div className="bg-slate-950/70 border border-slate-800 p-2.5 rounded-xl text-xs text-slate-300">
                    <span className="font-bold text-slate-400 mr-1.5">Note :</span>
                    {item.notes}
                  </div>
                )}

                {/* Screenshots Gallery Section */}
                {item.screenshots && item.screenshots.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Captures d'Écran du Graphique ({item.screenshots.length}) :</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {item.screenshots.map((img, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedScreenshot(img)}
                          className="relative group w-24 h-20 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 cursor-pointer shadow-md hover:border-cyan-400 transition-all"
                        >
                          <img
                            src={img}
                            alt={`Screenshot ${idx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Maximize2 className="w-4 h-4 text-white" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Modal Form for Add/Edit Trade */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-slate-750 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden relative animate-in fade-in zoom-in duration-200 my-2 sm:my-8 max-h-[92dvh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-cyan-400 shrink-0" />
                <span>{editingId ? 'Modifier l\'Entrée au Journal' : 'Ajouter un Trade au Journal'}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Date du Trade :
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Symbole de l'Actif :
                  </label>
                  <input
                    type="text"
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    placeholder="Ex: EUR/USD, BTC/USDT, AAPL"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono uppercase focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Sens / Direction :
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'BUY' | 'SELL')}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500"
                  >
                    <option value="BUY">BUY / LONG (Achat)</option>
                    <option value="SELL">SELL / SHORT (Vente)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Taille de Lot (Lot Size) :
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={lotSize}
                    onChange={(e) => setLotSize(parseFloat(e.target.value) || 0)}
                    placeholder="0.10"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pips (+/-) :
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={pips}
                    onChange={(e) => setPips(parseFloat(e.target.value) || 0)}
                    placeholder="Ex: +35 ou -15"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prix d'Entrée / Achat :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={entryPrice || ''}
                    onChange={(e) => setEntryPrice(parseFloat(e.target.value) || 0)}
                    placeholder="Ex: 1.0820 ou 65400"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prix de Sortie / Vente :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={exitPrice || ''}
                    onChange={(e) => setExitPrice(parseFloat(e.target.value) || 0)}
                    placeholder="Ex: 1.08625 ou 65800"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* CALCULATEUR AUTOMATIQUE DE PIPS & DISTANCE DÉCIMALE */}
              <div className="bg-slate-950 border border-cyan-500/30 rounded-2xl p-3 sm:p-4 space-y-3 shadow-inner">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-400">
                      <Calculator className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-extrabold text-cyan-300">
                        Calculateur Automatique de Pips & Distance
                      </span>
                      <p className="text-[10px] text-slate-400">
                        Calcul en temps réel de la distance décimale entre Achat et Vente
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyAutoCalc}
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-bold text-[11px] shadow-sm flex items-center gap-1 transition-all"
                    title="Forcer l'application des pips et P&L calculés"
                  >
                    <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                    <span>Appliquer au Trade</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 font-sans font-medium">Écart Décimal Brut</div>
                    <div className="text-xs font-bold text-slate-100 mt-0.5">
                      {entryPrice > 0 && exitPrice > 0 ? Math.abs(exitPrice - entryPrice).toFixed(5) : '0.00000'}
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 font-sans font-medium">Variation (Achat/Vente)</div>
                    <div className={`text-xs font-bold mt-0.5 ${directionalDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {entryPrice > 0 && exitPrice > 0 ? (directionalDelta >= 0 ? `+${directionalDelta.toFixed(5)}` : directionalDelta.toFixed(5)) : '0.00000'}
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-cyan-500/40 rounded-xl p-2 bg-cyan-950/20">
                    <div className="text-[10px] text-cyan-300 font-sans font-semibold">Pips / Points</div>
                    <div className={`text-xs font-black mt-0.5 ${computedPips >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {computedPips >= 0 ? `+${computedPips}` : computedPips} Pips
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                    <div className="text-[10px] text-slate-400 font-sans font-medium">P&L Estimé ($)</div>
                    <div className={`text-xs font-bold mt-0.5 ${computedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {computedPnl >= 0 ? `+$${computedPnl}` : `-$${Math.abs(computedPnl)}`}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-400">
                    <span>Échelle détectée :</span>
                    <span className="font-bold text-cyan-300 font-mono bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-800/40">
                      {currentPipFactorObj.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-slate-400 text-[10px]">Changer échelle :</span>
                    <select
                      value={effectivePipFactor}
                      onChange={(e) => setPipFactorOverride(parseFloat(e.target.value))}
                      className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-200 font-mono focus:outline-none focus:border-cyan-500"
                    >
                      <option value={10000}>0.0001 (Forex standard)</option>
                      <option value={100}>0.01 (Forex JPY)</option>
                      <option value={10}>0.10 (Or & Métaux)</option>
                      <option value={1}>1.0 (Indices & Cryptos)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Profit & Perte ($ P&L) :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={pnl || ''}
                    onChange={(e) => setPnl(parseFloat(e.target.value) || 0)}
                    placeholder="Auto-calculé ou saisi"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Résultat / Statut :
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500"
                  >
                    <option value="WIN">WIN (Gagné)</option>
                    <option value="LOSS">LOSS (Perdu)</option>
                    <option value="BREAKEVEN">BREAKEVEN (Égalité)</option>
                    <option value="OPEN">OPEN (Position En cours)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Stratégie / Setup :
                  </label>
                  <input
                    type="text"
                    value={strategy}
                    onChange={(e) => setStrategy(e.target.value)}
                    placeholder="Ex: Smart Money / Order Block"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Notes & Analyse Personnelle :
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Expliquez la raison de la prise de position, la gestion des émotions..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Upload Screenshots Section */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Captures d'Écran du Graphique (Drag & Drop / Sélection) :</span>
                </label>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleFileUpload(e.dataTransfer.files);
                  }}
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
                    dragActive
                      ? 'border-cyan-400 bg-cyan-500/10'
                      : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    id="chart-screenshot-input"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e.target.files)}
                  />
                  <label htmlFor="chart-screenshot-input" className="cursor-pointer space-y-1 block">
                    <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                    <div className="text-xs font-semibold text-slate-300">
                      Glissez-déposez vos captures d'écran ici, ou <span className="text-cyan-400 underline">parcourez</span>
                    </div>
                    <div className="text-[11px] text-slate-500">Formats acceptés: PNG, JPG, WEBP</div>
                  </label>
                </div>

                {/* Screenshots Thumbnails */}
                {screenshots.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {screenshots.map((img, idx) => (
                      <div key={idx} className="relative w-20 h-16 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 group">
                        <img src={img} alt="Thumb" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 p-1 rounded-full bg-rose-500 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 shadow-md transition-all"
                >
                  {editingId ? 'Enregistrer les Modifications' : 'Enregistrer au Journal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto animate-in fade-in">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl max-w-2xl w-full p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl relative max-h-[92dvh] overflow-y-auto my-2 sm:my-4 flex flex-col">
            <button
              onClick={() => {
                setIsImportModalOpen(false);
                setImportFile(null);
                setImportPreview([]);
                setImportError(null);
              }}
              className="absolute top-4 right-4 sm:top-5 sm:right-5 text-slate-400 hover:text-slate-200 p-1 rounded-full hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <Upload className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-100">
                  {language === 'fr' ? 'Importer des Trades Historiques (.CSV)' : 'Import Historical Trades (.CSV)'}
                </h3>
                <p className="text-xs text-slate-400">
                  {language === 'fr'
                    ? 'Chargez un fichier CSV pour peupler votre journal de trading automatiquement.'
                    : 'Upload a CSV file to automatically populate your historical trade entries.'}
                </p>
              </div>
            </div>

            {importError && (
              <div className="p-3.5 bg-rose-950/60 border border-rose-500/50 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{importError}</span>
              </div>
            )}

            {/* Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                  handleCSVFileChange(e.dataTransfer.files[0]);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                isDragOver
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-slate-700 hover:border-emerald-500/50 bg-slate-950/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleCSVFileChange(e.target.files[0]);
                  }
                }}
              />
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 mb-2">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div className="text-xs font-bold text-slate-200">
                {importFile
                  ? `${importFile.name} (${(importFile.size / 1024).toFixed(1)} KB)`
                  : language === 'fr'
                  ? 'Glissez votre fichier CSV ici ou cliquez pour parcourir'
                  : 'Drop your CSV file here or click to browse'}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {language === 'fr'
                  ? 'Prend en charge les formats séparés par virgules ou points-virgules (Excel, Sheets, MetaTrader).'
                  : 'Supports comma and semicolon separated formats (Excel, Google Sheets, MetaTrader).'}
              </p>
            </div>

            {/* Download Template & Quick Info */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <span className="text-slate-400 text-[11px]">
                {language === 'fr' ? 'Besoin d\'un modèle de colonnes ?' : 'Need an example template?'}
              </span>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-bold hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? 'Télécharger modèle CSV' : 'Download CSV Template'}</span>
              </button>
            </div>

            {/* Preview of Parsed Trades */}
            {importPreview.length > 0 && (
              <div className="space-y-2 flex-1 overflow-hidden flex flex-col">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    {importPreview.length} {language === 'fr' ? 'trades détectés et prêts à importer' : 'trades parsed and ready to import'}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    ID & Horodatage générés automatiquement
                  </span>
                </div>

                <div className="overflow-x-auto max-h-48 border border-slate-800 rounded-xl bg-slate-950/80">
                  <table className="w-full text-[11px] font-mono text-left">
                    <thead className="bg-slate-900 text-slate-400 sticky top-0">
                      <tr>
                        <th className="p-2">Date</th>
                        <th className="p-2">Symbole</th>
                        <th className="p-2">Type</th>
                        <th className="p-2">Lot</th>
                        <th className="p-2">Pips</th>
                        <th className="p-2">PnL</th>
                        <th className="p-2">Statut</th>
                        <th className="p-2">Stratégie</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850 text-slate-200">
                      {importPreview.slice(0, 10).map((t, idx) => (
                        <tr key={idx} className="hover:bg-slate-900/50">
                          <td className="p-2 text-slate-400">{t.date}</td>
                          <td className="p-2 font-bold text-cyan-300">{t.symbol}</td>
                          <td className="p-2 font-bold">
                            <span className={t.type === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>{t.type}</span>
                          </td>
                          <td className="p-2">{t.lotSize}</td>
                          <td className="p-2">{t.pips >= 0 ? `+${t.pips}` : t.pips}</td>
                          <td className="p-2 font-bold">
                            <span className={t.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                              {t.pnl >= 0 ? `+$${t.pnl}` : `-$${Math.abs(t.pnl)}`}
                            </span>
                          </td>
                          <td className="p-2">
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                              {t.status}
                            </span>
                          </td>
                          <td className="p-2 text-slate-400 truncate max-w-[120px]">{t.strategy || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {importPreview.length > 10 && (
                    <div className="p-2 text-center text-[10px] text-slate-500 bg-slate-900/50">
                      ... et {importPreview.length - 10} autre(s) trade(s) supplémentaire(s)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportFile(null);
                  setImportPreview([]);
                  setImportError(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-800 transition-colors"
              >
                {language === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={importPreview.length === 0}
                onClick={handleConfirmImport}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {language === 'fr'
                    ? `Confirmer l'import (${importPreview.length} trades)`
                    : `Confirm Import (${importPreview.length} trades)`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Screenshot Modal */}
      {selectedScreenshot && (
        <div
          onClick={() => setSelectedScreenshot(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/90 backdrop-blur-md cursor-pointer animate-in fade-in"
        >
          <div className="relative max-w-5xl max-h-[92dvh] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
            <button
              onClick={() => setSelectedScreenshot(null)}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 rounded-full bg-slate-950/80 text-white hover:bg-rose-500 transition-colors z-10"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={selectedScreenshot}
              alt="Agrandissement Graphique"
              className="max-w-full max-h-[85dvh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};
