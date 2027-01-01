import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, X, Search, ArrowUpRight, ArrowDownRight, Check, Plus, Copy, ShieldAlert, Sparkles, Layers, DollarSign } from 'lucide-react';
import { Asset, TradeScenario, Timeframe } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface LotSizeCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets?: Asset[];
  initialAsset?: Asset;
  initialSymbol?: string;
  initialPrice?: number;
  timeframe?: Timeframe;
  initialEntry?: number;
  initialSl?: number;
  initialTp?: number;
  initialDirection?: 'BUY' | 'SELL';
  onSaveScenario?: (scenario: TradeScenario) => void;
}

// Complete list of pre-defined standard market symbols with pip values and contract sizes
const ALL_MARKET_SYMBOLS: Asset[] = [
  // Forex Majors & Minors
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', category: 'forex', price: 1.0850, change24h: 0.12, change24hAmount: 0.0013, high24h: 1.0880, low24h: 1.0820, volume24h: '$450B', decimals: 5 },
  { symbol: 'GBP/USD', name: 'British Pound / US Dollar', category: 'forex', price: 1.2820, change24h: -0.05, change24hAmount: -0.0006, high24h: 1.2860, low24h: 1.2790, volume24h: '$320B', decimals: 5 },
  { symbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'forex', price: 154.50, change24h: 0.35, change24hAmount: 0.54, high24h: 155.10, low24h: 153.90, volume24h: '$380B', decimals: 3 },
  { symbol: 'AUD/USD', name: 'Australian Dollar / US Dollar', category: 'forex', price: 0.6540, change24h: 0.22, change24hAmount: 0.0014, high24h: 0.6580, low24h: 0.6510, volume24h: '$120B', decimals: 5 },
  { symbol: 'USD/CAD', name: 'US Dollar / Canadian Dollar', category: 'forex', price: 1.3680, change24h: -0.15, change24hAmount: -0.0020, high24h: 1.3720, low24h: 1.3650, volume24h: '$110B', decimals: 5 },
  { symbol: 'USD/CHF', name: 'US Dollar / Swiss Franc', category: 'forex', price: 0.8820, change24h: 0.08, change24hAmount: 0.0007, high24h: 0.8850, low24h: 0.8790, volume24h: '$95B', decimals: 5 },
  { symbol: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', category: 'forex', price: 0.5980, change24h: 0.18, change24hAmount: 0.0011, high24h: 0.6010, low24h: 0.5950, volume24h: '$65B', decimals: 5 },
  { symbol: 'EUR/GBP', name: 'Euro / British Pound', category: 'forex', price: 0.8460, change24h: 0.10, change24hAmount: 0.0008, high24h: 0.8490, low24h: 0.8430, volume24h: '$80B', decimals: 5 },
  { symbol: 'EUR/JPY', name: 'Euro / Japanese Yen', category: 'forex', price: 167.60, change24h: 0.45, change24hAmount: 0.75, high24h: 168.20, low24h: 166.80, volume24h: '$140B', decimals: 3 },
  { symbol: 'GBP/JPY', name: 'British Pound / Japanese Yen', category: 'forex', price: 198.10, change24h: 0.30, change24hAmount: 0.60, high24h: 198.90, low24h: 197.30, volume24h: '$160B', decimals: 3 },

  // Indices
  { symbol: 'NAS100', name: 'Nasdaq 100 Index', category: 'indices', price: 19850.0, change24h: 0.85, change24hAmount: 167.0, high24h: 19920.0, low24h: 19680.0, volume24h: '$85B', decimals: 2 },
  { symbol: 'US30', name: 'Dow Jones Industrial Average', category: 'indices', price: 40850.0, change24h: 0.42, change24hAmount: 171.0, high24h: 40980.0, low24h: 40650.0, volume24h: '$62B', decimals: 2 },
  { symbol: 'US500', name: 'S&P 500 Index', category: 'indices', price: 5540.0, change24h: 0.65, change24hAmount: 35.8, high24h: 5565.0, low24h: 5500.0, volume24h: '$95B', decimals: 2 },
  { symbol: 'GER40', name: 'DAX 40 Germany', category: 'indices', price: 18420.0, change24h: 0.38, change24hAmount: 70.0, high24h: 18510.0, low24h: 18320.0, volume24h: '$35B', decimals: 2 },
  { symbol: 'UK100', name: 'FTSE 100 UK', category: 'indices', price: 8220.0, change24h: 0.15, change24hAmount: 12.3, high24h: 8260.0, low24h: 8180.0, volume24h: '$22B', decimals: 2 },
  { symbol: 'USDX', name: 'US Dollar Index (DXY)', category: 'indices', price: 104.20, change24h: -0.12, change24hAmount: -0.12, high24h: 104.60, low24h: 103.90, volume24h: '$40B', decimals: 2 },

  // Commodities & Metals
  { symbol: 'XAU/USD', name: 'Gold Spot / US Dollar', category: 'commodities', price: 2425.5, change24h: 0.95, change24hAmount: 22.8, high24h: 2438.0, low24h: 2398.0, volume24h: '$120B', decimals: 2 },
  { symbol: 'XAG/USD', name: 'Silver Spot / US Dollar', category: 'commodities', price: 28.40, change24h: 1.25, change24hAmount: 0.35, high24h: 28.80, low24h: 27.90, volume24h: '$18B', decimals: 3 },
  { symbol: 'WTI/USD', name: 'Crude Oil WTI', category: 'commodities', price: 77.80, change24h: -0.85, change24hAmount: -0.67, high24h: 78.90, low24h: 76.80, volume24h: '$45B', decimals: 2 },
  { symbol: 'BRENT/USD', name: 'Brent Crude Oil', category: 'commodities', price: 81.20, change24h: -0.72, change24hAmount: -0.59, high24h: 82.40, low24h: 80.30, volume24h: '$38B', decimals: 2 },

  // Crypto
  { symbol: 'BTC/USD', name: 'Bitcoin / US Dollar', category: 'crypto', price: 65400.0, change24h: 2.15, change24hAmount: 1378.0, high24h: 66200.0, low24h: 63800.0, volume24h: '$28B', decimals: 2 },
  { symbol: 'ETH/USD', name: 'Ethereum / US Dollar', category: 'crypto', price: 3480.0, change24h: 1.80, change24hAmount: 61.5, high24h: 3540.0, low24h: 3390.0, volume24h: '$14B', decimals: 2 },
  { symbol: 'SOL/USD', name: 'Solana / US Dollar', category: 'crypto', price: 152.40, change24h: 4.30, change24hAmount: 6.28, high24h: 156.0, low24h: 144.5, volume24h: '$5.2B', decimals: 2 },
  { symbol: 'XRP/USD', name: 'Ripple XRP / US Dollar', category: 'crypto', price: 0.585, change24h: 1.10, change24hAmount: 0.006, high24h: 0.602, low24h: 0.570, volume24h: '$2.1B', decimals: 4 },
  { symbol: 'DOGE/USD', name: 'Dogecoin / US Dollar', category: 'crypto', price: 0.124, change24h: 3.20, change24hAmount: 0.0038, high24h: 0.129, low24h: 0.118, volume24h: '$1.4B', decimals: 4 },

  // Stocks
  { symbol: 'NVDA', name: 'NVIDIA Corporation', category: 'stocks', price: 118.5, change24h: 3.45, change24hAmount: 3.95, high24h: 121.0, low24h: 114.2, volume24h: '$32B', decimals: 2 },
  { symbol: 'AAPL', name: 'Apple Inc.', category: 'stocks', price: 224.2, change24h: 0.82, change24hAmount: 1.82, high24h: 226.0, low24h: 221.8, volume24h: '$12B', decimals: 2 },
  { symbol: 'TSLA', name: 'Tesla Inc.', category: 'stocks', price: 218.0, change24h: -1.25, change24hAmount: -2.76, high24h: 224.5, low24h: 215.0, volume24h: '$18B', decimals: 2 },
  { symbol: 'MSFT', name: 'Microsoft Corp.', category: 'stocks', price: 412.0, change24h: 0.45, change24hAmount: 1.85, high24h: 415.0, low24h: 408.5, volume24h: '$9B', decimals: 2 },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', category: 'stocks', price: 182.4, change24h: 1.15, change24hAmount: 2.07, high24h: 184.8, low24h: 179.9, volume24h: '$10B', decimals: 2 },
];

export const LotSizeCalculatorModal: React.FC<LotSizeCalculatorModalProps> = ({
  isOpen,
  onClose,
  assets = [],
  initialAsset,
  initialSymbol,
  initialPrice,
  timeframe = '15m',
  initialEntry,
  initialSl,
  initialTp,
  initialDirection = 'BUY',
  onSaveScenario,
}) => {
  const { language, t } = useLanguage();
  // Combine props assets with ALL_MARKET_SYMBOLS avoiding duplicates
  const combinedAssets = useMemo(() => {
    const map = new Map<string, Asset>();
    ALL_MARKET_SYMBOLS.forEach((a) => map.set(a.symbol, a));
    assets.forEach((a) => map.set(a.symbol, a));
    return Array.from(map.values());
  }, [assets]);

  // Selected Asset state
  const [selectedAsset, setSelectedAsset] = useState<Asset>(() => {
    if (initialAsset) return initialAsset;
    if (initialSymbol) {
      const found = combinedAssets.find((a) => a.symbol === initialSymbol);
      if (found) return found;
    }
    return combinedAssets[0];
  });

  // Search & Filter state for symbol dropdown
  const [isSymbolDropdownOpen, setIsSymbolDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'forex' | 'indices' | 'commodities' | 'crypto' | 'stocks'>('all');

  // Account & Risk Parameters
  const [accountCurrency, setAccountCurrency] = useState<'USD' | 'EUR' | 'GBP' | 'CAD' | 'CHF'>('USD');
  const [accountBalance, setAccountBalance] = useState<number>(10000);
  const [riskMode, setRiskMode] = useState<'percent' | 'amount'>('percent');
  const [riskPercent, setRiskPercent] = useState<number>(1.5);
  const [riskAmount, setRiskAmount] = useState<number>(150);

  // Trade Execution Parameters
  const [direction, setDirection] = useState<'BUY' | 'SELL'>(initialDirection);
  const [inputMode, setInputMode] = useState<'prices' | 'pips'>('prices');

  const [entryPrice, setEntryPrice] = useState<number>(initialEntry || selectedAsset.price);
  const [stopLossPrice, setStopLossPrice] = useState<number>(
    initialSl || (initialDirection === 'BUY' ? selectedAsset.price * 0.99 : selectedAsset.price * 1.01)
  );
  const [takeProfitPrice, setTakeProfitPrice] = useState<number>(
    initialTp || (initialDirection === 'BUY' ? selectedAsset.price * 1.02 : selectedAsset.price * 0.98)
  );

  const [stopLossPips, setStopLossPips] = useState<number>(25);
  const [takeProfitPips, setTakeProfitPips] = useState<number>(50);

  const [copied, setCopied] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [notes, setNotes] = useState('');

  // Sync state when initial props update
  useEffect(() => {
    if (initialAsset) {
      setSelectedAsset(initialAsset);
    } else if (initialSymbol) {
      const found = combinedAssets.find((a) => a.symbol === initialSymbol);
      if (found) setSelectedAsset(found);
    }
    if (initialEntry) setEntryPrice(initialEntry);
    if (initialSl) setStopLossPrice(initialSl);
    if (initialTp) setTakeProfitPrice(initialTp);
    if (initialDirection) setDirection(initialDirection);
  }, [initialAsset, initialSymbol, initialEntry, initialSl, initialTp, initialDirection, combinedAssets]);

  // When selectedAsset changes, update prices if not set explicitly
  useEffect(() => {
    setEntryPrice(selectedAsset.price);
    if (direction === 'BUY') {
      setStopLossPrice(Number((selectedAsset.price * 0.99).toFixed(selectedAsset.decimals)));
      setTakeProfitPrice(Number((selectedAsset.price * 1.02).toFixed(selectedAsset.decimals)));
    } else {
      setStopLossPrice(Number((selectedAsset.price * 1.01).toFixed(selectedAsset.decimals)));
      setTakeProfitPrice(Number((selectedAsset.price * 0.98).toFixed(selectedAsset.decimals)));
    }
  }, [selectedAsset.symbol]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  // Filter symbols in modal search
  const filteredAssets = combinedAssets.filter((a) => {
    const matchesCat = categoryFilter === 'all' || a.category === categoryFilter;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matchesCat;

    const matchSymbol = a.symbol.toLowerCase().includes(q);
    const matchName = a.name.toLowerCase().includes(q);
    const matchCat = a.category.toLowerCase().includes(q);

    const matchFrenchMetal =
      (q === 'or' || q === 'argent' || q === 'metal' || q === 'métal' || q === 'pétrole' || q === 'petrole') &&
      a.category === 'commodities';
    const matchFrenchAction =
      (q === 'action' || q === 'actions' || q === 'stock' || q === 'stocks') && a.category === 'stocks';
    const matchFrenchIndice =
      (q === 'indice' || q === 'indices' || q === 'index' || q === 'nasdaq' || q === 'sp500' || q === 'dow') &&
      a.category === 'indices';
    const matchFrenchCrypto =
      (q === 'crypto' || q === 'cryptos' || q === 'bitcoin') && a.category === 'crypto';
    const matchFrenchForex =
      (q === 'forex' || q === 'devise' || q === 'devises') && a.category === 'forex';

    return (
      matchesCat &&
      (matchSymbol ||
        matchName ||
        matchCat ||
        matchFrenchMetal ||
        matchFrenchAction ||
        matchFrenchIndice ||
        matchFrenchCrypto ||
        matchFrenchForex)
    );
  });

  // LOT SIZE CALCULATION ENGINE
  const currencySymbol = accountCurrency === 'EUR' ? '€' : accountCurrency === 'GBP' ? '£' : accountCurrency === 'CHF' ? 'Fr.' : '$';

  // Effective monetary risk amount ($ or €)
  const effectiveRiskAmount = riskMode === 'percent' ? (accountBalance * riskPercent) / 100 : riskAmount;

  // Pip / Point Calculation
  let pipSize = 0.0001; // default Forex standard
  let contractSize = 100000; // 1 Standard Lot = 100,000 units for Forex

  const sym = selectedAsset.symbol.toUpperCase();
  if (sym.includes('JPY')) {
    pipSize = 0.01;
    contractSize = 100000;
  } else if (sym.includes('XAU') || sym.includes('GOLD')) {
    pipSize = 0.1; // $0.10 per pip
    contractSize = 100; // 1 Lot = 100 Troy oz
  } else if (sym.includes('XAG') || sym.includes('SILVER')) {
    pipSize = 0.01;
    contractSize = 5000;
  } else if (sym.includes('BTC') || sym.includes('ETH') || sym.includes('SOL') || selectedAsset.category === 'crypto') {
    pipSize = 1.0;
    contractSize = 1; // 1 Lot = 1 coin
  } else if (selectedAsset.category === 'indices') {
    pipSize = 1.0;
    contractSize = 1; // 1 contract = $1 per point
  } else if (selectedAsset.category === 'stocks') {
    pipSize = 0.01;
    contractSize = 100; // 1 Lot = 100 shares
  }

  // Calculate Stop Loss distance in Pips / Points & Currency Distance
  let slDistance = 0;
  let tpDistance = 0;

  if (inputMode === 'prices') {
    slDistance = Math.abs(entryPrice - stopLossPrice);
    tpDistance = Math.abs(takeProfitPrice - entryPrice);
  } else {
    slDistance = stopLossPips * pipSize;
    tpDistance = takeProfitPips * pipSize;
  }

  const calculatedSlPips = pipSize > 0 ? slDistance / pipSize : 0;
  const calculatedTpPips = pipSize > 0 ? tpDistance / pipSize : 0;

  // Lot Size calculation formulas
  // Risk = LotSize * ContractSize * PriceDistance
  let calculatedStandardLots = 0;
  if (slDistance > 0 && contractSize > 0) {
    if (selectedAsset.category === 'forex' && !sym.includes('USD') && sym.includes('JPY')) {
      // JPY cross pair adjustment
      const valuePerPipUnit = (pipSize * contractSize) / Math.max(entryPrice, 1);
      calculatedStandardLots = valuePerPipUnit > 0 ? effectiveRiskAmount / (calculatedSlPips * valuePerPipUnit) : 0;
    } else {
      // Standard Lot Size = EffectiveRisk / (SL_Distance_In_Price * ContractSize)
      calculatedStandardLots = effectiveRiskAmount / (slDistance * contractSize);
    }
  }

  // Ensure lot size bounds
  if (isNaN(calculatedStandardLots) || !isFinite(calculatedStandardLots) || calculatedStandardLots < 0) {
    calculatedStandardLots = 0;
  }

  const standardLots = Number(calculatedStandardLots.toFixed(2));
  const miniLots = Number((calculatedStandardLots * 10).toFixed(2));
  const microLots = Number((calculatedStandardLots * 100).toFixed(2));
  const totalUnits = Math.round(calculatedStandardLots * contractSize);

  const pipValue1Lot = pipSize * contractSize;
  const rrRatio = slDistance > 0 ? tpDistance / slDistance : 0;
  const potentialProfit = calculatedStandardLots * tpDistance * contractSize;

  const handleCopyLot = () => {
    navigator.clipboard.writeText(standardLots.toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveToJournal = () => {
    if (!onSaveScenario) return;

    const scenario: TradeScenario = {
      id: Date.now().toString(),
      title: `Plan ${direction} sur ${selectedAsset.symbol}`,
      assetSymbol: selectedAsset.symbol,
      assetName: selectedAsset.name,
      timeframe: timeframe as Timeframe,
      direction,
      entryPrice,
      stopLoss: stopLossPrice,
      takeProfit1: Number((entryPrice + (takeProfitPrice - entryPrice) * 0.5).toFixed(selectedAsset.decimals)),
      takeProfit2: takeProfitPrice,
      riskRewardRatio: Number(rrRatio.toFixed(2)),
      notes: notes || `Taille recommandee: ${standardLots} Lot(s) (${microLots} MicroLots). Risque: ${currencySymbol}${effectiveRiskAmount.toFixed(2)} (${riskPercent}%). SL: ${calculatedSlPips.toFixed(1)} pips.`,
      createdAt: new Date().toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    onSaveScenario(scenario);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overscroll-contain">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-emerald-600 via-teal-600 to-cyan-600 text-white rounded-xl shadow-md shadow-emerald-500/20">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-100 text-base flex items-center gap-2">
                <span>Calculateur de Taille de Lot</span>
                <span className="text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-2 py-0.5 rounded-full uppercase">
                  Lots Standard & Micro
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Calculez le nombre de lots exact à traiter selon le symbole, votre capital et le risque
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 overflow-y-auto overscroll-contain space-y-5 flex-1">
          {/* Symbol Search & Selection Bar */}
          <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <span>Choix du Symbole / Instrument de Trading</span>
              </label>

              <span className="text-[11px] font-mono text-cyan-400">
                1 Lot Standard = {contractSize.toLocaleString()} unités
              </span>
            </div>

            {/* Selected Symbol Display / Trigger Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSymbolDropdownOpen(!isSymbolDropdownOpen)}
                className="w-full bg-slate-900 hover:bg-slate-850 border border-slate-700 hover:border-slate-600 rounded-xl px-4 py-2.5 text-left flex items-center justify-between transition-all"
              >
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-base text-slate-100 font-mono">
                    {selectedAsset.symbol}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">({selectedAsset.name})</span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase">
                    {selectedAsset.category}
                  </span>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="text-slate-200 font-bold">
                    ${selectedAsset.price.toLocaleString('en-US', { minimumFractionDigits: selectedAsset.decimals })}
                  </span>
                  <span className="text-cyan-400 text-xs font-sans">Changer ►</span>
                </div>
              </button>

              {/* Symbol Selector Dropdown Menu with Search */}
              {isSymbolDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md"
                    onClick={() => setIsSymbolDropdownOpen(false)}
                  />
                  <div className="absolute left-0 right-0 top-full mt-2 bg-slate-900 border border-slate-700/90 rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] z-50 overflow-hidden py-3 flex flex-col max-h-80">
                    <div className="px-3 pb-2.5 border-b border-slate-800 space-y-2">
                      <div className="relative">
                        <Search className="w-4 h-4 text-cyan-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Rechercher Actions (NVDA), Indices (NAS100), Crypto (BTC), Forex (EUR/USD), Métaux (Or)..."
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

                      {/* Category Pills */}
                      <div className="flex items-center gap-1 overflow-x-auto text-[11px] no-scrollbar">
                        {[
                          { id: 'all', label: 'Tous' },
                          { id: 'forex', label: 'Forex' },
                          { id: 'indices', label: 'Indices' },
                          { id: 'commodities', label: 'Métaux / Or' },
                          { id: 'crypto', label: 'Crypto' },
                          { id: 'stocks', label: 'Actions' },
                        ].map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setCategoryFilter(cat.id as any)}
                            className={`px-2 py-0.5 rounded font-medium whitespace-nowrap transition-colors ${
                              categoryFilter === cat.id
                                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold'
                                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-y-auto divide-y divide-slate-800/80 max-h-56">
                      {filteredAssets.length > 0 ? (
                        filteredAssets.map((asset) => (
                          <button
                            key={asset.symbol}
                            type="button"
                            onClick={() => {
                              setSelectedAsset(asset);
                              setIsSymbolDropdownOpen(false);
                            }}
                            className={`w-full px-3 py-2 flex items-center justify-between hover:bg-slate-800 text-left transition-colors ${
                              selectedAsset.symbol === asset.symbol ? 'bg-slate-800/90 border-l-2 border-cyan-400' : ''
                            }`}
                          >
                            <div>
                              <div className="font-bold text-slate-200 text-xs flex items-center gap-2">
                                <span>{asset.symbol}</span>
                                <span className="text-[9px] font-mono px-1 rounded bg-slate-950 text-slate-400 uppercase border border-slate-800">
                                  {asset.category}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">{asset.name}</div>
                            </div>

                            <div className="text-right font-mono text-xs">
                              <div className="text-slate-200 font-bold">
                                ${asset.price.toLocaleString('en-US', { minimumFractionDigits: asset.decimals })}
                              </div>
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Aucun symbole trouvé pour "{searchQuery}"
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Account & Risk Settings Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Currency & Balance */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <label>Devise & Capital</label>
                <div className="flex items-center gap-1">
                  {(['USD', 'EUR', 'GBP'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setAccountCurrency(curr)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        accountCurrency === curr ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-400'
                      }`}
                    >
                      {curr}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">{currencySymbol}</span>
                <input
                  type="number"
                  value={accountBalance}
                  onChange={(e) => setAccountBalance(Number(e.target.value) || 0)}
                  className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-8 pr-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            {/* Risk Mode (% or Amount) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <label>Risque Toléré</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRiskMode('percent')}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      riskMode === 'percent' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400'
                    }`}
                  >
                    % Capital
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiskMode('amount')}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      riskMode === 'amount' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950 text-slate-400'
                    }`}
                  >
                    {currencySymbol} Fixe
                  </button>
                </div>
              </div>

              {riskMode === 'percent' ? (
                <div className="flex items-center gap-1.5">
                  {[0.5, 1, 1.5, 2].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRiskPercent(r)}
                      className={`px-2 py-2 rounded-lg text-xs font-bold transition-all ${
                        riskPercent === r
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {r}%
                    </button>
                  ))}
                  <input
                    type="number"
                    step="0.25"
                    value={riskPercent}
                    onChange={(e) => setRiskPercent(Number(e.target.value) || 0)}
                    className="w-16 bg-slate-950 border border-slate-750 rounded-lg px-2 py-2 text-xs font-mono text-slate-100 text-center"
                  />
                </div>
              ) : (
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-mono text-sm">{currencySymbol}</span>
                  <input
                    type="number"
                    value={riskAmount}
                    onChange={(e) => setRiskAmount(Number(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-8 pr-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            {/* Position Direction */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Sens de Traitement</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDirection('BUY')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                    direction === 'BUY'
                      ? 'bg-emerald-500 text-slate-950 shadow-md'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>ACHAT (LONG)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDirection('SELL')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${
                    direction === 'SELL'
                      ? 'bg-rose-500 text-white shadow-md'
                      : 'bg-slate-950 text-slate-400 border border-slate-800'
                  }`}
                >
                  <ArrowDownRight className="w-4 h-4" />
                  <span>VENTE (SHORT)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Price Inputs vs Pips Mode Toggle */}
          <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300">Paramètres de Prix & Stop Loss</span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('prices')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-all ${
                    inputMode === 'prices' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400'
                  }`}
                >
                  Saisie par Prix ($)
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('pips')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-all ${
                    inputMode === 'pips' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400'
                  }`}
                >
                  Saisie par Pips / Points
                </button>
              </div>
            </div>

            {inputMode === 'prices' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-slate-400 font-medium">Prix d'Entrée ($)</label>
                  <input
                    type="number"
                    step="any"
                    value={entryPrice}
                    onChange={(e) => setEntryPrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-slate-750 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-rose-400 font-semibold">Prix Stop Loss ($)</label>
                  <input
                    type="number"
                    step="any"
                    value={stopLossPrice}
                    onChange={(e) => setStopLossPrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-rose-500/40 rounded-lg px-3 py-2 text-sm font-mono text-rose-300 focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-emerald-400 font-semibold">Prix Take Profit ($)</label>
                  <input
                    type="number"
                    step="any"
                    value={takeProfitPrice}
                    onChange={(e) => setTakeProfitPrice(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-3 py-2 text-sm font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] text-rose-400 font-semibold">Distance Stop Loss (Pips / Points)</label>
                  <input
                    type="number"
                    value={stopLossPips}
                    onChange={(e) => setStopLossPips(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-rose-500/40 rounded-lg px-3 py-2 text-sm font-mono text-rose-300 focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-emerald-400 font-semibold">Distance Take Profit (Pips / Points)</label>
                  <input
                    type="number"
                    value={takeProfitPips}
                    onChange={(e) => setTakeProfitPips(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-3 py-2 text-sm font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* MAIN LOT SIZE RESULT CARD */}
          <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-5 rounded-2xl border border-emerald-500/30 shadow-2xl space-y-4 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-8 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-extrabold text-slate-200 uppercase tracking-wider">
                  Résultat du Calcul de Taille des Lots
                </span>
              </div>

              <div className="text-xs font-mono text-cyan-400 bg-cyan-500/10 px-2.5 py-1 rounded-lg border border-cyan-500/30 font-bold">
                Ratio R:R = 1 : {rrRatio.toFixed(2)}
              </div>
            </div>

            {/* Primary Lot Numbers Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {/* Standard Lot Highlight */}
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/40 rounded-xl relative group">
                <div className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                  Lots Standard
                </div>
                <div className="text-2xl font-black font-mono text-emerald-300 my-1">
                  {standardLots}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  1 Lot = {contractSize.toLocaleString()}
                </div>

                <button
                  type="button"
                  onClick={handleCopyLot}
                  className="mt-2 text-[10px] font-bold px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 flex items-center justify-center gap-1 mx-auto transition-all"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-200" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copié !' : 'Copier Lot'}</span>
                </button>
              </div>

              {/* Mini Lots */}
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
                <div className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">
                  Mini Lots
                </div>
                <div className="text-2xl font-extrabold font-mono text-slate-100 my-1">
                  {miniLots}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  1 Mini = {(contractSize / 10).toLocaleString()}
                </div>
              </div>

              {/* Micro Lots */}
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
                <div className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">
                  Micro Lots
                </div>
                <div className="text-2xl font-extrabold font-mono text-slate-100 my-1">
                  {microLots}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  1 Micro = {(contractSize / 100).toLocaleString()}
                </div>
              </div>

              {/* Total Units */}
              <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl">
                <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                  Total Unités
                </div>
                <div className="text-xl font-extrabold font-mono text-amber-300 my-1">
                  {totalUnits.toLocaleString()}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  Contrats / Unités
                </div>
              </div>
            </div>

            {/* Financial Risk & Profit Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Risque Maximal:</span>
                <span className="font-mono font-bold text-rose-400">
                  -{currencySymbol}{effectiveRiskAmount.toFixed(2)} ({riskMode === 'percent' ? `${riskPercent}%` : 'Fixe'})
                </span>
              </div>

              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Distance SL:</span>
                <span className="font-mono font-bold text-slate-200">
                  {calculatedSlPips.toFixed(1)} Pips / Points
                </span>
              </div>

              <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400">Gain Espéré:</span>
                <span className="font-mono font-bold text-emerald-400">
                  +{currencySymbol}{potentialProfit.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Notes Input */}
          <div className="space-y-1">
            <label className="text-xs text-slate-400">Notes personnelles (Optionnel)</label>
            <input
              type="text"
              placeholder="ex: Risque modéré 1.5% sur cassure de niveau pivot avec lot 0.42..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-950 border border-slate-750 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
          >
            Fermer
          </button>

          {onSaveScenario && (
            <button
              type="button"
              onClick={handleSaveToJournal}
              disabled={savedSuccess}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all hover:scale-105 active:scale-95"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4 text-emerald-200" />
                  <span>Enregistré au Journal de Trading !</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Sauvegarder Scénario & Lot au Journal</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
