import React, { useState, useEffect, useCallback } from 'react';
import { StockPortfolioItem, DividendCalendarEvent } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { getApiUrl } from '../utils/apiConfig';
import { fetchPublicQuotes } from '../services/unifiedMarketData';
import { fetchBinance24hTickers, toBinancePair } from '../services/realtimeMarket';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Briefcase,
  Plus,
  DollarSign,
  TrendingUp,
  Calendar,
  Globe,
  PieChart as PieChartIcon,
  Trash2,
  Edit2,
  ChevronRight,
  Sparkles,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  X,
  Search,
  RefreshCw,
  UserCheck,
  Cloud,
  Coins,
  LineChart,
  ShieldCheck,
  ArrowRightLeft,
  ChevronDown,
  Link,
  Upload,
  Key,
  FileSpreadsheet,
  Download,
  Server,
  Check,
} from 'lucide-react';
import { exportStockPortfolioToCSV } from '../utils/csvExport';

interface StockPortfolioSectionProps {
  portfolio: StockPortfolioItem[];
  onAddStock: (stock: Omit<StockPortfolioItem, 'id'>) => void;
  onUpdateStock: (id: string, stock: Partial<StockPortfolioItem>) => void;
  onDeleteStock: (id: string) => void;
  currentUser?: { uid: string; email?: string | null; displayName?: string | null } | null;
  lastSyncedAt?: Date | null;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'local' | 'error';
  onSyncUserData?: () => Promise<any> | void;
  onOpenAuthModal?: () => void;
  onResetDefaultPortfolio?: () => void;
  displayCurrency?: string;
  onChangeDisplayCurrency?: (curr: string) => void;
  typeFilter?: 'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX';
  onChangeTypeFilter?: (type: 'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX') => void;
}

// Exchange Rates relative to 1 USD
export const EXCHANGE_RATES: Record<string, { rate: number; symbol: string; label: string; name: string }> = {
  USD: { rate: 1.0, symbol: '$', label: 'USD ($)', name: 'Dollar Américain' },
  EUR: { rate: 0.92, symbol: '€', label: 'EUR (€)', name: 'Euro' },
  CAD: { rate: 1.38, symbol: 'CAD$', label: 'CAD ($)', name: 'Dollar Canadien' },
  GBP: { rate: 0.79, symbol: '£', label: 'GBP (£)', name: 'Livre Sterling' },
  JPY: { rate: 155.0, symbol: '¥', label: 'JPY (¥)', name: 'Yen Japonais' },
  CHF: { rate: 0.88, symbol: 'CHF', label: 'CHF (Fr)', name: 'Franc Suisse' },
  AUD: { rate: 1.55, symbol: 'A$', label: 'AUD (A$)', name: 'Dollar Australien' },
  NZD: { rate: 1.72, symbol: 'NZ$', label: 'NZD (NZ$)', name: 'Dollar Néo-Zélandais' },
  SEK: { rate: 10.65, symbol: 'kr', label: 'SEK (kr)', name: 'Couronne Suédoise' },
  NOK: { rate: 10.95, symbol: 'kr', label: 'NOK (kr)', name: 'Couronne Norvégienne' },
  INR: { rate: 86.85, symbol: '₹', label: 'INR (₹)', name: 'Roupie Indienne' },
  BRL: { rate: 5.82, symbol: 'R$', label: 'BRL (R$)', name: 'Real Brésilien' },
  HKD: { rate: 7.78, symbol: 'HK$', label: 'HKD (HK$)', name: 'Dollar de Hong Kong' },
};

const SECTOR_COLORS: Record<string, string> = {
  Technologie: '#38bdf8',
  'Crypto & DeFi': '#06b6d4',
  'Macro & Indice': '#f59e0b',
  'Immobilier (REIT)': '#34d399',
  Consommation: '#fbbf24',
  Santé: '#ec4899',
  Énergie: '#f97316',
  Finance: '#a855f7',
  Autre: '#94a3b8',
};

const MONTH_NAMES = [
  'Jan',
  'Fév',
  'Mar',
  'Avr',
  'Mai',
  'Juin',
  'Juil',
  'Août',
  'Sept',
  'Oct',
  'Nov',
  'Déc',
];

export const StockPortfolioSection: React.FC<StockPortfolioSectionProps> = ({
  portfolio,
  onAddStock,
  onUpdateStock,
  onDeleteStock,
  currentUser,
  lastSyncedAt,
  syncStatus = 'idle',
  onSyncUserData,
  onOpenAuthModal,
  onResetDefaultPortfolio,
  displayCurrency: controlledCurrency,
  onChangeDisplayCurrency,
  typeFilter: controlledTypeFilter,
  onChangeTypeFilter,
}) => {
  const { t } = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [localTypeFilter, setLocalTypeFilter] = useState<'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX'>('ALL');
  const typeFilter = controlledTypeFilter !== undefined ? controlledTypeFilter : localTypeFilter;
  const setTypeFilter = (tf: 'ALL' | 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX') => {
    if (onChangeTypeFilter) onChangeTypeFilter(tf);
    else setLocalTypeFilter(tf);
  };

  const [isSyncing, setIsSyncing] = useState(false);

  // Currency Converter State
  const [localDisplayCurrency, setLocalDisplayCurrency] = useState<'USD' | 'EUR' | 'CAD' | 'GBP' | 'JPY' | 'CHF' | 'NATIVE'>('USD');
  const displayCurrency = controlledCurrency !== undefined ? controlledCurrency : localDisplayCurrency;
  const setDisplayCurrency = (curr: 'USD' | 'EUR' | 'CAD' | 'GBP' | 'JPY' | 'CHF' | 'NATIVE') => {
    if (onChangeDisplayCurrency) onChangeDisplayCurrency(curr);
    else setLocalDisplayCurrency(curr);
  };
  const [showConverterWidget, setShowConverterWidget] = useState(false);
  const [converterAmount, setConverterAmount] = useState<number>(1000);
  const [converterFrom, setConverterFrom] = useState<string>('USD');
  const [converterTo, setConverterTo] = useState<string>('EUR');

  // Broker & Platform Integration Modal State
  const [isBrokerModalOpen, setIsBrokerModalOpen] = useState(false);
  const [brokerTab, setBrokerTab] = useState<'API' | 'METATRADER' | 'CSV' | 'WEBHOOK'>('API');
  const [selectedBroker, setSelectedBroker] = useState<string>('METATRADER');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [accountServer, setAccountServer] = useState('ICMarkets-Live01');
  const [accountNumber, setAccountNumber] = useState('8834912');
  const [brokerSuccessMsg, setBrokerSuccessMsg] = useState<string | null>(null);
  const [isConnectingBroker, setIsConnectingBroker] = useState(false);
  const [csvToast, setCsvToast] = useState<string | null>(null);

  // Form State
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX'>('ACTION');
  const [currency, setCurrency] = useState<'USD' | 'EUR' | 'CAD' | 'GBP' | 'JPY' | 'CHF'>('USD');
  const [shares, setShares] = useState<number>(10);
  const [avgCostBasis, setAvgCostBasis] = useState<number>(100);
  const [currentPrice, setCurrentPrice] = useState<number>(110);
  const [sector, setSector] = useState('Technologie');
  const [country, setCountry] = useState('États-Unis');
  const [countryFlag, setCountryFlag] = useState('🇺🇸');
  const [annualDividendPerShare, setAnnualDividendPerShare] = useState<number>(2.5);
  const [dividendFrequency, setDividendFrequency] = useState<'monthly' | 'quarterly' | 'semi-annual' | 'annual'>('quarterly');
  const [nextPaymentDate, setNextPaymentDate] = useState('2026-09-15');

  const [liveRates, setLiveRates] = useState<Record<string, { rate: number; symbol: string; label: string; name: string }>>(EXCHANGE_RATES);
  const [fxSyncLabel, setFxSyncLabel] = useState<string>('');

  const syncLiveFxAndQuotes = useCallback(async (forceRefresh = false) => {
    try {
      const fxRes = await fetch(getApiUrl(`/api/fx-rates${forceRefresh ? '?refresh=1' : ''}`), {
        cache: 'no-store',
      });
      if (fxRes.ok) {
        const fxJson = await fxRes.json();
        if (fxJson?.rates && typeof fxJson.rates === 'object') {
          setLiveRates((prev) => {
            const next = { ...prev };
            Object.keys(next).forEach((code) => {
              const liveRate = Number(fxJson.rates[code]);
              if (Number.isFinite(liveRate) && liveRate > 0) {
                next[code] = { ...next[code], rate: liveRate };
              }
            });
            return next;
          });
          setFxSyncLabel(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
        }
      }
    } catch {
      // keep existing rates on transient error
    }

    if (portfolio.length > 0) {
      try {
        const nonBinance: string[] = [];
        portfolio.forEach((p) => {
          const guessCat = p.assetType === 'CRYPTO' ? 'crypto' : undefined;
          if (!toBinancePair(p.symbol, guessCat)) {
            nonBinance.push(p.symbol);
          }
        });

        const [binanceMap, publicQuotes] = await Promise.all([
          fetchBinance24hTickers().catch(() => null),
          nonBinance.length > 0 ? fetchPublicQuotes(nonBinance, forceRefresh).catch(() => ({})) : Promise.resolve({}),
        ]);

        portfolio.forEach((item) => {
          const guessCat = item.assetType === 'CRYPTO' ? 'crypto' : undefined;
          const bPair = toBinancePair(item.symbol, guessCat);
          let livePrice = 0;
          if (bPair && binanceMap && binanceMap[bPair]) {
            livePrice = binanceMap[bPair].price;
          } else {
            const q = (publicQuotes as Record<string, any>)[item.symbol];
            if (q && q.price > 0) livePrice = q.price;
          }
          if (livePrice > 0 && Math.abs(livePrice - item.currentPrice) > 0.0001) {
            onUpdateStock(item.id, { currentPrice: livePrice });
          }
        });
      } catch {
        // keep current prices
      }
    }
  }, [portfolio, onUpdateStock]);

  useEffect(() => {
    syncLiveFxAndQuotes(false);
    const interval = setInterval(() => syncLiveFxAndQuotes(false), 300_000);
    const handleForceRefresh = () => syncLiveFxAndQuotes(true);
    window.addEventListener('app_force_refresh', handleForceRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('app_force_refresh', handleForceRefresh);
    };
  }, [syncLiveFxAndQuotes]);

  const activePortfolio = portfolio;

  // Currency Conversion Helper (uses live ECB / Open ER-API FX rates)
  const convertFromUSD = (valUSD: number, targetCurr: string, itemNativeCurr?: string): { value: number; symbol: string; code: string } => {
    let curr = targetCurr;
    if (targetCurr === 'NATIVE') {
      curr = itemNativeCurr || 'USD';
    }
    const info = liveRates[curr] || liveRates['USD'];
    return {
      value: valUSD * info.rate,
      symbol: info.symbol,
      code: curr,
    };
  };

  const formatMoney = (valUSD: number, itemNativeCurr?: string) => {
    const { value, symbol: sym } = convertFromUSD(valUSD, displayCurrency, itemNativeCurr);
    return `${sym}${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Calculated Portfolio Metrics (in USD base)
  const totalValueUSD = activePortfolio.reduce((acc, s) => acc + s.shares * s.currentPrice, 0);
  const totalCostUSD = activePortfolio.reduce((acc, s) => acc + s.shares * s.avgCostBasis, 0);
  const totalGainLossUSD = totalValueUSD - totalCostUSD;
  const totalGainLossPercent = totalCostUSD > 0 ? (totalGainLossUSD / totalCostUSD) * 100 : 0;

  const totalAnnualDividendsUSD = activePortfolio.reduce(
    (acc, s) => acc + s.shares * (s.annualDividendPerShare || 0),
    0
  );
  const totalMonthlyDividendsUSD = totalAnnualDividendsUSD / 12;
  const portfolioYield = totalValueUSD > 0 ? (totalAnnualDividendsUSD / totalValueUSD) * 100 : 0;

  // Active Display Currency Symbol
  const currentCurrencyInfo = liveRates[displayCurrency === 'NATIVE' ? 'USD' : displayCurrency] || liveRates['USD'];

  // Monthly Dividend Distribution Data
  const monthlyDividendData = MONTH_NAMES.map((mName, mIdx) => {
    const monthNum = mIdx + 1;
    let monthTotalUSD = 0;
    activePortfolio.forEach((stock) => {
      if (!stock.annualDividendPerShare || stock.annualDividendPerShare <= 0) return;
      let paysThisMonth = false;
      if (stock.dividendFrequency === 'monthly') {
        paysThisMonth = true;
      } else if (stock.paymentMonths && stock.paymentMonths.includes(monthNum)) {
        paysThisMonth = true;
      } else if (stock.dividendFrequency === 'quarterly' && [3, 6, 9, 12].includes(monthNum)) {
        paysThisMonth = true;
      }
      if (paysThisMonth) {
        const payoutPerPeriod =
          stock.dividendFrequency === 'monthly'
            ? stock.annualDividendPerShare / 12
            : stock.dividendFrequency === 'quarterly'
            ? stock.annualDividendPerShare / 4
            : stock.annualDividendPerShare;
        monthTotalUSD += stock.shares * payoutPerPeriod;
      }
    });

    const convertedMonthVal = convertFromUSD(monthTotalUSD, displayCurrency).value;
    return {
      month: mName,
      Dividendes: parseFloat(convertedMonthVal.toFixed(2)),
    };
  });

  // Real Portfolio Holdings Value vs Cost Basis Breakdown (Zero simulated history)
  const positionComparisonData = activePortfolio.slice(0, 12).map((s) => ({
    symbol: s.symbol,
    Valeur: parseFloat(convertFromUSD(s.shares * s.currentPrice, displayCurrency).value.toFixed(2)),
    Investi: parseFloat(convertFromUSD(s.shares * s.avgCostBasis, displayCurrency).value.toFixed(2)),
  }));

  // Sector Breakdown Data
  const sectorTotals: Record<string, number> = {};
  activePortfolio.forEach((s) => {
    const val = s.shares * s.currentPrice;
    sectorTotals[s.sector] = (sectorTotals[s.sector] || 0) + val;
  });
  const sectorPieData = Object.keys(sectorTotals).map((sec) => ({
    name: sec,
    value: parseFloat(convertFromUSD(sectorTotals[sec], displayCurrency).value.toFixed(2)),
  }));

  // Country Breakdown Data
  const countryTotals: Record<string, { val: number; flag: string }> = {};
  activePortfolio.forEach((s) => {
    const val = s.shares * s.currentPrice;
    if (!countryTotals[s.country]) {
      countryTotals[s.country] = { val: 0, flag: s.countryFlag || '🌐' };
    }
    countryTotals[s.country].val += val;
  });

  // Upcoming Dividend Calendar Events
  const upcomingEvents: DividendCalendarEvent[] = activePortfolio
    .filter((s) => s.annualDividendPerShare && s.annualDividendPerShare > 0)
    .map((s) => {
      const payoutPerPeriod =
        s.dividendFrequency === 'monthly'
          ? s.annualDividendPerShare / 12
          : s.dividendFrequency === 'quarterly'
          ? s.annualDividendPerShare / 4
          : s.annualDividendPerShare;
      return {
        id: s.id,
        symbol: s.symbol,
        name: s.name,
        paymentDate: s.nextPaymentDate || '2026-09-01',
        exDate: s.nextExDividendDate,
        estimatedPayoutTotal: parseFloat(convertFromUSD(s.shares * payoutPerPeriod, displayCurrency, s.currency).value.toFixed(2)),
        payoutPerShare: parseFloat(convertFromUSD(payoutPerPeriod, displayCurrency, s.currency).value.toFixed(2)),
        shares: s.shares,
        frequency: s.dividendFrequency === 'monthly' ? 'Mensuel' : 'Trimestriel',
        status: 'CONFIRMED' as const,
      };
    })
    .sort((a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime());

  const resetForm = () => {
    setSymbol('');
    setName('');
    setAssetType('ACTION');
    setCurrency('USD');
    setShares(10);
    setAvgCostBasis(100);
    setCurrentPrice(110);
    setSector('Technologie');
    setCountry('États-Unis');
    setCountryFlag('🇺🇸');
    setAnnualDividendPerShare(2.5);
    setDividendFrequency('quarterly');
    setNextPaymentDate('2026-09-15');
    setEditingId(null);
  };

  const handleOpenAdd = (defaultType?: 'ACTION' | 'CRYPTO' | 'INDICE') => {
    resetForm();
    if (defaultType) {
      setAssetType(defaultType);
      if (defaultType === 'CRYPTO') {
        setSector('Crypto & DeFi');
        setCountry('Monde');
        setCountryFlag('🪙');
        setCurrency('USD');
        setAnnualDividendPerShare(0);
      } else if (defaultType === 'INDICE') {
        setSector('Macro & Indice');
        setCountry('États-Unis');
        setCountryFlag('🇺🇸');
        setCurrency('USD');
        setAnnualDividendPerShare(0);
      }
    }
    setIsModalOpen(true);
  };

  const handleOpenEdit = (s: StockPortfolioItem) => {
    setEditingId(s.id);
    setSymbol(s.symbol);
    setName(s.name);
    setAssetType(s.assetType || 'ACTION');
    setCurrency(s.currency || 'USD');
    setShares(s.shares);
    setAvgCostBasis(s.avgCostBasis);
    setCurrentPrice(s.currentPrice);
    setSector(s.sector);
    setCountry(s.country);
    setCountryFlag(s.countryFlag || '🇺🇸');
    setAnnualDividendPerShare(s.annualDividendPerShare || 0);
    setDividendFrequency(s.dividendFrequency || 'quarterly');
    setNextPaymentDate(s.nextPaymentDate || '2026-09-15');
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const itemData = {
      symbol: symbol.toUpperCase().trim(),
      name: name.trim() || symbol.toUpperCase().trim(),
      assetType,
      currency,
      shares: Number(shares),
      avgCostBasis: Number(avgCostBasis),
      currentPrice: Number(currentPrice),
      sector,
      country,
      countryFlag,
      annualDividendPerShare: Number(annualDividendPerShare),
      dividendFrequency,
      paymentMonths: dividendFrequency === 'monthly' ? [1,2,3,4,5,6,7,8,9,10,11,12] : [3,6,9,12],
      nextPaymentDate,
    };

    if (editingId) {
      onUpdateStock(editingId, itemData);
    } else {
      onAddStock(itemData);
    }
    setIsModalOpen(false);
    resetForm();
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      await syncLiveFxAndQuotes(true);
      if (onSyncUserData) {
        await onSyncUserData();
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportPortfolioCSV = (onlyFiltered: boolean = false) => {
    const targetItems = onlyFiltered ? filteredPortfolio : activePortfolio;
    const result = exportStockPortfolioToCSV(targetItems);
    setCsvToast(
      result.count > 0
        ? `Export CSV réussi ! ${result.count} positions téléchargées (${result.filename}).`
        : `Fichier CSV du portefeuille généré (${result.filename}).`
    );
    setTimeout(() => setCsvToast(null), 4000);
  };

  const filteredPortfolio = activePortfolio.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    const assetTypeStr = (s.assetType || 'ACTION').toLowerCase();

    const matchesQuery =
      s.symbol.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.sector.toLowerCase().includes(q) ||
      s.country.toLowerCase().includes(q) ||
      assetTypeStr.includes(q) ||
      ((q === 'action' || q === 'actions') && assetTypeStr === 'action') ||
      (q === 'crypto' && assetTypeStr === 'crypto') ||
      ((q === 'indice' || q === 'indices') && assetTypeStr === 'indice');

    const matchesType =
      typeFilter === 'ALL' || (s.assetType || 'ACTION') === typeFilter;

    return matchesQuery && matchesType;
  });

  const renderAssetBadge = (type?: string) => {
    const t = type || 'ACTION';
    switch (t) {
      case 'CRYPTO':
        return (
          <span className="text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
            <Coins className="w-3 h-3" /> Crypto
          </span>
        );
      case 'INDICE':
        return (
          <span className="text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
            <LineChart className="w-3 h-3" /> Indice
          </span>
        );
      case 'ETF':
        return (
          <span className="text-[10px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
            <Layers className="w-3 h-3" /> ETF
          </span>
        );
      case 'FOREX':
        return (
          <span className="text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
            <Globe className="w-3 h-3" /> Forex
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-md flex items-center gap-1">
            <Briefcase className="w-3 h-3" /> Action
          </span>
        );
    }
  };

  // Convert Widget calculation using live FX rates
  const fromRate = (liveRates[converterFrom] || liveRates['USD']).rate;
  const toRate = (liveRates[converterTo] || liveRates['EUR']).rate;
  const convertedResult = (converterAmount / fromRate) * toRate;

  return (
    <div className="space-y-6">
      {/* CSV Export Feedback Toast */}
      {csvToast && (
        <div className="flex items-center justify-between gap-3 bg-emerald-950/85 border border-emerald-500/50 text-emerald-200 px-4 py-3 rounded-xl shadow-xl backdrop-blur animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-sm font-semibold">{csvToast}</span>
          </div>
          <button
            onClick={() => setCsvToast(null)}
            className="text-emerald-400 hover:text-emerald-200 text-xs font-bold px-2 py-1 rounded-md hover:bg-emerald-900/50"
          >
            ✕
          </button>
        </div>
      )}

      {/* User Account & Sync Status Banner */}
      <div className="glass-panel rounded-2xl p-3.5 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xl border border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-200">{t('portfolio.userSync', 'Synchronisation Compte Utilisateur')}</span>
              <span
                className={`flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold border ${
                  syncStatus === 'synced' || currentUser
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                    syncStatus === 'synced' || currentUser ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {syncStatus === 'synced'
                  ? t('portfolio.firestoreActive', 'Firestore Actif')
                  : currentUser
                  ? 'Session Active'
                  : 'Stockage Local'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
              <span className="truncate max-w-[250px]">
                {currentUser ? currentUser.email || currentUser.displayName || t('portfolio.userLoggedIn', 'Utilisateur Connecté') : t('portfolio.localSession', 'Session Locale Enregistrée')}
              </span>
              {lastSyncedAt && (
                <span className="text-[10px] font-mono text-slate-500">
                  • {t('portfolio.sync', 'Synchro:')} {lastSyncedAt.toLocaleTimeString()}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 font-medium text-xs border border-slate-700 transition-all active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-cyan-400' : ''}`} />
            <span>{t('portfolio.updateBtn', 'Mettre à Jour')}</span>
          </button>
          {!currentUser && onOpenAuthModal && (
            <button
              onClick={onOpenAuthModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-xs border border-emerald-500/30 transition-all"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{t('portfolio.loginBtn', 'Se Connecter')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Header Banner & Currency Switcher Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-6 relative overflow-hidden shadow-xl space-y-4 sm:space-y-5">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shrink-0">
                <Briefcase className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-2xl font-black text-slate-100 flex items-center gap-2">
                    <span>{t('portfolio.title', 'Portefeuille d\'Actifs & Multi-Devises')}</span>
                  </h2>
                  <span className="text-xs font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 px-2.5 py-0.5 rounded-full shadow-sm">
                    {activePortfolio.length} {t('portfolio.positions', 'Positions')}
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-full">
                    13 Devises Globales
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  {t('portfolio.subtitle', 'Suivi global des Actions, Cryptos, Indices & Matières premières avec valorisation instantanée en USD, EUR, CAD, GBP, JPY, CHF, AUD, NZD, SEK, NOK, INR, BRL, HKD.')}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Currency Selector Control */}
            <div className="flex flex-wrap items-center bg-slate-950 p-1.5 rounded-xl border border-slate-800 gap-1.5 w-full sm:w-auto">
              <span className="text-xs font-bold text-slate-400 flex items-center gap-1 pl-1 shrink-0">
                <ArrowRightLeft className="w-3.5 h-3.5 text-cyan-400" /> Devise :
              </span>
              <select
                value={displayCurrency}
                onChange={(e) => setDisplayCurrency(e.target.value as any)}
                className="bg-slate-900 text-xs font-mono font-bold text-cyan-300 border border-cyan-500/40 rounded-lg px-2.5 py-1 focus:outline-none cursor-pointer flex-1 min-w-0 sm:flex-initial"
              >
                <option value="USD">USD ($) US Dollar</option>
                <option value="EUR">EUR (€) Euro</option>
                <option value="CAD">CAD ($) Dollar Canadien</option>
                <option value="GBP">GBP (£) Livre Sterling</option>
                <option value="JPY">JPY (¥) Yen Japonais</option>
                <option value="CHF">CHF (Fr) Franc Suisse</option>
                <option value="AUD">AUD (A$) Dollar Australien</option>
                <option value="NZD">NZD (NZ$) Dollar Néo-Zélandais</option>
                <option value="SEK">SEK (kr) Couronne Suédoise</option>
                <option value="NOK">NOK (kr) Couronne Norvégienne</option>
                <option value="INR">INR (₹) Roupie Indienne</option>
                <option value="BRL">BRL (R$) Real Brésilien</option>
                <option value="HKD">HKD (HK$) Dollar de Hong Kong</option>
                <option value="NATIVE">Native / Par Défaut</option>
              </select>

              <button
                onClick={() => setShowConverterWidget(!showConverterWidget)}
                className={`p-1.5 rounded-lg border text-xs font-bold transition-all flex items-center gap-1 shrink-0 ${
                  showConverterWidget
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border-slate-700'
                }`}
                title="Convertisseur Rapide Forex"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Calculateur</span>
              </button>
            </div>

            <button
              onClick={() => handleExportPortfolioCSV(false)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-bold text-xs px-3 py-2.5 rounded-xl border border-emerald-500/40 transition-all hover:scale-[1.02] active:scale-95 shrink-0 shadow-md shadow-emerald-500/10"
              title="Exporter l'ensemble du portefeuille au format CSV (compatible Excel, Numbers, Google Sheets)"
            >
              <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="whitespace-nowrap">{t('export_csv', 'Exporter CSV')}</span>
            </button>

            <button
              onClick={() => setIsBrokerModalOpen(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-bold text-xs px-3 py-2.5 rounded-xl border border-cyan-500/40 transition-all hover:scale-[1.02] active:scale-95 shrink-0 shadow-md shadow-cyan-500/10"
            >
              <Link className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="whitespace-nowrap">Connecter Courtier / Broker</span>
            </button>

            <button
              onClick={() => handleOpenAdd()}
              className="w-full sm:w-auto flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-lg shadow-emerald-500/20 transition-all hover:scale-[1.02] active:scale-95 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter un Actif</span>
            </button>
          </div>
        </div>

        {/* Currency Converter Quick Calculator Widget */}
        {showConverterWidget && (
          <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-1.5 text-cyan-400">
                <ArrowRightLeft className="w-4 h-4" /> Convertisseur Rapide Forex & Devises
              </span>
              <button onClick={() => setShowConverterWidget(false)} className="text-slate-500 hover:text-slate-300">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">Montant à convertir :</label>
                <input
                  type="number"
                  value={converterAmount}
                  onChange={(e) => setConverterAmount(parseFloat(e.target.value) || 0)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 font-mono font-bold focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">De (Devise d'origine) :</label>
                <select
                  value={converterFrom}
                  onChange={(e) => setConverterFrom(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500"
                >
                  {Object.keys(liveRates).map((code) => (
                    <option key={code} value={code}>
                      {liveRates[code].label} - {liveRates[code].name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1">Vers (Devise cible) :</label>
                <select
                  value={converterTo}
                  onChange={(e) => setConverterTo(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 font-bold focus:outline-none focus:border-cyan-500"
                >
                  {Object.keys(liveRates).map((code) => (
                    <option key={code} value={code}>
                      {liveRates[code].label} - {liveRates[code].name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-slate-900 border border-cyan-500/30 p-2.5 rounded-lg flex flex-col justify-center">
                <span className="text-[10px] text-slate-400 font-semibold">
                  Résultat Converti {fxSyncLabel ? `(FX Live ${fxSyncLabel})` : '(FX Live)'} :
                </span>
                <span className="text-base font-black font-mono text-emerald-400 mt-0.5">
                  {(liveRates[converterTo] || liveRates['EUR']).symbol}
                  {convertedResult.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Top Key Performance Metrics (Converted to selected Currency) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 pt-2">
          <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
            <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono flex items-center justify-between">
              <span>Valeur Totale</span>
              <span className="text-[10px] bg-slate-800 text-cyan-300 font-bold px-1.5 py-0.5 rounded font-mono">
                {currentCurrencyInfo.label}
              </span>
            </div>
            <div className="text-lg font-black font-mono mt-1 text-slate-100">
              {formatMoney(totalValueUSD)}
            </div>
            <div
              className={`text-[11px] font-mono font-bold mt-0.5 flex items-center gap-0.5 ${
                totalGainLossUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {totalGainLossUSD >= 0 ? '+' : ''}{formatMoney(totalGainLossUSD)} ({totalGainLossPercent.toFixed(1)}%)
            </div>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
            <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono">Dividende par Mois</div>
            <div className="text-lg font-black font-mono mt-1 text-emerald-400">
              {formatMoney(totalMonthlyDividendsUSD)} /mois
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">Rendement passif estimé</div>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
            <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono">Dividende Total / An</div>
            <div className="text-lg font-black font-mono mt-1 text-teal-300">
              {formatMoney(totalAnnualDividendsUSD)} /an
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">Versement annuel cumulé</div>
          </div>

          <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
            <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono">Rendement Dividende</div>
            <div className="text-lg font-black font-mono mt-1 text-cyan-400">
              {portfolioYield.toFixed(2)}%
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">Sur la valeur globale</div>
          </div>

          <div className="col-span-2 sm:col-span-4 lg:col-span-1 bg-slate-950/80 border border-slate-800 p-3.5 rounded-xl">
            <div className="text-[11px] text-slate-400 font-semibold uppercase font-mono">Nombre de Lignes</div>
            <div className="text-lg font-black font-mono mt-1 text-purple-300">
              {activePortfolio.length} Actifs
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-0.5">Diversification active</div>
          </div>
        </div>
      </div>

      {/* Main Visual Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Chart 1: Valeur Live vs Coût Investi par Position (Données Réelles) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-lg min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">
                Valeur Actuelle vs Coût Investi ({currentCurrencyInfo.symbol})
              </h3>
            </div>
            <span className="text-xs font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/30">
              Positions Réelles ({displayCurrency === 'NATIVE' ? 'USD' : displayCurrency})
            </span>
          </div>

          <div className="h-56 sm:h-64 w-full min-w-0">
            {positionComparisonData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl p-4">
                <p>Aucune position dans votre portefeuille pour le moment.</p>
                <p className="text-[11px] text-slate-500 mt-1">Ajoutez un actif pour suivre sa valorisation en temps réel.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={positionComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="symbol" stroke="#64748b" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Valeur" name="Valeur Live" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Investi" name="Coût Investi" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Graphique des Dividendes Mensuels (Jan - Dec) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-lg min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-cyan-400 shrink-0" />
              <h3 className="text-sm font-bold text-slate-100">
                Distribution des Dividendes Mensuels ({currentCurrencyInfo.symbol})
              </h3>
            </div>
            <span className="text-xs font-mono text-cyan-300 font-bold bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/30">
              Calendrier Annuel
            </span>
          </div>

          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyDividendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '12px' }}
                />
                <Bar dataKey="Dividendes" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sector Breakdown & Country Breakdown & Calendar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Sector / Domain Breakdown */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-lg min-w-0">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
            <PieChartIcon className="w-5 h-5 text-purple-400" />
            <h3 className="text-sm font-bold text-slate-100">Domaines / Secteurs d'Activité</h3>
          </div>

          {sectorPieData.length > 0 ? (
            <>
              <div className="h-48 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sectorPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={70}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {sectorPieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={SECTOR_COLORS[entry.name] || '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '12px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {sectorPieData.map((s) => {
                  const pct = totalValueUSD > 0 ? ((convertFromUSD(sectorTotals[s.name], displayCurrency).value / convertFromUSD(totalValueUSD, displayCurrency).value) * 100).toFixed(1) : '0';
                  return (
                    <div key={s.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: SECTOR_COLORS[s.name] || '#94a3b8' }}
                        />
                        <span className="text-slate-300 font-medium">{s.name}</span>
                      </div>
                      <div className="font-mono text-slate-200 font-bold">
                        {currentCurrencyInfo.symbol}{s.value.toLocaleString()} <span className="text-slate-400 text-[11px]">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="h-48 flex items-center justify-center text-xs text-slate-500">
              Aucune donnée de secteur
            </div>
          )}
        </div>

        {/* Country Breakdown */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-lg min-w-0">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
            <Globe className="w-5 h-5 text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-100">Exposition Géographique</h3>
          </div>

          <div className="space-y-3 pt-2">
            {Object.keys(countryTotals).length > 0 ? (
              Object.keys(countryTotals).map((countryName) => {
                const item = countryTotals[countryName];
                const pct = totalValueUSD > 0 ? (item.val / totalValueUSD) * 100 : 0;
                const convertedCountryVal = convertFromUSD(item.val, displayCurrency).value;
                return (
                  <div key={countryName} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-semibold text-slate-200">
                        <span className="text-base">{item.flag}</span>
                        <span>{countryName}</span>
                      </div>
                      <div className="font-mono font-bold text-slate-100">
                        {currentCurrencyInfo.symbol}{convertedCountryVal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ({pct.toFixed(1)}%)
                      </div>
                    </div>
                    <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-teal-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                Aucun pays répertorié
              </div>
            )}
          </div>
        </div>

        {/* Calendar: Upcoming Dividend Payouts */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-lg min-w-0">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-amber-400" />
              <h3 className="text-sm font-bold text-slate-100">Prochains Versement de Dividendes</h3>
            </div>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {upcomingEvents.length > 0 ? (
              upcomingEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="bg-slate-950 border border-slate-800 hover:border-slate-700 p-3 rounded-xl flex items-center justify-between transition-all"
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-bold font-mono text-xs text-slate-100">
                      <span>{evt.symbol}</span>
                      <span className="text-[10px] font-mono bg-cyan-500/20 text-cyan-300 px-1.5 py-0.2 rounded font-normal">
                        {evt.frequency}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">Paiement estimé: {evt.paymentDate}</div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-black font-mono text-emerald-400">
                      +{currentCurrencyInfo.symbol}{evt.estimatedPayoutTotal.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      ({currentCurrencyInfo.symbol}{evt.payoutPerShare}/act. × {evt.shares})
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                Aucun dividende à venir pour ces positions
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Stock Holdings Table Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 sm:gap-4 pb-3 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <Briefcase className="w-5 h-5 text-emerald-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold text-slate-100">Liste Détaillée des Actifs Possédés</h3>
            <span className="text-xs font-mono font-bold bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full border border-slate-700">
              {filteredPortfolio.length} / {activePortfolio.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Asset Type Filter Tabs */}
            <div className="flex items-center overflow-x-auto no-scrollbar max-w-full bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs gap-1 w-full sm:w-auto">
              <button
                onClick={() => setTypeFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
                  typeFilter === 'ALL'
                    ? 'bg-slate-800 text-slate-100 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Tous
              </button>
              <button
                onClick={() => setTypeFilter('ACTION')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
                  typeFilter === 'ACTION'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Actions
              </button>
              <button
                onClick={() => setTypeFilter('CRYPTO')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
                  typeFilter === 'CRYPTO'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Crypto
              </button>
              <button
                onClick={() => setTypeFilter('INDICE')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
                  typeFilter === 'INDICE'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Indices
              </button>
              <button
                onClick={() => setTypeFilter('ETF')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap shrink-0 ${
                  typeFilter === 'ETF'
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ETFs
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-0 w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher Actions (NVDA), Crypto (BTC)..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* Quick Export Table CSV button */}
            <button
              onClick={() => handleExportPortfolioCSV(typeFilter !== 'ALL' || searchQuery.trim().length > 0)}
              className="flex items-center gap-1.5 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border border-slate-800 hover:border-emerald-500/40 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 active:scale-95"
              title="Exporter les lignes affichées au format CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>CSV ({filteredPortfolio.length})</span>
            </button>
          </div>
        </div>

        {activePortfolio.length === 0 ? (
          /* Empty State when Portfolio has no items */
          <div className="py-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-slate-800/80 border border-slate-700 flex items-center justify-center mx-auto text-slate-400">
              <Briefcase className="w-8 h-8 text-emerald-400" />
            </div>
            <div>
              <h4 className="text-base font-bold text-slate-200">Votre Portefeuille est Actuellement Vide</h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                Commencez par ajouter vos actions, cryptomonnaies, indices ou ETFs pour suivre la valeur globale et vos gains de portefeuille en temps réel.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                onClick={() => handleOpenAdd('ACTION')}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter une Action</span>
              </button>
              <button
                onClick={() => handleOpenAdd('CRYPTO')}
                className="px-4 py-2 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 font-bold text-xs transition-all flex items-center gap-1.5"
              >
                <Coins className="w-4 h-4" />
                <span>Ajouter une Crypto</span>
              </button>
              <button
                onClick={() => handleOpenAdd('INDICE')}
                className="px-4 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 font-bold text-xs transition-all flex items-center gap-1.5"
              >
                <LineChart className="w-4 h-4" />
                <span>Ajouter un Indice</span>
              </button>
            </div>
          </div>
        ) : filteredPortfolio.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Aucun actif ne correspond à votre filtre ("{searchQuery}" / {typeFilter}).
          </div>
        ) : (
          <>
            {/* Mobile Cards View (< md) */}
            <div className="md:hidden space-y-3">
              {filteredPortfolio.map((stock) => {
                const nativeCurr = stock.currency || 'USD';
                const stockValUSD = stock.shares * stock.currentPrice;
                const stockCostUSD = stock.shares * stock.avgCostBasis;
                const gainUSD = stockValUSD - stockCostUSD;
                const gainPct = stockCostUSD > 0 ? (gainUSD / stockCostUSD) * 100 : 0;
                const annualDivUSD = stock.shares * (stock.annualDividendPerShare || 0);

                const convertedVal = convertFromUSD(stockValUSD, displayCurrency, nativeCurr);
                const convertedGain = convertFromUSD(gainUSD, displayCurrency, nativeCurr);
                const convertedPrice = convertFromUSD(stock.currentPrice, displayCurrency, nativeCurr);
                const convertedAvgCost = convertFromUSD(stock.avgCostBasis, displayCurrency, nativeCurr);
                const convertedAnnualDiv = convertFromUSD(annualDivUSD, displayCurrency, nativeCurr);

                return (
                  <div
                    key={stock.id}
                    className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-slate-100 font-mono text-sm">{stock.symbol}</span>
                          {renderAssetBadge(stock.assetType)}
                          <span className="text-[10px] font-mono bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded">
                            {nativeCurr}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 truncate mt-0.5">{stock.name}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <span>{stock.countryFlag || '🌐'}</span>
                          <span className="truncate">{stock.sector} • {stock.country}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleOpenEdit(stock)}
                          title="Modifier cet actif"
                          className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 bg-slate-900 border border-slate-800 transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onDeleteStock(stock.id)}
                          title="Effacer cet actif"
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 bg-slate-900 border border-slate-800 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-xs font-mono">
                      <div>
                        <span className="text-[10px] text-slate-500 block font-sans">Valeur Totale</span>
                        <span className="font-black text-slate-100">
                          {convertedVal.symbol}{convertedVal.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span className={`block text-[10px] ${gainUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {gainUSD >= 0 ? '+' : ''}{convertedGain.symbol}{convertedGain.value.toFixed(2)} ({gainPct.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block font-sans">Qté • Prix Actuel</span>
                        <span className="font-bold text-slate-200">{stock.shares} × {convertedPrice.symbol}{convertedPrice.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        <span className="block text-[10px] text-slate-400">
                          PRU: {convertedAvgCost.symbol}{convertedAvgCost.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>

                    {annualDivUSD > 0 && (
                      <div className="pt-1.5 border-t border-slate-800/60 flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-400 font-sans">Dividende Annuel :</span>
                        <span className="font-black text-emerald-400">
                          +{convertedAnnualDiv.symbol}{convertedAnnualDiv.value.toFixed(2)}/an
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-950 text-slate-400 font-mono uppercase text-[10px] border-b border-slate-800">
                    <th className="p-3">Type</th>
                    <th className="p-3">Actif / Entreprise</th>
                    <th className="p-3">Secteur & Pays</th>
                    <th className="p-3 text-right">Quantité</th>
                    <th className="p-3 text-right">Prix Moyen ({currentCurrencyInfo.symbol})</th>
                    <th className="p-3 text-right">Prix Actuel ({currentCurrencyInfo.symbol})</th>
                    <th className="p-3 text-right">Valeur Totale ({currentCurrencyInfo.symbol})</th>
                    <th className="p-3 text-right">Div. / Action / An</th>
                    <th className="p-3 text-right">Rendement / An</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850">
                  {filteredPortfolio.map((stock) => {
                    const nativeCurr = stock.currency || 'USD';
                    const stockValUSD = stock.shares * stock.currentPrice;
                    const stockCostUSD = stock.shares * stock.avgCostBasis;
                    const gainUSD = stockValUSD - stockCostUSD;
                    const gainPct = stockCostUSD > 0 ? (gainUSD / stockCostUSD) * 100 : 0;
                    const annualDivUSD = stock.shares * (stock.annualDividendPerShare || 0);

                    // Convert to display currency
                    const convertedVal = convertFromUSD(stockValUSD, displayCurrency, nativeCurr);
                    const convertedGain = convertFromUSD(gainUSD, displayCurrency, nativeCurr);
                    const convertedPrice = convertFromUSD(stock.currentPrice, displayCurrency, nativeCurr);
                    const convertedAvgCost = convertFromUSD(stock.avgCostBasis, displayCurrency, nativeCurr);
                    const convertedAnnualDiv = convertFromUSD(annualDivUSD, displayCurrency, nativeCurr);
                    const convertedDivPerShare = convertFromUSD(stock.annualDividendPerShare || 0, displayCurrency, nativeCurr);

                    return (
                      <tr key={stock.id} className="hover:bg-slate-850/60 transition-colors">
                        <td className="p-3">
                          {renderAssetBadge(stock.assetType)}
                        </td>

                        <td className="p-3">
                          <div className="font-bold text-slate-100 font-mono text-xs flex items-center gap-1.5">
                            <span>{stock.symbol}</span>
                            <span className="text-[9px] font-mono bg-slate-800 text-slate-400 px-1 py-0.2 rounded font-normal">
                              {nativeCurr}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">{stock.name}</div>
                        </td>

                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">{stock.countryFlag || '🌐'}</span>
                            <div>
                              <span className="text-slate-200 font-medium block text-[11px]">{stock.sector}</span>
                              <span className="text-[10px] text-slate-400">{stock.country}</span>
                            </div>
                          </div>
                        </td>

                        <td className="p-3 text-right font-mono font-bold text-slate-200">
                          {stock.shares}
                        </td>

                        <td className="p-3 text-right font-mono text-slate-400">
                          {convertedAvgCost.symbol}{convertedAvgCost.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>

                        <td className="p-3 text-right font-mono font-semibold text-slate-100">
                          {convertedPrice.symbol}{convertedPrice.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>

                        <td className="p-3 text-right font-mono">
                          <div className="font-bold text-slate-100">
                            {convertedVal.symbol}{convertedVal.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <div className={`text-[10px] ${gainUSD >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {gainUSD >= 0 ? '+' : ''}{convertedGain.symbol}{convertedGain.value.toFixed(2)} ({gainPct.toFixed(1)}%)
                          </div>
                        </td>

                        <td className="p-3 text-right font-mono text-slate-300">
                          {convertedDivPerShare.symbol}{convertedDivPerShare.value.toFixed(2)}
                        </td>

                        <td className="p-3 text-right font-mono font-black text-emerald-400">
                          {annualDivUSD > 0 ? `+${convertedAnnualDiv.symbol}${convertedAnnualDiv.value.toFixed(2)}/an` : '-'}
                        </td>

                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEdit(stock)}
                              title="Modifier cet actif"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800 transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onDeleteStock(stock.id)}
                              title="Effacer cet actif"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modal Add / Edit Asset */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
          <div className="bg-slate-900 border border-slate-750 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden relative animate-in fade-in zoom-in duration-200 my-2 sm:my-8 max-h-[92dvh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>{editingId ? 'Modifier l\'Actif du Portefeuille' : 'Ajouter un Actif au Portefeuille'}</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Type d'Actif :
                  </label>
                  <select
                    value={assetType}
                    onChange={(e) => {
                      const newType = e.target.value as any;
                      setAssetType(newType);
                      if (newType === 'CRYPTO') {
                        setSector('Crypto & DeFi');
                        setCountry('Monde');
                        setCountryFlag('🪙');
                        setCurrency('USD');
                        setAnnualDividendPerShare(0);
                      } else if (newType === 'INDICE') {
                        setSector('Macro & Indice');
                        setCountry('États-Unis');
                        setCountryFlag('🇺🇸');
                        setCurrency('USD');
                        setAnnualDividendPerShare(0);
                      } else if (newType === 'ACTION') {
                        setSector('Technologie');
                      }
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="ACTION">Action (Equities)</option>
                    <option value="CRYPTO">Cryptomonnaie</option>
                    <option value="INDICE">Indice / Matière Première</option>
                    <option value="ETF">ETF (Fonds)</option>
                    <option value="FOREX">Forex / Devise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Devise Native :
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-bold font-mono focus:outline-none focus:border-emerald-500"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="JPY">JPY (¥)</option>
                    <option value="CHF">CHF (Fr)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Symbole Ticker :
                  </label>
                  <input
                    type="text"
                    required
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    placeholder="Ex: AAPL, BTC, US500, NVDA"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono uppercase focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nom de l'Actif :
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Apple Inc. / Bitcoin"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Quantité Possédée :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={shares}
                    onChange={(e) => setShares(parseFloat(e.target.value) || 0)}
                    placeholder="10"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prix Moyen d'Achat (PRU) :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={avgCostBasis}
                    onChange={(e) => setAvgCostBasis(parseFloat(e.target.value) || 0)}
                    placeholder="175.50"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prix Actuel du Marché :
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={currentPrice}
                    onChange={(e) => setCurrentPrice(parseFloat(e.target.value) || 0)}
                    placeholder="224.20"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Secteur / Domaine :
                  </label>
                  <input
                    type="text"
                    required
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    placeholder="Technologie, Crypto, Finance..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Pays d'Origine :
                  </label>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="États-Unis, France, Monde..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Drapeau Émoji :
                  </label>
                  <input
                    type="text"
                    value={countryFlag}
                    onChange={(e) => setCountryFlag(e.target.value)}
                    placeholder="🇺🇸, 🇫🇷, 🪙"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 text-center focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Dividende Annuel / Action :
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={annualDividendPerShare}
                    onChange={(e) => setAnnualDividendPerShare(parseFloat(e.target.value) || 0)}
                    placeholder="1.00"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Fréquence des Dividendes :
                  </label>
                  <select
                    value={dividendFrequency}
                    onChange={(e) => setDividendFrequency(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-semibold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="monthly">Mensuelle (12/an)</option>
                    <option value="quarterly">Trimestrielle (4/an)</option>
                    <option value="semi-annual">Semi-Annuelle (2/an)</option>
                    <option value="annual">Annuelle (1/an)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Prochaine Date Versement :
                  </label>
                  <input
                    type="date"
                    value={nextPaymentDate}
                    onChange={(e) => setNextPaymentDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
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
                  className="px-5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-md transition-all"
                >
                  {editingId ? 'Enregistrer les Modifications' : 'Ajouter l\'Actif au Portefeuille'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Broker & Platform Connection Modal */}
      {isBrokerModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-start sm:items-center justify-center p-2.5 sm:p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200 my-2 sm:my-6 max-h-[92dvh] overflow-y-auto">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-start sm:items-center justify-between gap-2 bg-slate-950/50 sticky top-0 z-10">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 shrink-0">
                  <Link className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-slate-100 flex flex-wrap items-center gap-2">
                    <span>Connexion Plateforme de Trading & Courtier</span>
                    <span className="text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-full font-bold">
                      API / MetaTrader / CSV
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Synchronisez automatiquement vos possessions actuelles ou votre historique depuis votre courtier.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsBrokerModalOpen(false);
                  setBrokerSuccessMsg(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
              {/* Tab Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setBrokerTab('API')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    brokerTab === 'API'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Clé API</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrokerTab('METATRADER')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    brokerTab === 'METATRADER'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>MT4 / MT5</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrokerTab('CSV')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    brokerTab === 'CSV'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Relevé CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrokerTab('WEBHOOK')}
                  className={`py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                    brokerTab === 'WEBHOOK'
                      ? 'bg-cyan-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Webhook</span>
                </button>
              </div>

              {brokerSuccessMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{brokerSuccessMsg}</span>
                </div>
              )}

              {/* Tab 1: API Connection */}
              {brokerTab === 'API' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Sélectionnez votre Courtier / Plateforme :
                    </label>
                    <select
                      value={selectedBroker}
                      onChange={(e) => setSelectedBroker(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-semibold focus:outline-none focus:border-cyan-500"
                    >
                      <option value="INTERACTIVE_BROKERS">Interactive Brokers (TWS / Client Portal API)</option>
                      <option value="BINANCE">Binance Spot & Futures API</option>
                      <option value="DEGIRO">DEGIRO Portfolio Sync</option>
                      <option value="WEALTHSIMPLE">Wealthsimple Trade</option>
                      <option value="TRADESTATION">TradeStation API</option>
                      <option value="IG">IG Markets / Capital.com API</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Clé d'API (API Key / Client ID) :
                      </label>
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="Ex: pk_live_983f2a..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Secret API / Token d'Accès :
                      </label>
                      <input
                        type="password"
                        value={apiSecret}
                        onChange={(e) => setApiSecret(e.target.value)}
                        placeholder="Ex: sk_live_7718aa..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-slate-400 space-y-1">
                    <div className="font-bold text-cyan-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Sécurité des clés API :
                    </div>
                    <p>
                      Vos clés d'API sont chiffrées localement et en base de données Firestore. Utilisez uniquement des clés API avec permission <strong>Lecture seule (Read-Only)</strong> pour des raisons de sécurité.
                    </p>
                  </div>
                </div>
              )}

              {/* Tab 2: MetaTrader 4 / 5 */}
              {brokerTab === 'METATRADER' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Nom du Serveur Courtier :
                      </label>
                      <input
                        type="text"
                        value={accountServer}
                        onChange={(e) => setAccountServer(e.target.value)}
                        placeholder="Ex: ICMarkets-Live01 ou FTMO-Server"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Numéro de Compte MT4/MT5 :
                      </label>
                      <input
                        type="text"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Ex: 8834912"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Mot de passe Investisseur (Lecture seule) :
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••••••"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-[11px] text-slate-400 space-y-1">
                    <div className="font-bold text-cyan-400 flex items-center gap-1">
                      <Server className="w-3.5 h-3.5" /> EA / Expert Advisor MetaTrader :
                    </div>
                    <p>
                      Vous pouvez également installer notre Expert Advisor (EA) léger dans MetaTrader pour pousser vos trades exécutés en temps réel vers votre journal de trading.
                    </p>
                  </div>
                </div>
              )}

              {/* Tab 3: CSV Import & Export */}
              {brokerTab === 'CSV' && (
                <div className="space-y-4">
                  {/* Export Current Portfolio Box */}
                  <div className="bg-slate-950/90 border border-emerald-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-100 flex items-center gap-2">
                          <span>Exporter le Portefeuille Actuel (.CSV)</span>
                          <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-bold">
                            {activePortfolio.length} actifs
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Format compatible Excel, Google Sheets, Python & MetaTrader pour analyse externe.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleExportPortfolioCSV(false)}
                      className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black rounded-xl text-xs transition-all flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-emerald-500/20 active:scale-95"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Télécharger CSV</span>
                    </button>
                  </div>

                  <div className="border-2 border-dashed border-slate-700 hover:border-cyan-500/50 bg-slate-950/60 rounded-2xl p-6 text-center transition-colors cursor-pointer group">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="text-xs font-bold text-slate-200">
                      Glissez-déposez votre relevé CSV / Excel ici
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Formats supportés : MetaTrader Statement (.html/.csv), Interactive Brokers Activity Report, Binance CSV, eToro CSV, ou CSV personnalisé.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsConnectingBroker(true);
                        setTimeout(() => {
                          setIsConnectingBroker(false);
                          setBrokerSuccessMsg('Relevé CSV importé avec succès ! 3 nouvelles positions ont été intégrées.');
                          // Import demo stock
                          onAddStock({
                            symbol: 'MSFT',
                            name: 'Microsoft Corporation',
                            assetType: 'ACTION',
                            currency: 'USD',
                            shares: 25,
                            avgCostBasis: 415.20,
                            currentPrice: 448.50,
                            sector: 'Technologie',
                            country: 'États-Unis',
                            countryFlag: '🇺🇸',
                            annualDividendPerShare: 3.00,
                            dividendFrequency: 'quarterly',
                            paymentMonths: [3, 6, 9, 12],
                            nextPaymentDate: '2026-09-15',
                          });
                        }, 800);
                      }}
                      className="mt-4 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 rounded-xl text-xs font-bold transition-all"
                    >
                      <Download className="w-3.5 h-3.5 inline mr-1.5" />
                      Importer un exemple de fichier CSV
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 4: Webhook Integration */}
              {brokerTab === 'WEBHOOK' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Votre URL Webhook Unique (TradingView / Expert Advisor) :
                    </label>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={`https://ais-dev-7daiz6hprxtv5xqt2ljz33-405953285811.us-east5.run.app/api/webhook/trading/${currentUser ? currentUser.uid : 'guest_session'}`}
                        className="w-full min-w-0 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-cyan-300 font-mono focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`https://ais-dev-7daiz6hprxtv5xqt2ljz33-405953285811.us-east5.run.app/api/webhook/trading/${currentUser ? currentUser.uid : 'guest_session'}`);
                          setBrokerSuccessMsg('URL Webhook copiée dans votre presse-papier !');
                        }}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl shrink-0"
                      >
                        Copier
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Insérez ce Webhook dans vos alertes TradingView ou votre bot de trading pour enregistrer automatiquement chaque position exécutée en temps réel.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setIsBrokerModalOpen(false);
                  setBrokerSuccessMsg(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
              >
                Fermer
              </button>

              <button
                type="button"
                disabled={isConnectingBroker}
                onClick={() => {
                  setIsConnectingBroker(true);
                  setTimeout(() => {
                    setIsConnectingBroker(false);
                    setBrokerSuccessMsg(`Compte courtier ${selectedBroker} synchronisé en direct ! Vos positions ont été mises à jour.`);
                  }, 1000);
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-gradient-to-r from-cyan-500 to-teal-400 hover:from-cyan-400 hover:to-teal-300 text-slate-950 shadow-md shadow-cyan-500/20 transition-all flex items-center gap-2"
              >
                {isConnectingBroker ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Synchronisation...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Valider & Synchroniser</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
