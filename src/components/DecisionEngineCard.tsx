import React, { useState, useEffect } from 'react';
import {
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
  ExternalLink,
} from 'lucide-react';
import { MarketDecisionScore, Asset, Candle } from '../types';
import { formatWithTimezone } from '../utils/timezone';
import { MarketSessionsCard } from './MarketSessionsCard';
import { useLanguage } from '../context/LanguageContext';
import { CountryFlag } from './CountryFlag';

interface DecisionEngineCardProps {
  decision: MarketDecisionScore;
  asset: Asset;
  candles: Candle[];
  onRefresh?: () => void;
}

export const DecisionEngineCard: React.FC<DecisionEngineCardProps> = ({
  decision,
  asset,
  candles,
  onRefresh,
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  // Reflect the actual time of the latest market/confluence data update (not a fake wall clock)
  const latestCandleTime = candles.length > 0 ? candles[candles.length - 1].time : 0;
  useEffect(() => {
    setLastSyncTime(formatNowTime());
  }, [asset.symbol, asset.price, latestCandleTime, decision.totalScore]);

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
    if (score >= 60) return 'text-emerald-400';
    if (score <= 40) return 'text-rose-400';
    return 'text-amber-400';
  };

  return (
    <div className="bg-slate-900 rounded-2xl p-4 sm:p-6 space-y-5 border border-slate-800 relative z-0">
      {/* Header with Active Asset Context & Refresh Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-slate-100 tracking-tight whitespace-nowrap">
            Confluence
          </h2>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="font-mono text-sm font-semibold text-cyan-400 truncate">
            {asset.symbol}
          </span>
        </div>

      </div>

      {/* Primary Score & Signal Verdict Row (Headline First) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pb-5 border-b border-slate-800">
        <div className="md:col-span-5 flex flex-col gap-2">
          <div className="text-xs text-slate-400 font-medium">
            {t('decision.globalConfluenceScore', 'Score global Confluence')}
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl font-extrabold font-mono text-slate-100 tracking-tight tabular-nums">
              {decision.totalScore}
            </span>
            <span className="text-sm text-slate-500 font-mono tabular-nums">/100</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {t('decision.conviction', 'Conviction')} <strong className="text-slate-200">{decision.confidence}%</strong>
            </span>
          </div>
          {/* Clean Slim Progress Bar */}
          <div className="w-full max-w-sm bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                decision.totalScore >= 60
                  ? 'bg-emerald-500'
                  : decision.totalScore <= 40
                  ? 'bg-rose-500'
                  : 'bg-amber-400'
              }`}
              style={{ width: `${decision.totalScore}%` }}
            />
          </div>
        </div>

        <div className="md:col-span-3 flex flex-col gap-1.5 md:border-l md:border-slate-800 md:pl-5">
          <div className="text-xs text-slate-400 font-medium">
            {t('decision.algoRecommendation', 'Signal algorithmique')}
          </div>
          <div
            className={`px-3.5 py-1.5 rounded-lg border text-sm font-bold tracking-wide uppercase inline-flex items-center self-start whitespace-nowrap ${getBadgeStyle()}`}
          >
            {decision.signalLabel}
          </div>
        </div>

        {/* 4 Pillars Compact Metrics Grid */}
        <div className="md:col-span-4 grid grid-cols-2 gap-x-4 gap-y-3 md:border-l md:border-slate-800 md:pl-5">
          <div
            className="min-w-0 cursor-help"
            title={
              language === 'fr'
                ? 'Poids 35 % : tendance EMA, momentum RSI/Stochastique, supports/résistances et volume sur la période affichée.'
                : '35% weight: EMA trend, RSI/Stochastic momentum, support/resistance and volume on the active timeframe.'
            }
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <TrendingUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{t('decision.pillarTechnical', 'Technique (35%)')}</span>
            </div>
            <div className={`text-lg font-bold font-mono tabular-nums ${getPillarColor(decision.technicalScore)}`}>
              {decision.technicalScore}<span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>

          <div
            className="min-w-0 cursor-help"
            title={
              language === 'fr'
                ? 'Poids 25 % : flux d’actualités géopolitiques, énergie/pétrole et risques systémiques impactant cet actif.'
                : '25% weight: geopolitical headlines, oil/energy shocks and systemic risks affecting this asset.'
            }
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{t('decision.pillarGeo', 'Géopolitique (25%)')}</span>
            </div>
            <div className={`text-lg font-bold font-mono tabular-nums ${getPillarColor(decision.geopoliticalScore)}`}>
              {decision.geopoliticalScore}<span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>

          <div
            className="min-w-0 cursor-help"
            title={
              language === 'fr'
                ? 'Poids 20 % : indice Fear & Greed en direct et biais des actualités récentes (haussier/baissier).'
                : '20% weight: live Fear & Greed index and recent news sentiment bias.'
            }
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <PieChart className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{t('decision.pillarSentiment', 'Sentiment (20%)')}</span>
            </div>
            <div className={`text-lg font-bold font-mono tabular-nums ${getPillarColor(decision.sentimentScore)}`}>
              {decision.sentimentScore}<span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>

          <div
            className="min-w-0 cursor-help"
            title={
              language === 'fr'
                ? 'Poids 20 % : impact et proximité des annonces macroéconomiques majeures (CPI, NFP, Fed, BCE).'
                : '20% weight: impact and proximity of major macroeconomic releases (CPI, NFP, Fed, ECB).'
            }
          >
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
              <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{t('decision.pillarMacro', 'Macro (20%)')}</span>
            </div>
            <div className={`text-lg font-bold font-mono tabular-nums ${getPillarColor(decision.macroCalendarScore)}`}>
              {decision.macroCalendarScore}<span className="text-xs font-normal text-slate-500">/100</span>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Underline Sub-Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('checklist')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'checklist'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Target className={`w-3.5 h-3.5 ${activeTab === 'checklist' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabChecklist', 'Checklist')} ({decision.checklist.filter((i) => i.status === 'VALIDE').length}/{decision.checklist.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('sessions')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'sessions'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Globe className={`w-3.5 h-3.5 ${activeTab === 'sessions' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabSessions', 'Séances & Volatilité')}</span>
        </button>

        <button
          onClick={() => setActiveTab('geo_oil')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'geo_oil'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Flame className={`w-3.5 h-3.5 ${activeTab === 'geo_oil' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabGeoOil', 'Géopolitique & Pétrole')}</span>
        </button>

        <button
          onClick={() => setActiveTab('counter_intuitive')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'counter_intuitive'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Zap className={`w-3.5 h-3.5 ${activeTab === 'counter_intuitive' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabCounterIntuitive', 'Réactions Contre-Intuitives')}</span>
        </button>

        <button
          onClick={() => setActiveTab('sentiment')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'sentiment'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <PieChart className={`w-3.5 h-3.5 ${activeTab === 'sentiment' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabSentiment', 'Sentiment')}</span>
        </button>

        <button
          onClick={() => setActiveTab('calendar_fomc')}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
            activeTab === 'calendar_fomc'
              ? 'text-slate-100 font-semibold border-cyan-400'
              : 'text-slate-400 border-transparent hover:text-slate-200 hover:border-slate-700'
          }`}
        >
          <Calendar className={`w-3.5 h-3.5 ${activeTab === 'calendar_fomc' ? 'text-cyan-400' : 'text-slate-500'}`} />
          <span>{t('decision.tabCalendar', 'FED, CPI & FOMC')}</span>
        </button>
      </div>

      {/* Tab 1: Checklist Confluence */}
      {activeTab === 'checklist' && (
        <div className="space-y-3">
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
              decision.geopoliticalFactors.map((factor) => {
                const safeUrl =
                  factor.url && /^https?:\/\//i.test(factor.url.trim())
                    ? factor.url.trim()
                    : undefined;
                const cardContent = (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-100 text-xs flex items-center gap-2 group-hover:text-cyan-300 transition-colors">
                        <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                        <span>{factor.title}</span>
                        {safeUrl && (
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-cyan-400 shrink-0 transition-colors" />
                        )}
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
                  </>
                );

                return safeUrl ? (
                  <a
                    key={factor.id}
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={language === 'fr' ? "Lire l'article complet" : 'Read full article'}
                    className="group block p-3.5 bg-slate-950/90 hover:bg-slate-900 rounded-lg border border-slate-800 hover:border-cyan-500/50 space-y-1.5 transition-colors cursor-pointer"
                  >
                    {cardContent}
                  </a>
                ) : (
                  <div
                    key={factor.id}
                    className="p-3.5 bg-slate-950/90 rounded-lg border border-slate-800 space-y-1.5"
                  >
                    {cardContent}
                  </div>
                );
              })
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
            {(() => {
              const upcomingEvents = decision.economicEvents
                .map((evt) => {
                  let displayDate = evt.date || '';
                  let displayTime = evt.time;
                  let isToday = false;
                  let eventUtcMs: number | null = null;

                  if (evt.rawDate && evt.rawTimeUtc) {
                    const formatted = formatWithTimezone(evt.rawDate, evt.rawTimeUtc, utcOffsetHours, language === 'en' ? 'en' : 'fr');
                    displayDate = formatted.formattedDate;
                    displayTime = formatted.formattedTime;
                    isToday = formatted.isToday;
                    eventUtcMs = formatted.utcTimestampMs;
                  }

                  const actualVal = (evt.actual || '').trim();
                  const hasActual = actualVal !== '' && actualVal !== '-';
                  const isPast = hasActual || (eventUtcMs !== null && eventUtcMs < nowMs);

                  return { evt, displayDate, displayTime, isToday, eventUtcMs, isPast };
                })
                .filter((item) => !item.isPast)
                .sort((a, b) => (a.eventUtcMs ?? Infinity) - (b.eventUtcMs ?? Infinity));

              if (upcomingEvents.length === 0) {
                return (
                  <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-lg text-center text-xs text-slate-400">
                    {language === 'fr'
                      ? 'Aucune annonce macro à venir ne correspond à vos devises favorites ni à vos filtres Macro.'
                      : 'No upcoming macro events match your favorited currencies or Macro filters.'}
                  </div>
                );
              }

              return upcomingEvents.map(({ evt, displayDate, displayTime, isToday }) => {
                const isHighImpact = evt.impact === 'FORT';
                const cardStyle = isHighImpact
                  ? `bg-rose-500/15 border-rose-500/40 hover:bg-rose-500/20 hover:border-rose-400/60${isToday ? ' border-l-4 border-l-emerald-400' : ''}`
                  : isToday
                  ? 'bg-emerald-500/15 border-emerald-500/40 hover:bg-emerald-500/20 hover:border-emerald-400/60'
                  : 'bg-slate-950/90 border-slate-800 hover:border-slate-700';

                return (
                  <div
                    key={evt.id}
                    className={`p-3.5 rounded-lg border flex flex-col md:flex-row md:items-center justify-between text-xs gap-3 transition-colors ${cardStyle}`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      {/* Date & Time Badges */}
                      <div className="flex flex-wrap sm:flex-col gap-1.5 shrink-0">
                        <div
                          className={`flex items-center gap-1.5 font-mono font-bold px-2.5 py-1 rounded border text-[11px] ${
                            isToday
                              ? 'text-emerald-300 bg-emerald-950/60 border-emerald-500/40'
                              : isHighImpact
                              ? 'text-rose-200 bg-rose-950/50 border-rose-500/40'
                              : 'text-cyan-400 bg-cyan-950/40 border-cyan-800/40'
                          }`}
                        >
                          <Calendar className={`w-3.5 h-3.5 shrink-0 ${isToday ? 'text-emerald-300' : isHighImpact ? 'text-rose-300' : 'text-cyan-400'}`} />
                          <span>{displayDate}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 font-mono font-bold px-2.5 py-1 rounded border text-[11px] ${
                            isToday
                              ? 'text-emerald-300 bg-emerald-950/60 border-emerald-500/40'
                              : isHighImpact
                              ? 'text-rose-200 bg-rose-950/50 border-rose-500/40'
                              : 'text-emerald-400 bg-slate-900 border-slate-800'
                          }`}
                        >
                          <Clock className={`w-3.5 h-3.5 shrink-0 ${isToday ? 'text-emerald-300' : isHighImpact ? 'text-rose-300' : 'text-emerald-400'}`} />
                          <span>{displayTime}</span>
                        </div>
                      </div>

                      {/* Event details */}
                      <div className="space-y-1">
                        <div className="font-bold text-slate-100 text-sm flex items-center gap-2 flex-wrap">
                          <CountryFlag code={evt.currency || evt.country} />
                          <span className="text-slate-100">{evt.event}</span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono flex items-center gap-3 flex-wrap">
                          <span>{language === 'fr' ? 'Prévision:' : 'Forecast:'} <strong className="text-slate-200">{evt.forecast}</strong></span>
                          <span>{language === 'fr' ? 'Actuel:' : 'Actual:'} <strong className="text-emerald-400">{evt.actual}</strong></span>
                          <span>{language === 'fr' ? 'Précédent:' : 'Previous:'} <strong className="text-slate-300">{evt.previous}</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Bias & Impact */}
                    <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                      <span
                        className={`text-[10px] font-mono border px-2 py-0.5 rounded font-semibold ${
                          isHighImpact
                            ? 'text-rose-300 bg-rose-500/20 border-rose-500/40'
                            : 'text-amber-400 bg-amber-500/10 border-amber-500/30'
                        }`}
                      >
                        {language === 'fr' ? 'Impact' : 'Impact'} {evt.impact}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded border uppercase ${
                          evt.bias === 'HAUSSIER'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : evt.bias === 'BAISSIER'
                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                            : 'bg-slate-800/80 text-slate-200 border-slate-700'
                        }`}
                      >
                        {evt.bias === 'HAUSSIER' ? (language === 'fr' ? 'HAUSSIER' : 'BULLISH') : evt.bias === 'BAISSIER' ? (language === 'fr' ? 'BAISSIER' : 'BEARISH') : evt.bias}
                      </span>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

