import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Globe,
  PieChart,
  Calendar,
  Clock,
  RefreshCw,
  Zap,
  Flame,
  Landmark,
  Layers,
  SlidersHorizontal,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Calculator,
  Sparkles,
  BellRing,
} from 'lucide-react';
import { MarketDecisionScore, Asset, Candle } from '../types';
import { formatWithTimezone } from '../utils/timezone';
import { MarketSessionsCard } from './MarketSessionsCard';
import { useLanguage } from '../context/LanguageContext';

interface DecisionEngineCardProps {
  decision: MarketDecisionScore;
  asset: Asset;
  candles: Candle[];
  onRefresh?: () => void;
  onOpenLotCalc?: (preset?: { entry?: number; sl?: number; tp?: number; direction?: 'BUY' | 'SELL' }) => void;
  onOpenAiCopilot?: () => void;
  onOpenPriceAlerts?: () => void;
  activeAlertsCount?: number;
}

export const DecisionEngineCard: React.FC<DecisionEngineCardProps> = ({
  decision,
  asset,
  candles,
  onRefresh,
  onOpenLotCalc,
  onOpenAiCopilot,
  onOpenPriceAlerts,
  activeAlertsCount = 0,
}) => {
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'checklist' | 'sessions' | 'geo_oil' | 'sentiment' | 'calendar_fomc' | 'counter_intuitive'>('checklist');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const utcOffsetHours = -new Date().getTimezoneOffset() / 60;

  const formatNowTime = () => {
    const d = new Date();
    const h = d.getHours().toString().padStart(2, '0');
    const m = d.getMinutes().toString().padStart(2, '0');
    const s = d.getSeconds().toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const [lastSyncTime, setLastSyncTime] = useState<string>(() => formatNowTime());

  // Clock display timer (does not trigger global network fetches every 2s)
  useEffect(() => {
    setLastSyncTime(formatNowTime());
    const timer = setInterval(() => {
      setLastSyncTime(formatNowTime());
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setLastSyncTime(formatNowTime());
    onRefresh?.();
    setTimeout(() => {
      setIsRefreshing(false);
    }, 400);
  };

  // Badge Color Styles
  const getBadgeStyle = () => {
    switch (decision.signal) {
      case 'STRONG_BUY':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-emerald-500/10';
      case 'BUY':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'STRONG_SELL':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-rose-500/10';
      case 'SELL':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const getPillarColor = (score: number) => {
    if (score >= 60) return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
    if (score <= 40) return 'text-rose-400 bg-rose-500/10 border-rose-500/30';
    return 'text-amber-400 bg-amber-500/10 border-amber-500/30';
  };

  return (
    <div className="glass-panel rounded-2xl p-3.5 sm:p-6 shadow-2xl space-y-4 sm:space-y-6 border border-slate-800/80 relative z-0">
      {/* Header with Refresh Button & Live Sync */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="p-2 bg-gradient-to-tr from-emerald-600 via-teal-600 to-cyan-600 rounded-lg text-white shadow-md shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-slate-100 text-sm sm:text-base tracking-tight flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span>{t('decision.title', 'Assistant de Décision Achat / Vente')}</span>
              <span className="text-[10px] font-mono px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full font-semibold">
                {t('decision.4pillars', '4-Piliers Confluence')}
              </span>
            </h3>
          </div>
        </div>

        {/* Refresh & Sync Button */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <div className="text-right hidden sm:block font-mono text-[11px]">
            <div className="text-emerald-400 font-bold flex items-center gap-1 justify-end">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{t('decision.realTimeSync', 'Synchro Temps Réel')}</span>
            </div>
            <div className="text-slate-400 text-[10px]">{lastSyncTime}</div>
          </div>

          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-lg border border-emerald-400/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            title={t('decision.optimizeBtnTooltip', 'Optimiser et actualiser immédiatement l\'Assistant de Décision')}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{t('decision.optimizeBtn', 'Optimiser & Actualiser')}</span>
          </button>
        </div>
      </div>

      {/* 4 Pillars Breakdown Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
        <div className={`p-2 sm:p-2.5 rounded-lg border flex flex-col items-center text-center min-w-0 ${getPillarColor(decision.technicalScore)}`}>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wide">
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('decision.pillarTechnical', 'Technique (35%)')}</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold font-mono mt-0.5 tabular-nums">{decision.technicalScore}<span className="text-xs font-normal opacity-70">/100</span></span>
        </div>

        <div className={`p-2 sm:p-2.5 rounded-lg border flex flex-col items-center text-center min-w-0 ${getPillarColor(decision.geopoliticalScore)}`}>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wide">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('decision.pillarGeo', 'Géopolitique (25%)')}</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold font-mono mt-0.5 tabular-nums">{decision.geopoliticalScore}<span className="text-xs font-normal opacity-70">/100</span></span>
        </div>

        <div className={`p-2 sm:p-2.5 rounded-lg border flex flex-col items-center text-center min-w-0 ${getPillarColor(decision.sentimentScore)}`}>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wide">
            <PieChart className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('decision.pillarSentiment', 'Sentiment (20%)')}</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold font-mono mt-0.5 tabular-nums">{decision.sentimentScore}<span className="text-xs font-normal opacity-70">/100</span></span>
        </div>

        <div className={`p-2 sm:p-2.5 rounded-lg border flex flex-col items-center text-center min-w-0 ${getPillarColor(decision.macroCalendarScore)}`}>
          <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wide">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('decision.pillarMacro', 'Macro (20%)')}</span>
          </div>
          <span className="text-lg sm:text-xl font-extrabold font-mono mt-0.5 tabular-nums">{decision.macroCalendarScore}<span className="text-xs font-normal opacity-70">/100</span></span>
        </div>
      </div>

      {/* Extended Macro Quick Bar: Oil, Risk Premium, Central Banks, DXY, Silver & 200H EMA/SMA */}
      <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        {/* Pétrole WTI & Prime de Risque */}
        <div className="space-y-1">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('decision.oilRiskPremium', 'Pétrole WTI & Prime Risque')}</span>
          </div>
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-slate-300">
                WTI Crude: <strong>{decision.macroCorrelations.oilPrice > 0 ? `$${decision.macroCorrelations.oilPrice}` : 'Sync...'}</strong>
              </span>
              <span className={`${decision.macroCorrelations.oilChange >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold`}>
                {decision.macroCorrelations.oilChange >= 0 ? '+' : ''}
                {decision.macroCorrelations.oilChange}%
              </span>
            </div>
            <div className="text-[10px] text-amber-300 font-mono truncate">
              {decision.macroCorrelations.riskPremiumLabel}
            </div>
          </div>

          {/* Achats Banques Centrales */}
          <div className="space-y-1 lg:border-l lg:border-slate-800 lg:pl-3">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Landmark className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('decision.centralBanks', 'Banques Centrales (BRICS)')}</span>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-slate-300">{t('decision.goldAccumulation', 'Accumulation Or:')}</span>
              <span className="text-emerald-400 font-bold">
                {decision.macroCorrelations.centralBankGoldPurchasesTons > 0
                  ? `${decision.macroCorrelations.centralBankGoldPurchasesTons} T/${t('decision.yearShort', 'an')}`
                  : 'Sync...'}
              </span>
            </div>
            <div className="text-[10px] text-emerald-400 font-mono truncate">
              {decision.macroCorrelations.centralBankLabel}
            </div>
          </div>

          {/* DXY & XAG/USD Silver */}
          <div className="space-y-1 sm:border-l sm:border-slate-800 sm:pl-3">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span>DXY & Silver Live</span>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="text-slate-300">
                DXY: <strong>{decision.macroCorrelations.dxyPrice > 0 ? `$${decision.macroCorrelations.dxyPrice}` : 'Sync...'}</strong>
              </span>
              <span className="text-cyan-300 font-bold">
                Silver: {decision.macroCorrelations.silverPrice > 0 ? `$${decision.macroCorrelations.silverPrice}` : 'Sync...'}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {decision.macroCorrelations.dxyCorrelationLabel}
            </div>
          </div>

        {/* 200 H1 Candles Trend (EMA200 & SMA200) */}
        {(() => {
          const statusUpper = decision.movingAverages200H.trendStatus.toUpperCase();
          const isBearishTrend = statusUpper.includes('BAISSIER') || statusUpper.includes('BEARISH');
          const isBullishTrend = statusUpper.includes('HAUSSIER') || statusUpper.includes('BULLISH');
          const trendColorClass = isBearishTrend
            ? 'text-rose-400'
            : isBullishTrend
            ? 'text-emerald-400'
            : 'text-amber-400';

          return (
            <div className="space-y-1 lg:border-l lg:border-slate-800 lg:pl-3">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                {isBearishTrend ? (
                  <TrendingDown className={`w-3.5 h-3.5 ${trendColorClass}`} />
                ) : isBullishTrend ? (
                  <TrendingUp className={`w-3.5 h-3.5 ${trendColorClass}`} />
                ) : (
                  <Activity className={`w-3.5 h-3.5 ${trendColorClass}`} />
                )}
                <span>{t('decision.trend200H', 'Tendance 200 Chandelles 1H')}</span>
              </div>
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="text-slate-300">EMA200: <strong>${decision.movingAverages200H.ema200.toFixed(2)}</strong></span>
                <span className="text-slate-300">SMA200: <strong>${decision.movingAverages200H.sma200.toFixed(2)}</strong></span>
              </div>
              <div className={`text-[10px] ${trendColorClass} font-bold font-mono`}>
                {decision.movingAverages200H.trendStatus}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Main Score & Signal Verdict Box */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
        {/* Score Dial / Bar */}
        <div className="flex flex-col items-center justify-center p-2 text-center border-b md:border-b-0 md:border-r border-slate-800">
          <div className="text-xs text-slate-400 uppercase font-semibold mb-1">
            {t('decision.globalConfluenceScore', 'Score Global Confluence')}
          </div>
          <div className="relative flex items-center justify-center my-2">
            <span className="text-4xl font-extrabold font-mono text-slate-100 tracking-tight">
              {decision.totalScore}
            </span>
            <span className="text-xs text-slate-400 font-bold ml-1">/100</span>
          </div>

          {/* Progress Bar */}
          <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full transition-all duration-500 ${
                decision.totalScore >= 60
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  : decision.totalScore <= 40
                  ? 'bg-gradient-to-r from-rose-600 to-rose-400'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${decision.totalScore}%` }}
            />
          </div>
          <span className="text-[11px] text-slate-400 font-mono mt-1">
            {t('decision.conviction', 'Conviction :')} <strong className="text-slate-200">{decision.confidence}%</strong>
          </span>
        </div>

        {/* Signal Verdict */}
        <div className="flex flex-col justify-center items-center md:items-start p-2 space-y-2">
          <div className="text-xs text-slate-400 uppercase font-semibold">
            {t('decision.algoRecommendation', 'Recommandation Algorithmique')}
          </div>
          <div
            className={`px-4 py-2 rounded-lg border text-base font-extrabold tracking-wide uppercase inline-flex items-center gap-2 ${getBadgeStyle()}`}
          >
            {decision.signalLabel}
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {decision.summaryText}
          </p>

          {/* Dynamic ATR(14) Entry / SL / TP suggestion */}
          {decision.algorithmicRecommendation.targetEntry > 0 && decision.algorithmicRecommendation.stopLossSuggest > 0 && (
            <div className="w-full grid grid-cols-3 gap-1.5 pt-1 font-mono text-[11px]">
              <div className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1.5 text-center">
                <div className="text-[10px] text-slate-400 uppercase">{language === 'fr' ? 'Entrée' : 'Entry'}</div>
                <div className="text-slate-100 font-bold tabular-nums">
                  {decision.algorithmicRecommendation.targetEntry.toFixed(asset.decimals ?? 2)}
                </div>
              </div>
              <div className="bg-rose-500/10 border border-rose-500/25 rounded-lg px-2 py-1.5 text-center">
                <div className="text-[10px] text-rose-300 uppercase">SL (1.5×ATR)</div>
                <div className="text-rose-400 font-bold tabular-nums">
                  {decision.algorithmicRecommendation.stopLossSuggest.toFixed(asset.decimals ?? 2)}
                </div>
              </div>
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2 py-1.5 text-center">
                <div className="text-[10px] text-emerald-300 uppercase">TP (3×ATR)</div>
                <div className="text-emerald-400 font-bold tabular-nums">
                  {decision.algorithmicRecommendation.takeProfitSuggest.toFixed(asset.decimals ?? 2)}
                </div>
              </div>
            </div>
          )}

          {/* Quick tools action bar */}
          {(onOpenLotCalc || onOpenAiCopilot || onOpenPriceAlerts) && (
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1.5 w-full">
              {onOpenLotCalc && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenLotCalc({
                      entry: decision.algorithmicRecommendation.targetEntry,
                      sl: decision.algorithmicRecommendation.stopLossSuggest,
                      tp: decision.algorithmicRecommendation.takeProfitSuggest,
                      direction: decision.totalScore >= 50 ? 'BUY' : 'SELL',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{language === 'fr' ? 'Calculer Lot / Risque' : 'Lot / Risk Calc'}</span>
                </button>
              )}
              {onOpenAiCopilot && (
                <button
                  type="button"
                  onClick={onOpenAiCopilot}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-200 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                  <span>{language === 'fr' ? 'Analyse IA' : 'AI Analysis'}</span>
                </button>
              )}
              {onOpenPriceAlerts && (
                <button
                  type="button"
                  onClick={onOpenPriceAlerts}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-amber-200 text-[11px] font-semibold transition-colors cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-300" />
                  <span>
                    {language === 'fr' ? 'Alertes prix' : 'Price alerts'}
                    {activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1 border-b border-slate-800 pb-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('checklist')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'checklist'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>{t('decision.tabChecklist', 'Checklist')} ({decision.checklist.filter((i) => i.status === 'VALIDE').length}/{decision.checklist.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('sessions')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'sessions'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          <span>{t('decision.tabSessions', 'Séances & Volatilité (NY, London, Tokyo, Sydney)')}</span>
        </button>

        <button
          onClick={() => setActiveTab('geo_oil')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'geo_oil'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <Flame className="w-3.5 h-3.5 text-amber-400" />
          <span>{t('decision.tabGeoOil', 'Géopolitique, Pétrole & Banques Centrales')}</span>
        </button>

        <button
          onClick={() => setActiveTab('counter_intuitive')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'counter_intuitive'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <Zap className="w-3.5 h-3.5 text-cyan-400" />
          <span>{t('decision.tabCounterIntuitive', 'Réactions Contre-Intuitives')}</span>
        </button>

        <button
          onClick={() => setActiveTab('sentiment')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'sentiment'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <PieChart className="w-3.5 h-3.5" />
          <span>{t('decision.tabSentiment', 'Indice de Sentiment')}</span>
        </button>

        <button
          onClick={() => setActiveTab('calendar_fomc')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'calendar_fomc'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-750'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>{t('decision.tabCalendar', 'FED, CPI, NFP & FOMC')}</span>
        </button>
      </div>

      {/* Tab 1: Checklist Confluence */}
      {activeTab === 'checklist' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-slate-400">
            <span>{language === 'fr' ? "Filtres de confirmation validés par l'algorithme" : "Confirmation filters validated by algorithm"}</span>
            <span className="text-[11px] font-mono text-emerald-400 font-semibold">
              {language === 'fr' ? "Timing d'entrée validé sur 200 chandelles H1" : "Entry timing validated on 200 H1 candles"}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            {decision.checklist.map((item) => {
              const isValid = item.status === 'VALIDE';
              const isWarning = item.status === 'ATTENTION';

              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-lg border text-xs transition-all ${
                    isValid
                      ? 'bg-slate-950/80 border-emerald-500/30 text-slate-200'
                      : isWarning
                      ? 'bg-slate-950/80 border-amber-500/30 text-slate-300'
                      : 'bg-slate-950/80 border-rose-500/30 text-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="font-bold text-slate-100 flex items-center gap-1.5 min-w-0">
                      {isValid ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : isWarning ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      )}
                      <span>{item.title}</span>
                    </div>

                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        isValid
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : isWarning
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {language === 'en'
                        ? ({
                            Tendance: 'Trend',
                            Indicateur: 'Indicator',
                            Géopolitique: 'Geopolitics',
                            Sentiment: 'Sentiment',
                            'Calendrier Macro': 'Macro Calendar',
                            Risque: 'Risk',
                            'Niveau Clef': 'Key Level',
                          } as Record<string, string>)[item.category] || item.category
                        : item.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-normal pl-0 sm:pl-5">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab: Séances Boursières & Volatilité */}
      {activeTab === 'sessions' && (
        <MarketSessionsCard />
      )}

      {/* Tab 2: Geopolitics, Oil & Central Banks */}
      {activeTab === 'geo_oil' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Oil & Risk Premium Panel */}
            <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                <span className="text-slate-300 font-bold flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{language === 'fr' ? 'Pétrole WTI / Brent & Prime de Risque' : 'WTI / Brent Crude & Risk Premium'}</span>
                </span>
                <span className="font-mono font-bold text-amber-400 text-sm">
                  {decision.macroCorrelations.oilPrice > 0 ? `$${decision.macroCorrelations.oilPrice} / bbl` : 'Sync...'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {decision.geopoliticalFactors.length > 0
                  ? language === 'fr'
                    ? `${decision.geopoliticalFactors.length} dépêche(s) géopolitique(s) en direct (guerres, sanctions, accords) influencent la prime de risque et la demande refuge.`
                    : `${decision.geopoliticalFactors.length} live geopolitical headline(s) (wars, sanctions, deals) currently influence the risk premium and safe-haven demand.`
                  : language === 'fr'
                  ? "Aucune dépêche majeure de guerre, sanctions ou accord détectée actuellement dans le flux live. Suivi continu de la prime pétrolière WTI."
                  : "No major war, sanctions, or trade-deal headline currently detected in the live feed. Continuously tracking WTI oil risk premium."}
              </p>
            </div>

            {/* Central Bank Purchases Panel */}
            <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                <span className="text-slate-300 font-bold flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{language === 'fr' ? 'Achats des Banques Centrales' : 'Central Bank Purchases'}</span>
                </span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  {decision.macroCorrelations.centralBankGoldPurchasesTons > 0
                    ? `${decision.macroCorrelations.centralBankGoldPurchasesTons.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US')} ${language === 'fr' ? 'Tonnes/an' : 'Tons/yr'}`
                    : 'N/D'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {language === 'fr'
                  ? "Accumulation record de réserves hors-dollar par la PBOC (Chine), l'Inde et les pays des BRICS pour diversifier les réserves souveraines."
                  : "Record non-USD reserve accumulation by PBOC (China), India and BRICS nations to diversify sovereign reserves."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {decision.geopoliticalFactors.length === 0 ? (
              <div className="p-4 bg-slate-950/90 rounded-lg border border-slate-800 text-xs text-slate-400 leading-relaxed">
                {language === 'fr'
                  ? "Aucune dépêche géopolitique majeure (guerre, frappes, sanctions, accord commercial ou trêve) n'est détectée dans le flux live actuel. Le pilier Géopolitique reste neutre (50/100)."
                  : "No major geopolitical headline (war, strikes, sanctions, trade deal, or ceasefire) is currently detected in the live feed. The Geopolitics pillar remains neutral (50/100)."}
              </div>
            ) : (
              decision.geopoliticalFactors.map((factor) => (
                <div
                  key={factor.id}
                  className="p-3.5 bg-slate-950/90 rounded-lg border border-slate-800 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-100 text-xs flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                      {factor.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-400 px-2 py-0.5 bg-slate-900 border border-slate-800 rounded">
                        {factor.region}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                          factor.impact === 'HAUSSIER'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : factor.impact === 'BAISSIER'
                            ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {factor.impact === 'HAUSSIER' ? (language === 'fr' ? 'HAUSSIER' : 'BULLISH') : factor.impact === 'BAISSIER' ? (language === 'fr' ? 'BAISSIER' : 'BEARISH') : factor.impact} ({factor.severity})
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {factor.description}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Counter-Intuitive Market Reactions */}
      {activeTab === 'counter_intuitive' && (
        <div className="space-y-3">
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-300 font-bold flex items-center gap-2">
              <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{language === 'fr' ? 'Analyse des Réactions Contre-Intuitives aux Annonces :' : 'Counter-Intuitive Market Reactions Analysis:'}</span>
            </span>
            <span className="text-cyan-400 font-mono font-bold">{language === 'fr' ? 'Détection "Sell the news" & Short Squeeze' : 'Detection "Sell the news" & Short Squeeze'}</span>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {decision.macroCorrelations.counterIntuitiveReactions.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-slate-950/90 rounded-lg border border-slate-800 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-100 text-xs flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    {item.eventName}
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 rounded">
                    {item.marketResponse}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Indice de Sentiment & OrderFlow */}
      {activeTab === 'sentiment' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Fear & Greed Index */}
            <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                <span className="text-slate-400 font-semibold flex items-center gap-1.5">
                  <span>{language === 'fr' ? 'Fear & Greed Index (Sentiment)' : 'Fear & Greed Index (Sentiment)'}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                      decision.marketSentiment.fearGreedSource === 'live'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {decision.marketSentiment.fearGreedSource === 'live'
                      ? 'LIVE'
                      : language === 'fr'
                      ? 'ESTIMÉ'
                      : 'EST.'}
                  </span>
                </span>
                <span
                  className={`font-mono font-bold text-sm ${
                    decision.marketSentiment.fearGreedIndex >= 55
                      ? 'text-emerald-400'
                      : decision.marketSentiment.fearGreedIndex <= 45
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  }`}
                >
                  {decision.marketSentiment.fearGreedIndex} / 100
                </span>
              </div>
              <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${decision.marketSentiment.fearGreedIndex}%` }}
                />
              </div>
              <p className="text-xs text-slate-300 font-medium text-center">
                {decision.marketSentiment.fearGreedLabel}
                {decision.marketSentiment.fearGreedSourceName
                  ? ` · ${decision.marketSentiment.fearGreedSourceName}`
                  : ''}
              </p>
            </div>

            {/* Long / Short Ratio */}
            {(() => {
              const ratio = Math.max(0.05, decision.marketSentiment.longShortRatio || 1);
              const longPct = Math.round((ratio / (1 + ratio)) * 100);
              const shortPct = 100 - longPct;
              return (
                <div className="p-3.5 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span className="text-slate-400 font-semibold">{language === 'fr' ? 'Ratio Long / Short Retail' : 'Retail Long / Short Ratio'}</span>
                    <span className="font-mono font-bold text-cyan-400 text-sm">
                      {ratio.toFixed(2)} : 1
                    </span>
                  </div>
                  <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${longPct}%` }}
                    />
                    <div
                      className="h-full bg-rose-500 transition-all duration-500"
                      style={{ width: `${shortPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span className="text-emerald-400 font-semibold">
                      {language === 'fr' ? `Acheteurs (Long): ${longPct}%` : `Buyers (Long): ${longPct}%`}
                    </span>
                    <span className="text-rose-400 font-semibold">
                      {language === 'fr' ? `Vendeurs (Short): ${shortPct}%` : `Sellers (Short): ${shortPct}%`}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs space-y-2">
            <div className="font-bold text-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span>{language === 'fr' ? 'Positionnement des Flux Institutionnels :' : 'Institutional Flow Positioning:'}</span>
              <span
                className={`font-mono font-bold uppercase ${
                  decision.marketSentiment.institutionalBias === 'BULLISH'
                    ? 'text-emerald-400'
                    : decision.marketSentiment.institutionalBias === 'BEARISH'
                    ? 'text-rose-400'
                    : 'text-amber-400'
                }`}
              >
                {decision.marketSentiment.institutionalBias === 'BULLISH'
                  ? language === 'fr'
                    ? 'ACCUMULATION (HAUSSIER)'
                    : 'ACCUMULATION (BULLISH)'
                  : decision.marketSentiment.institutionalBias === 'BEARISH'
                  ? language === 'fr'
                    ? 'DISTRIBUTION (BAISSIER)'
                    : 'DISTRIBUTION (BEARISH)'
                  : language === 'fr'
                  ? 'NEUTRE'
                  : 'NEUTRAL'}
              </span>
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              {decision.marketSentiment.institutionalBias === 'BULLISH'
                ? language === 'fr'
                  ? 'La structure technique indique un soutien acheteur dominant sur les replis.'
                  : 'Technical structure indicates dominant buy-side support on pullbacks.'
                : decision.marketSentiment.institutionalBias === 'BEARISH'
                ? language === 'fr'
                  ? 'La pression vendeuse reste dominante sous les moyennes mobiles clés.'
                  : 'Selling pressure remains dominant below key moving averages.'
                : language === 'fr'
                ? 'Flux équilibrés sans biais directionnel marqué à court terme.'
                : 'Balanced flows with no strong directional bias in the short term.'}
            </p>
          </div>
        </div>
      )}

      {/* Tab 5: FED, CPI, NFP & FOMC Calendar */}
      {activeTab === 'calendar_fomc' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
            <div className="flex items-center gap-1.5 font-mono text-cyan-300">
              <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>{language === 'fr' ? "Heure locale de l'appareil" : 'Device local time'}</span>
            </div>
            <span className="text-[11px] font-mono text-emerald-400 font-semibold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {language === 'fr' ? 'Dates & Heures Locales' : 'Local Dates & Times'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {decision.economicEvents.length === 0 ? (
              <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-lg text-center text-xs text-slate-400">
                {language === 'fr' ? 'Synchronisation du calendrier macro Forex Factory en cours...' : 'Syncing live Forex Factory calendar...'}
              </div>
            ) : decision.economicEvents.map((evt) => {
              let displayDate = evt.date || '';
              let displayTime = evt.time;

              if (evt.rawDate && evt.rawTimeUtc) {
                const formatted = formatWithTimezone(evt.rawDate, evt.rawTimeUtc, utcOffsetHours, language === 'en' ? 'en' : 'fr');
                displayDate = formatted.formattedDate;
                displayTime = formatted.formattedTime;
              }

              return (
                <div
                  key={evt.id}
                  className="p-3.5 bg-slate-950/90 rounded-lg border border-slate-800 flex flex-col md:flex-row md:items-center justify-between text-xs gap-3 hover:border-slate-700 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {/* Date & Time Badges */}
                    <div className="flex flex-wrap sm:flex-col gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5 font-mono text-cyan-400 font-bold bg-cyan-950/40 px-2.5 py-1 rounded border border-cyan-800/40 text-[11px]">
                        <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>{displayDate}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-emerald-400 font-bold bg-slate-900 px-2.5 py-1 rounded border border-slate-800 text-[11px]">
                        <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{displayTime}</span>
                      </div>
                    </div>

                    {/* Event details */}
                    <div className="space-y-1">
                      <div className="font-bold text-slate-100 text-sm flex items-center gap-2 flex-wrap">
                        <span>{evt.country}</span>
                        <span className="text-slate-200">{evt.event}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono flex items-center gap-3 flex-wrap">
                        <span>{language === 'fr' ? 'Prévision:' : 'Forecast:'} <strong className="text-slate-300">{evt.forecast}</strong></span>
                        <span>{language === 'fr' ? 'Actuel:' : 'Actual:'} <strong className="text-emerald-400">{evt.actual}</strong></span>
                        <span>{language === 'fr' ? 'Précédent:' : 'Previous:'} <strong className="text-slate-400">{evt.previous}</strong></span>
                      </div>
                    </div>
                  </div>

                  {/* Bias & Impact */}
                  <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                    <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded font-semibold">
                      {language === 'fr' ? 'Impact' : 'Impact'} {evt.impact}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded border uppercase ${
                        evt.bias === 'HAUSSIER'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : evt.bias === 'BAISSIER'
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {evt.bias === 'HAUSSIER' ? (language === 'fr' ? 'HAUSSIER' : 'BULLISH') : evt.bias === 'BAISSIER' ? (language === 'fr' ? 'BAISSIER' : 'BEARISH') : evt.bias}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

