import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import {
  Plus,
  Check,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  LineChart as LineChartIcon,
  AreaChart as AreaChartIcon,
  CandlestickChart,
  GitCompareArrows,
  RefreshCw,
  X,
  Bell,
  BellRing,
  Trash2,
} from 'lucide-react';
import { Asset } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  AssetChartData,
  ChartRange,
  fetchAssetChart,
  getCachedAssetChart,
} from '../services/assetChartService';
import type { PriceAlertCondition, PriceAlertRule } from '../utils/priceAlerts';

interface AssetPriceChartCardProps {
  asset: Asset;
  allAssets: Asset[];
  isFavorite: boolean;
  onAddFavorite: (symbol: string) => void;
  onRemoveFavorite: (symbol: string) => void;
  priceAlerts?: PriceAlertRule[];
  onAddPriceAlert?: (symbol: string, condition: PriceAlertCondition, targetPrice: number) => void;
  onDeletePriceAlert?: (id: string) => void;
  onLivePriceUpdate?: (symbol: string, price: number) => void;
}

const RANGES: ChartRange[] = ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'MAX'];

function detectDecimals(symbol: string, price: number, hintDecimals?: number): number {
  if (symbol.includes('/') && !symbol.includes('JPY') && price < 10) return 4;
  if (symbol.includes('JPY')) return 3;
  if (price > 0 && price < 1) return 4;
  if (price >= 1000) return 2;
  if (typeof hintDecimals === 'number' && hintDecimals >= 0 && hintDecimals <= 6) return hintDecimals;
  return 2;
}

export const AssetPriceChartCard: React.FC<AssetPriceChartCardProps> = ({
  asset,
  allAssets,
  isFavorite,
  onAddFavorite,
  onRemoveFavorite,
  priceAlerts = [],
  onAddPriceAlert,
  onDeletePriceAlert,
  onLivePriceUpdate,
}) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';
  const locale = isFr ? 'fr-FR' : 'en-US';
  const normalizedSymbol = asset.symbol.trim().toUpperCase();

  const [range, setRange] = useState<ChartRange>('1D');
  const [chartType, setChartType] = useState<'area' | 'line' | 'candles'>('area');
  const [compareSymbol, setCompareSymbol] = useState<string | null>(null);

  const [openMenu, setOpenMenu] = useState<'type' | 'compare' | null>(null);
  const [compareFilter, setCompareFilter] = useState('');
  const toolbarRef = useRef<HTMLDivElement>(null);

  const [isAlertPopoverOpen, setIsAlertPopoverOpen] = useState(false);
  const [alertCondition, setAlertCondition] = useState<PriceAlertCondition>('ABOVE');
  const [alertTargetInput, setAlertTargetInput] = useState('');
  const [alertSavedMsg, setAlertSavedMsg] = useState(false);
  const alertPopoverRef = useRef<HTMLDivElement>(null);

  const [chartData, setChartData] = useState<AssetChartData | null>(() =>
    getCachedAssetChart(asset.symbol, '1D')
  );
  const [compareData, setCompareData] = useState<AssetChartData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{
    price: number;
    time: number;
    comparePct?: number | null;
  } | null>(null);

  const requestIdRef = useRef(0);
  const compareReqIdRef = useRef(0);

  // Close dropdown menus & alert popover on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
      if (alertPopoverRef.current && !alertPopoverRef.current.contains(e.target as Node)) {
        setIsAlertPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Reset hover, alert input & compare if same symbol selected
  useEffect(() => {
    setHoverPoint(null);
    setAlertTargetInput('');
    setAlertSavedMsg(false);
    setIsAlertPopoverOpen(false);
    if (compareSymbol === asset.symbol) {
      setCompareSymbol(null);
      setCompareData(null);
    }
  }, [asset.symbol, compareSymbol]);

  const loadChart = useCallback(
    async (forceRefresh = false) => {
      const reqId = ++requestIdRef.current;
      const targetSym = normalizedSymbol;
      const targetRange = range;
      const cached = !forceRefresh ? getCachedAssetChart(targetSym, targetRange) : null;

      if (forceRefresh) {
        setIsRefreshing(true);
      } else if (cached) {
        setChartData(cached);
        setIsLoading(false);
      } else {
        setChartData(null);
        setIsLoading(true);
      }
      setErrorMsg(null);

      try {
        const res = await fetchAssetChart(targetSym, targetRange, forceRefresh);
        if (reqId !== requestIdRef.current) return; // Discard stale response from previous asset/range
        if (res && res.points.length >= 2) {
          setChartData(res);
          setErrorMsg(null);
          if (res.price > 0 && onLivePriceUpdate) {
            onLivePriceUpdate(targetSym, res.price);
          }
        } else if (!cached) {
          setChartData(null);
          setErrorMsg(
            isFr
              ? 'Données graphiques réelles indisponibles pour cet actif.'
              : 'Live chart data unavailable for this asset.'
          );
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [normalizedSymbol, range, isFr, onLivePriceUpdate]
  );

  useEffect(() => {
    loadChart(false);
    // Gentle live refresh (2 min for intraday, 10 min for longer ranges)
    const intervalMs = range === '1D' ? 2 * 60_000 : 10 * 60_000;
    const timer = window.setInterval(() => {
      if (!document.hidden) loadChart(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [loadChart, range]);

  // Load comparison overlay data when compareSymbol is active
  useEffect(() => {
    const reqId = ++compareReqIdRef.current;
    if (!compareSymbol) {
      setCompareData(null);
      return;
    }
    setCompareData(getCachedAssetChart(compareSymbol, range));
    fetchAssetChart(compareSymbol, range, false).then((res) => {
      if (reqId === compareReqIdRef.current) setCompareData(res);
    });
  }, [compareSymbol, range]);

  // Strictly guarantee displayed chart data matches the currently selected asset & range
  const activeChartData = useMemo(() => {
    if (!chartData) return null;
    if (chartData.symbol.trim().toUpperCase() !== normalizedSymbol) return null;
    if (chartData.range !== range) return null;
    return chartData;
  }, [chartData, normalizedSymbol, range]);

  const activeAlertsForSymbol = useMemo(
    () =>
      priceAlerts.filter(
        (a) => !a.triggered && a.symbol.trim().toUpperCase() === normalizedSymbol
      ),
    [priceAlerts, normalizedSymbol]
  );

  const isCompareMode = Boolean(
    compareSymbol &&
      compareData &&
      compareData.symbol.trim().toUpperCase() === compareSymbol.trim().toUpperCase() &&
      compareData.range === range &&
      compareData.points.length >= 2
  );

  const decimals = useMemo(
    () => detectDecimals(asset.symbol, activeChartData?.price ?? asset.price, asset.decimals),
    [asset.symbol, asset.price, asset.decimals, activeChartData?.price]
  );

  const fmtPrice = useCallback(
    (val: number) =>
      val.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    [locale, decimals]
  );

  const formatAxisTime = useCallback(
    (unixSec: number) => {
      const dt = new Date(unixSec * 1000);
      if (range === '1D') {
        const hh = dt.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
        return isFr ? hh.replace(':', ' h ') : hh;
      }
      if (range === '5D') {
        return dt.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
      }
      if (range === '1M' || range === '6M' || range === 'YTD' || range === '1Y') {
        return dt.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
      }
      return dt.toLocaleDateString(locale, { month: 'short', year: '2-digit' });
    },
    [range, locale, isFr]
  );

  const formatFullTimestamp = useCallback(
    (unixSec: number) => {
      const dt = new Date(unixSec * 1000);
      const offsetMin = -dt.getTimezoneOffset();
      const sign = offsetMin >= 0 ? '+' : '-';
      const absH = Math.floor(Math.abs(offsetMin) / 60);
      const utcLabel = `UTC${sign}${absH}`;
      if (range === '1D' || range === '5D') {
        const day = dt.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
        const clock = dt.toLocaleTimeString(locale, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        return `${day}, ${isFr ? clock.replace(':', ' h ').replace(':', ' min ') + ' s' : clock} ${utcLabel}`;
      }
      return `${dt.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })} · ${utcLabel}`;
    },
    [range, locale, isFr]
  );

  // Build chart series with optional normalized comparison
  const series = useMemo(() => {
    const pts = activeChartData?.points || [];
    if (pts.length === 0) return [];
    const closes = pts.map((p) => p.close);

    const baseVal = activeChartData?.previousClose || closes[0];
    const cmpPts = isCompareMode ? compareData!.points : [];
    const cmpBase = cmpPts.length > 0 ? compareData!.previousClose || cmpPts[0].close : 1;

    // Nearest timestamp pointer for comparison alignment
    let cmpIdx = 0;

    return pts.map((p, idx) => {
      let comparePct: number | null = null;
      if (isCompareMode && cmpPts.length > 0) {
        while (cmpIdx + 1 < cmpPts.length && Math.abs(cmpPts[cmpIdx + 1].time - p.time) <= Math.abs(cmpPts[cmpIdx].time - p.time)) {
          cmpIdx++;
        }
        comparePct = ((cmpPts[cmpIdx].close - cmpBase) / cmpBase) * 100;
      }

      const mainPct = baseVal > 0 ? ((p.close - baseVal) / baseVal) * 100 : 0;
      const openVal = Number.isFinite(p.open) && p.open > 0 ? p.open : p.close;
      const candleLow = Math.min(Number.isFinite(p.low) && p.low > 0 ? p.low : p.close, openVal, p.close);
      const candleHigh = Math.max(Number.isFinite(p.high) && p.high > 0 ? p.high : p.close, openVal, p.close);

      return {
        time: p.time,
        open: openVal,
        high: candleHigh,
        low: candleLow,
        close: p.close,
        candleRange: [candleLow, candleHigh] as [number, number],
        mainPct: Number(mainPct.toFixed(3)),
        comparePct: comparePct !== null ? Number(comparePct.toFixed(3)) : null,
        isLast: idx === pts.length - 1,
      };
    });
  }, [activeChartData, isCompareMode, compareData]);

  const baseline = activeChartData?.previousClose ?? asset.price;
  const displayedPrice = hoverPoint?.price ?? activeChartData?.price ?? asset.price;
  const displayedChange = hoverPoint
    ? hoverPoint.price - baseline
    : activeChartData
    ? activeChartData.change
    : (asset.price * (asset.change24h || 0)) / 100;
  const displayedChangePct = hoverPoint
    ? baseline > 0
      ? ((hoverPoint.price - baseline) / baseline) * 100
      : 0
    : activeChartData
    ? activeChartData.changePct
    : asset.change24h;
  const displayedTime = hoverPoint?.time ?? activeChartData?.marketTime ?? Math.floor(Date.now() / 1000);
  const isPositive = displayedChange >= 0;

  const strokeColor = isPositive ? '#3fb950' : '#f4a19e';
  const fillColor = isPositive ? '#3fb950' : '#f06a64';
  const gradientId = `assetChartGrad-${asset.symbol.replace(/[^A-Za-z0-9]/g, '')}-${isPositive ? 'up' : 'down'}`;

  // Y-axis domain with breathing room including previousClose line when enabled
  const yDomain = useMemo<[number | 'auto', number | 'auto']>(() => {
    if (series.length === 0) return ['auto', 'auto'];
    if (isCompareMode) {
      let min = 0;
      let max = 0;
      series.forEach((d) => {
        min = Math.min(min, d.mainPct, d.comparePct ?? 0);
        max = Math.max(max, d.mainPct, d.comparePct ?? 0);
      });
      const pad = Math.max((max - min) * 0.12, 0.2);
      return [min - pad, max + pad];
    }
    let min = Infinity;
    let max = -Infinity;
    series.forEach((d) => {
      if (chartType === 'candles') {
        min = Math.min(min, d.low);
        max = Math.max(max, d.high);
      } else {
        min = Math.min(min, d.close);
        max = Math.max(max, d.close);
      }
    });
    if (range === '1D' && baseline > 0) {
      min = Math.min(min, baseline);
      max = Math.max(max, baseline);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return ['auto', 'auto'];
    const pad = Math.max((max - min) * 0.12, max * 0.001);
    return [min - pad, max + pad];
  }, [series, isCompareMode, chartType, range, baseline]);

  const rangeLabel = useMemo(() => {
    if (range === '1D') return isFr ? "Aujourd'hui" : 'Today';
    if (range === '5D') return isFr ? '5 jours' : 'Past 5 days';
    if (range === '1M') return isFr ? '1 mois' : 'Past month';
    if (range === '6M') return isFr ? '6 mois' : 'Past 6 months';
    if (range === 'YTD') return isFr ? 'Depuis janv.' : 'YTD';
    if (range === '1Y') return isFr ? '1 an' : 'Past year';
    if (range === '5Y') return isFr ? '5 ans' : 'Past 5 years';
    return isFr ? 'Max' : 'All time';
  }, [range, isFr]);

  const compareCandidates = useMemo(() => {
    const q = compareFilter.trim().toLowerCase();
    return allAssets
      .filter((a) => a.symbol !== asset.symbol)
      .filter((a) => !q || a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
      .slice(0, 12);
  }, [allAssets, asset.symbol, compareFilter]);

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm min-w-0">
      {/* Header Row: Asset Name + Favorite Button */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-100 leading-tight truncate">
              {activeChartData?.name || asset.name || asset.symbol}
            </h2>
            <span className="text-xs font-mono text-slate-400">
              {asset.symbol}
              {activeChartData?.exchange ? ` · ${activeChartData.exchange}` : ''}
            </span>
          </div>

          {/* Big Hero Price + Colored Delta */}
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-0.5">
            <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums tracking-tight text-slate-100">
              {fmtPrice(displayedPrice)}
            </span>

            <span
              className={`inline-flex items-center gap-1 text-sm sm:text-base font-medium tabular-nums ${
                isPositive ? 'text-emerald-400' : 'text-rose-300'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${
                  isPositive ? 'bg-emerald-400/20 text-emerald-400' : 'bg-rose-300/25 text-rose-300'
                }`}
              >
                {isPositive ? (
                  <TrendingUp className="w-2.5 h-2.5" />
                ) : (
                  <TrendingDown className="w-2.5 h-2.5" />
                )}
              </span>
              <span>
                {isPositive ? '+' : ''}
                {displayedChangePct.toLocaleString(locale, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                % ({isPositive ? '+' : ''}
                {fmtPrice(displayedChange)}) {rangeLabel}
              </span>
            </span>
          </div>

          {/* Timestamp Line */}
          <p className="text-xs text-slate-400 tabular-nums">
            {formatFullTimestamp(displayedTime)}
            {activeChartData?.currency ? ` · ${activeChartData.currency}` : ''}
            {activeChartData?.provider ? ` · ${activeChartData.provider}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadChart(true)}
            disabled={isRefreshing}
            title={isFr ? 'Actualiser le graphique' : 'Refresh chart'}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-slate-100 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {onAddPriceAlert && (
            <div ref={alertPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !isAlertPopoverOpen;
                  setIsAlertPopoverOpen(nextOpen);
                  if (nextOpen && !alertTargetInput) {
                    const live = activeChartData?.price ?? asset.price;
                    if (live > 0) setAlertTargetInput(live.toFixed(decimals));
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                  activeAlertsForSymbol.length > 0
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                    : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {activeAlertsForSymbol.length > 0 ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
                <span>{isFr ? 'Alerte' : 'Alert'}</span>
                {activeAlertsForSymbol.length > 0 && (
                  <span className="font-mono text-[11px] font-bold">
                    ({activeAlertsForSymbol.length})
                  </span>
                )}
              </button>

              {isAlertPopoverOpen && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-3.5 z-40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-100">
                      {isFr ? `Alerte de prix · ${asset.symbol}` : `Price alert · ${asset.symbol}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsAlertPopoverOpen(false)}
                      className="text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-snug">
                    {isFr
                      ? 'Déclenche une notification dans la barre de notifications dès que le cours atteint le seuil.'
                      : 'Triggers a notification in the notification bar as soon as price hits your target.'}
                  </p>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAlertCondition('ABOVE')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        alertCondition === 'ABOVE'
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {isFr ? '≥ Au-dessus' : '≥ Above'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAlertCondition('BELOW')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        alertCondition === 'BELOW'
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {isFr ? '≤ En-dessous' : '≤ Below'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={alertTargetInput}
                      onChange={(e) => setAlertTargetInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const parsed = parseFloat(alertTargetInput.replace(',', '.'));
                          if (Number.isFinite(parsed) && parsed > 0) {
                            onAddPriceAlert(asset.symbol, alertCondition, parsed);
                            setAlertSavedMsg(true);
                            setTimeout(() => setAlertSavedMsg(false), 2000);
                          }
                        }
                      }}
                      placeholder={isFr ? 'Prix cible' : 'Target price'}
                      className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const parsed = parseFloat(alertTargetInput.replace(',', '.'));
                        if (!Number.isFinite(parsed) || parsed <= 0) return;
                        onAddPriceAlert(asset.symbol, alertCondition, parsed);
                        setAlertSavedMsg(true);
                        setTimeout(() => setAlertSavedMsg(false), 2000);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      {isFr ? 'Créer' : 'Set'}
                    </button>
                  </div>

                  {alertSavedMsg && (
                    <div className="text-[11px] font-medium text-emerald-400">
                      {isFr
                        ? 'Alerte ajoutée — visible dans la barre des notifications.'
                        : 'Alert created — active in the notification bar.'}
                    </div>
                  )}

                  {activeAlertsForSymbol.length > 0 && (
                    <div className="pt-2 border-t border-slate-800 space-y-1 max-h-32 overflow-y-auto">
                      {activeAlertsForSymbol.map((a) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-200"
                        >
                          <span>
                            {a.condition === 'ABOVE' ? '≥' : '≤'} {fmtPrice(a.targetPrice)}
                          </span>
                          {onDeletePriceAlert && (
                            <button
                              type="button"
                              onClick={() => onDeletePriceAlert(a.id)}
                              className="p-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                              aria-label={isFr ? 'Supprimer alerte' : 'Delete alert'}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => (isFavorite ? onRemoveFavorite(asset.symbol) : onAddFavorite(asset.symbol))}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                : 'bg-slate-800 text-slate-100 border-slate-700 hover:bg-slate-700'
            }`}
          >
            {isFavorite ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {isFavorite
                ? isFr
                  ? 'Dans la liste'
                  : 'In watchlist'
                : isFr
                ? 'Ajouter à la liste'
                : 'Add to list'}
            </span>
          </button>
        </div>
      </div>

      {/* Compact Toolbar: Area/Line/Candles | Compare */}
      <div ref={toolbarRef} className="flex flex-wrap items-center gap-2 pt-1 relative z-20">
        {/* Chart Type Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'type' ? null : 'type')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {chartType === 'area' ? (
              <AreaChartIcon className="w-3.5 h-3.5 text-slate-300" />
            ) : chartType === 'candles' ? (
              <CandlestickChart className="w-3.5 h-3.5 text-slate-300" />
            ) : (
              <LineChartIcon className="w-3.5 h-3.5 text-slate-300" />
            )}
            <span>
              {chartType === 'area'
                ? isFr
                  ? 'Zone'
                  : 'Area'
                : chartType === 'candles'
                ? isFr
                  ? 'Chandelles'
                  : 'Candles'
                : isFr
                ? 'Ligne'
                : 'Line'}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'type' && (
            <div className="absolute left-0 top-full mt-1 w-40 bg-slate-900 border border-slate-700 rounded-xl shadow-xl p-1 z-30">
              <button
                type="button"
                onClick={() => {
                  setChartType('area');
                  setOpenMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                  chartType === 'area' ? 'bg-slate-800 text-cyan-300' : 'text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                <AreaChartIcon className="w-3.5 h-3.5" />
                <span>{isFr ? 'Zone' : 'Area'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartType('line');
                  setOpenMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                  chartType === 'line' ? 'bg-slate-800 text-cyan-300' : 'text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                <LineChartIcon className="w-3.5 h-3.5" />
                <span>{isFr ? 'Ligne' : 'Line'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartType('candles');
                  setOpenMenu(null);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                  chartType === 'candles' ? 'bg-slate-800 text-cyan-300' : 'text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>{isFr ? 'Chandelles' : 'Candles'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Compare Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'compare' ? null : 'compare')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              compareSymbol
                ? 'bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25'
                : 'text-slate-200 hover:bg-slate-800'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            <span>{isFr ? 'Comparer' : 'Compare'}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'compare' && (
            <div className="absolute left-0 top-full mt-1 w-60 bg-slate-900 border border-slate-700 rounded-xl shadow-xl p-2 z-30 space-y-2">
              <input
                type="text"
                value={compareFilter}
                onChange={(e) => setCompareFilter(e.target.value)}
                placeholder={isFr ? 'Rechercher un actif...' : 'Search asset...'}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
              <div className="max-h-52 overflow-y-auto space-y-0.5">
                {compareCandidates.map((cand) => (
                  <button
                    key={cand.symbol}
                    type="button"
                    onClick={() => {
                      setCompareSymbol(cand.symbol);
                      setCompareFilter('');
                      setOpenMenu(null);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer ${
                      compareSymbol === cand.symbol
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono font-semibold">{cand.symbol}</span>
                    <span className="text-[11px] text-slate-400 truncate max-w-[120px]">{cand.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active compare chip */}
        {compareSymbol && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/35 text-xs font-mono text-cyan-300">
            <span>vs {compareSymbol} (%)</span>
            <button
              type="button"
              onClick={() => setCompareSymbol(null)}
              className="hover:text-slate-100 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        )}
      </div>

      {/* Main Chart Container */}
      <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-1.5 pt-3 pb-1 relative">
        {isLoading && !activeChartData ? (
          <div className="h-[260px] sm:h-[310px] flex items-center justify-center">
            <div className="w-7 h-7 rounded-full border-2 border-cyan-500/25 border-t-cyan-400 animate-spin" />
          </div>
        ) : errorMsg && !activeChartData ? (
          <div className="h-[260px] sm:h-[310px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400 px-4 text-center">
            <p>{errorMsg}</p>
            <button
              type="button"
              onClick={() => loadChart(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
            >
              {isFr ? 'Réessayer' : 'Retry'}
            </button>
          </div>
        ) : (
          <div className={`h-[260px] sm:h-[310px] w-full min-w-0 transition-opacity outline-none focus:outline-none [&_svg]:outline-none [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none ${isLoading ? 'opacity-60' : 'opacity-100'}`}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
              <ComposedChart
                data={series}
                margin={{ top: 14, right: 16, left: 4, bottom: 4 }}
                onMouseMove={(state: any) => {
                  const payload = state?.activePayload?.[0]?.payload;
                  if (payload && typeof payload.close === 'number') {
                    setHoverPoint({
                      price: payload.close,
                      time: payload.time,
                      comparePct: payload.comparePct,
                    });
                  }
                }}
                onMouseLeave={() => setHoverPoint(null)}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={fillColor} stopOpacity={0.3} />
                    <stop offset="85%" stopColor={fillColor} stopOpacity={0.02} />
                    <stop offset="100%" stopColor={fillColor} stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid vertical={true} horizontal={false} stroke="#262d36" strokeOpacity={0.7} />

                <XAxis
                  dataKey="time"
                  tickFormatter={formatAxisTime}
                  minTickGap={48}
                  axisLine={false}
                  tickLine={false}
                  stroke="#7d8590"
                  tick={{ fontSize: 11, fill: '#9aa5b1' }}
                />

                <YAxis
                  domain={yDomain}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  stroke="#7d8590"
                  tick={{ fontSize: 11, fill: '#9aa5b1' }}
                  tickFormatter={(v: number) =>
                    isCompareMode
                      ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`
                      : v.toLocaleString(locale, {
                          minimumFractionDigits: decimals > 2 ? decimals : 0,
                          maximumFractionDigits: decimals > 2 ? decimals : 0,
                        })
                  }
                />

                <Tooltip
                  cursor={
                    chartType === 'candles' && !isCompareMode
                      ? { fill: 'rgba(148, 163, 184, 0.12)' }
                      : { stroke: '#484f58', strokeWidth: 1, strokeDasharray: '3 3' }
                  }
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload;
                    const delta = row.close - baseline;
                    const pct = baseline > 0 ? (delta / baseline) * 100 : 0;
                    const up = delta >= 0;
                    const candleUp = row.close >= row.open;
                    return (
                      <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl text-xs space-y-1">
                        <div className="text-slate-400 tabular-nums">{formatFullTimestamp(row.time)}</div>
                        <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                          <span className="text-slate-200 font-semibold">{asset.symbol}</span>
                          <span className={up ? 'text-emerald-400 font-semibold' : 'text-rose-300 font-semibold'}>
                            {fmtPrice(row.close)} ({up ? '+' : ''}
                            {pct.toFixed(2)}%)
                          </span>
                        </div>
                        {chartType === 'candles' && !isCompareMode && (
                          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 pt-1 border-t border-slate-800 font-mono tabular-nums text-[11px]">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">O</span>
                              <span className="text-slate-200">{fmtPrice(row.open)}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">H</span>
                              <span className="text-emerald-400">{fmtPrice(row.high)}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">L</span>
                              <span className="text-rose-300">{fmtPrice(row.low)}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-400">C</span>
                              <span className={candleUp ? 'text-emerald-400' : 'text-rose-300'}>
                                {fmtPrice(row.close)}
                              </span>
                            </div>
                          </div>
                        )}
                        {isCompareMode && row.comparePct !== null && (
                          <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
                            <span className="text-cyan-300 font-semibold">{compareSymbol}</span>
                            <span className="text-cyan-300">
                              {row.comparePct >= 0 ? '+' : ''}
                              {row.comparePct.toFixed(2)}%
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  }}
                />

                {/* Previous Close Dotted Reference Line */}
                {!isCompareMode && range === '1D' && baseline > 0 && (
                  <ReferenceLine
                    y={baseline}
                    stroke="#7d8590"
                    strokeDasharray="2 5"
                    strokeOpacity={0.85}
                    label={{
                      value: `${isFr ? 'Clôt. préc.' : 'Prev. close'} ${fmtPrice(baseline)}`,
                      position: 'insideTopRight',
                      fill: '#d5dde5',
                      fontSize: 11,
                      fontWeight: 600,
                      offset: 8,
                    }}
                  />
                )}

                {isCompareMode && (
                  <ReferenceLine y={0} stroke="#7d8590" strokeDasharray="2 5" strokeOpacity={0.7} />
                )}

                {/* Active Price Alert Target Lines */}
                {!isCompareMode &&
                  activeAlertsForSymbol.map((alert) => (
                    <ReferenceLine
                      key={alert.id}
                      y={alert.targetPrice}
                      stroke="#f59e0b"
                      strokeDasharray="4 4"
                      strokeWidth={1.2}
                      label={{
                        value: `${alert.condition === 'ABOVE' ? '≥' : '≤'} ${fmtPrice(alert.targetPrice)}`,
                        position: 'insideTopLeft',
                        fill: '#fcd34d',
                        fontSize: 10,
                        fontWeight: 600,
                      }}
                    />
                  ))}

                {/* Main Series */}
                {chartType === 'candles' && !isCompareMode ? (
                  <Bar
                    dataKey="candleRange"
                    isAnimationActive={false}
                    shape={(props: any) => {
                      const { x, y, width, height, payload } = props;
                      if (
                        !payload ||
                        typeof x !== 'number' ||
                        typeof y !== 'number' ||
                        typeof width !== 'number' ||
                        typeof height !== 'number'
                      ) {
                        return <g />;
                      }
                      const open = Number(payload.open);
                      const high = Number(payload.high);
                      const low = Number(payload.low);
                      const close = Number(payload.close);
                      const topY = height >= 0 ? y : y + height;
                      const absH = Math.abs(height);
                      const totalRange = high - low;
                      const wickX = x + width / 2;
                      const bodyWidth = Math.max(1.5, Math.min(12, width * 0.68));
                      const bodyX = wickX - bodyWidth / 2;
                      const up = close >= open;
                      const color = up ? '#3fb950' : '#f06a64';

                      let bodyTop = topY;
                      let bodyH = 1.5;
                      if (totalRange > 0 && absH > 0) {
                        const openRatio = (high - open) / totalRange;
                        const closeRatio = (high - close) / totalRange;
                        const y1 = topY + Math.min(openRatio, closeRatio) * absH;
                        const y2 = topY + Math.max(openRatio, closeRatio) * absH;
                        bodyTop = y1;
                        bodyH = Math.max(1.5, y2 - y1);
                      }

                      return (
                        <g>
                          <line
                            x1={wickX}
                            y1={topY}
                            x2={wickX}
                            y2={topY + absH}
                            stroke={color}
                            strokeWidth={1.2}
                          />
                          <rect
                            x={bodyX}
                            y={bodyTop}
                            width={bodyWidth}
                            height={bodyH}
                            fill={color}
                            rx={0.5}
                          />
                        </g>
                      );
                    }}
                  />
                ) : chartType === 'area' && !isCompareMode ? (
                  <Area
                    type="linear"
                    dataKey="close"
                    stroke={strokeColor}
                    strokeWidth={2}
                    fill={`url(#${gradientId})`}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: strokeColor, stroke: '#0d1117', strokeWidth: 2 }}
                    dot={(props: any) => {
                      if (!props?.payload?.isLast) return <g key={props.index} />;
                      return (
                        <circle
                          key="last-dot"
                          cx={props.cx}
                          cy={props.cy}
                          r={4.5}
                          fill={strokeColor}
                          stroke="#0d1117"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                ) : (
                  <Line
                    type="linear"
                    dataKey={isCompareMode ? 'mainPct' : 'close'}
                    stroke={strokeColor}
                    strokeWidth={2}
                    isAnimationActive={false}
                    activeDot={{ r: 4, fill: strokeColor, stroke: '#0d1117', strokeWidth: 2 }}
                    dot={(props: any) => {
                      if (!props?.payload?.isLast) return <g key={props.index} />;
                      return (
                        <circle
                          key="last-dot"
                          cx={props.cx}
                          cy={props.cy}
                          r={4.5}
                          fill={strokeColor}
                          stroke="#0d1117"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                )}

                {/* Compare Overlay Line */}
                {isCompareMode && (
                  <Line
                    type="linear"
                    dataKey="comparePct"
                    stroke="#60a5fa"
                    strokeWidth={1.8}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                )}

              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Bottom Range Selector Bar */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
        {RANGES.map((r) => {
          const active = range === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-800 text-slate-100 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              {r}
            </button>
          );
        })}
      </div>
    </section>
  );
};
