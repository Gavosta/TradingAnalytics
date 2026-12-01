import React, { useState, useEffect } from 'react';
import {
  Clock,
  Globe,
  Flame,
  Zap,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Play,
  ArrowRight,
  SlidersHorizontal,
  ChevronRight,
  Activity,
  Layers,
  Sparkles,
  Info
} from 'lucide-react';
import { TIMEZONE_OPTIONS } from '../utils/timezone';
import { useLanguage, Language } from '../context/LanguageContext';

interface MarketSessionsCardProps {
  utcOffsetHours?: number;
  onChangeUtcOffsetHours?: (offset: number) => void;
}

export interface TradingSession {
  id: 'sydney' | 'tokyo' | 'london' | 'newyork';
  name: string;
  city: string;
  countryFlag: string;
  regionLabel: string;
  startUtc: number; // e.g. 22 for Sydney
  endUtc: number; // e.g. 7 for Sydney
  localTimeZoneLabel: string;
  keyExchanges: string[];
  mainAssets: string[];
  description: string;
  volatilityRating: string;
  colorTheme: {
    border: string;
    bgGlow: string;
    badgeBg: string;
    badgeText: string;
    barColor: string;
  };
}

export interface SessionOverlap {
  id: string;
  name: string;
  subtitle: string;
  startUtc: number;
  endUtc: number;
  volatilityScore: number; // 1-10
  volatilityLabel: string;
  bestAssets: string[];
  impactSummary: string;
  recommendation: string;
}

export const getTradingSessions = (lang: Language): TradingSession[] => [
  {
    id: 'sydney',
    name: lang === 'fr' ? 'Sydney / Pacifique' : 'Sydney / Pacific',
    city: lang === 'fr' ? 'Sydney (Australie)' : 'Sydney (Australia)',
    countryFlag: '🇦🇺',
    regionLabel: lang === 'fr' ? 'Session Pacifique' : 'Pacific Session',
    startUtc: 22, // 22:00 UTC
    endUtc: 7, // 07:00 UTC
    localTimeZoneLabel: 'AEST (UTC+10)',
    keyExchanges: ['ASX (Sydney)', 'NZX (Wellington)'],
    mainAssets: ['AUD/USD', 'NZD/USD', 'AUD/JPY', 'ASX 200'],
    description: lang === 'fr'
      ? 'Ouverture du jour de trading mondial. Volume calme, idéal pour les paires AUD/NZD et la détection de ranges.'
      : 'Global trading day kickoff. Moderate volume, ideal for AUD/NZD pairs and range setups.',
    volatilityRating: lang === 'fr' ? 'Modérée' : 'Moderate',
    colorTheme: {
      border: 'border-cyan-500/30',
      bgGlow: 'from-cyan-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-cyan-500/10 border-cyan-500/30',
      badgeText: 'text-cyan-300',
      barColor: 'from-cyan-500 to-blue-500',
    },
  },
  {
    id: 'tokyo',
    name: lang === 'fr' ? 'Tokyo / Asie' : 'Tokyo / Asia',
    city: lang === 'fr' ? 'Tokyo (Japon) & HK' : 'Tokyo (Japan) & HK',
    countryFlag: '🇯🇵',
    regionLabel: lang === 'fr' ? 'Session Asiatique' : 'Asian Session',
    startUtc: 0, // 00:00 UTC
    endUtc: 9, // 09:00 UTC
    localTimeZoneLabel: 'JST (UTC+9)',
    keyExchanges: ['TSE (Tokyo)', 'HKEX (Hong Kong)', 'SGX (Singapour)'],
    mainAssets: ['USD/JPY', 'EUR/JPY', 'AUD/USD', 'Nikkei 225', 'Or (XAU)'],
    description: lang === 'fr'
      ? 'Liquidité asiatique. Mouvements dictés par les annonces de la Banque du Japon (BOJ), la Chine et les matières premières.'
      : 'Asian liquidity pool. Driven by Bank of Japan (BOJ) policy, China economic data, and commodities.',
    volatilityRating: lang === 'fr' ? 'Moyenne' : 'Medium',
    colorTheme: {
      border: 'border-purple-500/30',
      bgGlow: 'from-purple-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-purple-500/10 border-purple-500/30',
      badgeText: 'text-purple-300',
      barColor: 'from-purple-500 to-pink-500',
    },
  },
  {
    id: 'london',
    name: lang === 'fr' ? 'Londres / Europe' : 'London / Europe',
    city: lang === 'fr' ? 'Londres (Royaume-Uni)' : 'London (United Kingdom)',
    countryFlag: '🇬🇧',
    regionLabel: lang === 'fr' ? 'Session Européenne' : 'European Session',
    startUtc: 7, // 07:00 UTC
    endUtc: 16, // 16:00 UTC
    localTimeZoneLabel: 'BST/GMT (UTC+1)',
    keyExchanges: ['LSE (Londres)', 'Frankfurt (DAX)', 'Euronext Paris'],
    mainAssets: ['EUR/USD', 'GBP/USD', 'XAU/USD (Or)', 'DAX 40', 'FTSE 100'],
    description: lang === 'fr'
      ? 'Premier grand pic de volume de la journée. Établissement des grandes tendances de fond et cassures majeures.'
      : 'First major daily volume surge. Establishes primary market trends and major breakouts.',
    volatilityRating: lang === 'fr' ? 'Élevée' : 'High',
    colorTheme: {
      border: 'border-amber-500/30',
      bgGlow: 'from-amber-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-amber-500/10 border-amber-500/30',
      badgeText: 'text-amber-300',
      barColor: 'from-amber-500 to-orange-500',
    },
  },
  {
    id: 'newyork',
    name: lang === 'fr' ? 'New York / Wall Street' : 'New York / Wall Street',
    city: lang === 'fr' ? 'New York (États-Unis)' : 'New York (United States)',
    countryFlag: '🇺🇸',
    regionLabel: lang === 'fr' ? 'Session Américaine' : 'US Session',
    startUtc: 13, // 13:00 UTC
    endUtc: 22, // 22:00 UTC
    localTimeZoneLabel: 'EDT (UTC-4)',
    keyExchanges: ['NYSE', 'NASDAQ', 'CME Group (Chicago)'],
    mainAssets: ['S&P 500', 'Nasdaq 100', 'EUR/USD', 'WTI Crude', 'Or (XAU)'],
    description: lang === 'fr'
      ? 'Volume maximal quotidien. Cloche de Wall Street, rapports FED/CPI/NFP et réaction institutionnelle des grands fonds.'
      : 'Highest global volume. Wall Street opening bell, FED/CPI/NFP releases, and institutional capital shifts.',
    volatilityRating: lang === 'fr' ? 'Élevée' : 'High',
    colorTheme: {
      border: 'border-emerald-500/30',
      bgGlow: 'from-emerald-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-emerald-500/10 border-emerald-500/30',
      badgeText: 'text-emerald-300',
      barColor: 'from-emerald-500 to-teal-400',
    },
  },
];

export const getSessionOverlaps = (lang: Language): SessionOverlap[] => [
  {
    id: 'london_ny',
    name: lang === 'fr' ? 'Chevauchement Londres + New York' : 'London + New York Overlap',
    subtitle: lang === 'fr' ? 'Créneau d\'Or de Liquidité & Volatilité Mondiale' : 'Golden Window of Global Liquidity & Volatility',
    startUtc: 13, // 13:00 UTC
    endUtc: 16, // 16:00 UTC
    volatilityScore: 10,
    volatilityLabel: lang === 'fr' ? 'EXTRÊME 🔥🔥🔥' : 'EXTREME 🔥🔥🔥',
    bestAssets: ['XAU/USD (Gold)', 'EUR/USD', 'GBP/USD', 'S&P 500', 'Nasdaq 100', 'WTI Crude'],
    impactSummary: lang === 'fr'
      ? 'Plus de 70% des transactions mondiales sont exécutées durant cette fenêtre de 3 heures. Impulsions et breakouts maximaux.'
      : 'Over 70% of global trades execute in this 3-hour window. Maximum market momentum and breakouts.',
    recommendation: lang === 'fr'
      ? 'Idéal pour le Day Trading & Scalping. Les spreads sont au plus bas et la liquidité institutionnelle est à son sommet.'
      : 'Ideal for Day Trading & Scalping. Tightest spreads and peak institutional volume.',
  },
  {
    id: 'ny_opening_bell',
    name: lang === 'fr' ? 'Cloche d\'Ouverture Wall Street (NYSE)' : 'Wall Street Opening Bell (NYSE)',
    subtitle: lang === 'fr' ? 'Injection d\'Ordres Algorithmiques US' : 'US Algorithmic Order Flow Surge',
    startUtc: 13.5, // 13:30 UTC
    endUtc: 15, // 15:00 UTC
    volatilityScore: 9,
    volatilityLabel: lang === 'fr' ? 'TRÈS FORTE 🔥🔥' : 'VERY HIGH 🔥🔥',
    bestAssets: ['Nasdaq 100', 'S&P 500', 'Dow Jones', 'Or (XAU)', 'USD/CAD'],
    impactSummary: lang === 'fr'
      ? 'Ouverture officielle du parquet de New York à 09:30 EST. Pression violente lors des premières 90 minutes.'
      : 'Official NYSE floor bell at 09:30 EST. High order pressure in the first 90 minutes.',
    recommendation: lang === 'fr'
      ? 'Prudence sur les pièges de fausses cassures (Fakeouts) dans les 15 premières minutes, puis suivisme de tendance fort.'
      : 'Watch out for fakeouts in the first 15 minutes, followed by strong directional momentum.',
  },
  {
    id: 'tokyo_london',
    name: lang === 'fr' ? 'Chevauchement Asie + Londres' : 'Asia + London Overlap',
    subtitle: lang === 'fr' ? 'Transition & Cassure des Ranges Asiatiques' : 'Transition & Asian Range Breakouts',
    startUtc: 7, // 07:00 UTC
    endUtc: 9, // 09:00 UTC
    volatilityScore: 8,
    volatilityLabel: lang === 'fr' ? 'FORTE ⚡' : 'HIGH ⚡',
    bestAssets: ['GBP/JPY', 'EUR/JPY', 'AUD/USD', 'Or (XAU)', 'DAX 40'],
    impactSummary: lang === 'fr'
      ? 'Passage de relais entre le marché asiatique et européen. Les traders européens cassent les hauts/bas établis la nuit.'
      : 'Handover between Asian and European markets. European traders challenge overnight high/low ranges.',
    recommendation: lang === 'fr'
      ? 'Excellente opportunité de trading de cassure (Asian Range Breakout) sur les paires en Yen et le DAX.'
      : 'Great opportunity for Asian Range Breakout strategy on Yen pairs and DAX 40.',
  },
  {
    id: 'london_fix',
    name: lang === 'fr' ? 'Fixing WM/Reuters & Clôture Londres' : 'WM/Reuters Fixing & London Close',
    subtitle: lang === 'fr' ? 'Rebalancement de Portefeuilles Institutionnels' : 'Institutional Portfolio Rebalancing',
    startUtc: 15.5, // 15:30 UTC
    endUtc: 16.5, // 16:30 UTC
    volatilityScore: 7,
    volatilityLabel: lang === 'fr' ? 'FORTE ⚡' : 'HIGH ⚡',
    bestAssets: ['EUR/USD', 'GBP/USD', 'USD/CHF', 'Or (XAU)'],
    impactSummary: lang === 'fr'
      ? 'Les banques et fonds de pension internationaux rebalancent leurs couvertures devises au fixing officiel de 16:00 UTC.'
      : 'International banks and pension funds adjust currency hedges at the official 16:00 UTC fixing.',
    recommendation: lang === 'fr'
      ? 'Mouvements d\'ajustement rapides et parfois imprévisibles sur les devises majeures.'
      : 'Fast and sometimes sharp portfolio rebalancing moves across major FX pairs.',
  },
  {
    id: 'sydney_tokyo',
    name: lang === 'fr' ? 'Chevauchement Sydney + Tokyo' : 'Sydney + Tokyo Overlap',
    subtitle: lang === 'fr' ? 'Session Pacifique-Asiatique' : 'Pacific-Asian Session',
    startUtc: 0, // 00:00 UTC
    endUtc: 6, // 06:00 UTC
    volatilityScore: 5,
    volatilityLabel: lang === 'fr' ? 'RÉGULIÈRE 🌏' : 'STEADY 🌏',
    bestAssets: ['AUD/JPY', 'NZD/JPY', 'AUD/USD', 'USD/JPY'],
    impactSummary: lang === 'fr'
      ? 'Les deux plus grands centres financiers d\'Océanie et d\'Asie opèrent simultanément.'
      : 'Oceania and Asian financial hubs open concurrently.',
    recommendation: lang === 'fr'
      ? 'Stratégies de suivi de tendance régulières sur le Yen et le Dollar Australien.'
      : 'Steady trend-following setups on Japanese Yen and Australian Dollar pairs.',
  },
];

export const MarketSessionsCard: React.FC<MarketSessionsCardProps> = ({
  utcOffsetHours = -new Date().getTimezoneOffset() / 60,
  onChangeUtcOffsetHours,
}) => {
  const { language, t } = useLanguage();
  const TRADING_SESSIONS = getTradingSessions(language);
  const SESSION_OVERLAPS = getSessionOverlaps(language);

  const [currentUtcHours, setCurrentUtcHours] = useState<number>(() => {
    const now = new Date();
    return now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  });

  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'sessions' | 'overlaps'>('all');

  // Live timer tick every second for clock precision
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      setCurrentUtcHours(now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Format decimal UTC hour (e.g. 13.5) into display HH:MM with user's selected timezone offset
  const formatHourWithOffset = (utcDecimal: number, offset: number) => {
    const targetDecimal = (utcDecimal + offset + 24) % 24;
    const hours = Math.floor(targetDecimal);
    const minutes = Math.round((targetDecimal - hours) * 60);
    const hStr = hours.toString().padStart(2, '0');
    const mStr = minutes.toString().padStart(2, '0');
    return `${hStr}:${mStr}`;
  };

  // Helper to compute session open status, elapsed %, remaining time
  const getSessionState = (session: TradingSession) => {
    const { startUtc, endUtc } = session;
    let isOpen = false;
    let duration = 0;
    let elapsed = 0;

    if (startUtc < endUtc) {
      duration = endUtc - startUtc;
      if (currentUtcHours >= startUtc && currentUtcHours < endUtc) {
        isOpen = true;
        elapsed = currentUtcHours - startUtc;
      }
    } else {
      // Spans midnight UTC (e.g. 22:00 to 07:00)
      duration = (24 - startUtc) + endUtc;
      if (currentUtcHours >= startUtc || currentUtcHours < endUtc) {
        isOpen = true;
        if (currentUtcHours >= startUtc) {
          elapsed = currentUtcHours - startUtc;
        } else {
          elapsed = (24 - startUtc) + currentUtcHours;
        }
      }
    }

    const progressPercent = isOpen ? Math.min(100, Math.max(0, (elapsed / duration) * 100)) : 0;
    const remainingHours = isOpen ? duration - elapsed : 0;

    let timeUntilOpen = 0;
    if (!isOpen) {
      if (startUtc < endUtc) {
        if (currentUtcHours < startUtc) {
          timeUntilOpen = startUtc - currentUtcHours;
        } else {
          timeUntilOpen = (24 - currentUtcHours) + startUtc;
        }
      } else {
        timeUntilOpen = startUtc - currentUtcHours;
        if (timeUntilOpen < 0) timeUntilOpen += 24;
      }
    }

    const formatRemaining = (hoursDecimal: number) => {
      const h = Math.floor(hoursDecimal);
      const m = Math.floor((hoursDecimal - h) * 60);
      if (h === 0) return `${m} min`;
      return `${h}h ${m}m`;
    };

    return {
      isOpen,
      progressPercent,
      remainingText: formatRemaining(remainingHours),
      untilOpenText: formatRemaining(timeUntilOpen),
    };
  };

  // Helper for overlap state
  const getOverlapState = (overlap: SessionOverlap) => {
    const { startUtc, endUtc } = overlap;
    let isActive = false;
    if (startUtc < endUtc) {
      isActive = currentUtcHours >= startUtc && currentUtcHours < endUtc;
    } else {
      isActive = currentUtcHours >= startUtc || currentUtcHours < endUtc;
    }
    return isActive;
  };

  // User current time formatted string
  const formatUserNowClock = () => {
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const targetDate = new Date(utcMs + utcOffsetHours * 3600000);
    const h = targetDate.getHours().toString().padStart(2, '0');
    const m = targetDate.getMinutes().toString().padStart(2, '0');
    const s = targetDate.getSeconds().toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const tzLabel = TIMEZONE_OPTIONS.find((t) => Math.abs(t.offsetHours - utcOffsetHours) < 0.1)?.label || `UTC${utcOffsetHours >= 0 ? '+' : ''}${utcOffsetHours}`;

  const activeSessionsCount = TRADING_SESSIONS.filter((s) => getSessionState(s).isOpen).length;
  const activeOverlapsCount = SESSION_OVERLAPS.filter((o) => getOverlapState(o)).length;

  return (
    <div className="glass-panel rounded-2xl p-3.5 sm:p-5 md:p-6 shadow-2xl space-y-4 sm:space-y-6 border border-slate-800/80 bg-slate-950/90 text-slate-100 relative overflow-hidden">
      {/* Decorative Light Glow */}
      <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-3.5 sm:pb-4 relative z-10">
        <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="p-2 sm:p-2.5 bg-gradient-to-tr from-cyan-600 via-teal-600 to-emerald-600 rounded-xl text-white shadow-lg shadow-emerald-500/10 shrink-0">
            <Globe className="w-5 h-5 sm:w-6 sm:h-6 animate-spin-slow" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-extrabold text-slate-100 text-base sm:text-lg md:text-xl tracking-tight">
                {t('sessions.title', 'Séances Boursières & Heures de Pointe')}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {activeSessionsCount} {t('sessions.activeSessions', 'Séance(s) Active(s)')}
              </span>
              {activeOverlapsCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/40 flex items-center gap-1 shadow-sm">
                  <Flame className="w-3.5 h-3.5 text-amber-400 animate-bounce" />
                  {t('sessions.peakVolatility', 'Pic de Volatilité')} ({activeOverlapsCount})
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              {t('sessions.subtitle', 'Suivi en temps réel des 4 grands marchés (Sydney, Tokyo, Londres, New York) et des fenêtres de liquidité maximale')}
            </p>
          </div>
        </div>

        {/* Timezone Selector & Live Clock */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900/90 p-2 rounded-xl border border-slate-800 w-full sm:w-auto">
          <div className="text-left sm:text-right font-mono">
            <div className="text-[11px] sm:text-xs text-slate-400 flex items-center gap-1 sm:justify-end">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('sessions.currentTime', 'Heure Actuelle')}</span>
            </div>
            <div className="text-sm font-extrabold text-cyan-300 tracking-wider tabular-nums">
              {formatUserNowClock()}
            </div>
          </div>

          {onChangeUtcOffsetHours && (
            <div className="sm:border-l sm:border-slate-800 sm:pl-2.5 min-w-0 flex-1 sm:flex-initial">
              <label className="text-[10px] text-slate-400 uppercase font-semibold block mb-0.5">
                {t('sessions.timezone', 'Fuseau Horaire')}
              </label>
              <select
                value={utcOffsetHours}
                onChange={(e) => onChangeUtcOffsetHours(parseFloat(e.target.value))}
                className="w-full sm:w-auto bg-slate-950 text-slate-200 border border-slate-700/80 rounded-lg px-2 py-1 text-xs font-mono font-bold focus:ring-1 focus:ring-cyan-500 outline-none cursor-pointer hover:border-slate-600 transition-all"
              >
                {TIMEZONE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.offsetHours}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTabFilter('all')}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTabFilter === 'all'
              ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>{t('sessions.overviewTab', 'Vue Globale Synthétique')}</span>
        </button>

        <button
          onClick={() => setActiveTabFilter('sessions')}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTabFilter === 'sessions'
              ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{t('sessions.sessionsTab', 'les 4 Séances Boursières')} ({activeSessionsCount}/4 {t('sessions.open', 'Ouvertes')})</span>
        </button>

        <button
          onClick={() => setActiveTabFilter('overlaps')}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
            activeTabFilter === 'overlaps'
              ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t('sessions.overlapsTab', 'Heures les Plus Fortes & Chevauchements')} ({activeOverlapsCount} {t('sessions.activeSingular', 'Actif')})</span>
        </button>
      </div>

      {/* SECTION 1: THE 4 GLOBAL TRADING SESSIONS */}
      {(activeTabFilter === 'all' || activeTabFilter === 'sessions') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{t('sessions.globalSessionsHeader', 'Séances Boursières Mondiales (Heures d\'Ouverture & Fermeture)')}</span>
            </h3>
            <span className="text-[11px] sm:text-xs text-slate-400 font-mono">
              {t('sessions.adaptedTimezone', 'Affichage adapté à votre fuseau :')} <strong className="text-cyan-300">{tzLabel}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRADING_SESSIONS.map((session) => {
              const state = getSessionState(session);
              const startStr = formatHourWithOffset(session.startUtc, utcOffsetHours);
              const endStr = formatHourWithOffset(session.endUtc, utcOffsetHours);

              return (
                <div
                  key={session.id}
                  className={`p-4 rounded-xl border bg-gradient-to-b ${session.colorTheme.bgGlow} ${session.colorTheme.border} relative transition-all duration-300 hover:border-slate-600 flex flex-col justify-between space-y-3 shadow-lg`}
                >
                  {/* Session Header */}
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl" role="img" aria-label={session.name}>
                          {session.countryFlag}
                        </span>
                        <div>
                          <h4 className="font-extrabold text-slate-100 text-sm tracking-tight leading-snug">
                            {session.name}
                          </h4>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            {session.city}
                          </span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      {state.isOpen ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 flex items-center gap-1 shadow-sm animate-pulse">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {t('sessions.openStatus', 'EN COURS')}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-slate-800/80 text-slate-400 border border-slate-700">
                          {t('sessions.closedStatus', 'FERMÉ')}
                        </span>
                      )}
                    </div>

                    {/* Active Hours Range */}
                    <div className="mt-3 p-2 bg-slate-950/80 rounded-lg border border-slate-800 flex items-center justify-between font-mono text-xs">
                      <span className="text-slate-400 text-[11px]">{t('sessions.activeHours', 'Horaire Actif :')}</span>
                      <strong className="text-cyan-300 font-bold">
                        {startStr} - {endStr}
                      </strong>
                    </div>

                    {/* Progress or Countdown Bar */}
                    <div className="mt-2.5 space-y-1">
                      <div className="flex justify-between text-[10px] font-mono text-slate-400">
                        {state.isOpen ? (
                          <>
                            <span>{t('sessions.sessionProgress', 'Éléments de séance')}</span>
                            <span className="text-emerald-400 font-bold">
                              {t('sessions.remaining', 'Reste')} {state.remainingText}
                            </span>
                          </>
                        ) : (
                          <>
                            <span>{t('sessions.nextOpen', 'Prochaine ouverture')}</span>
                            <span className="text-amber-300 font-bold">
                              {t('sessions.inTime', 'Dans')} {state.untilOpenText}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className={`h-full bg-gradient-to-r ${session.colorTheme.barColor} transition-all duration-1000 ${
                            state.isOpen ? '' : 'opacity-20'
                          }`}
                          style={{ width: state.isOpen ? `${state.progressPercent}%` : '0%' }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Exchanges & Volatility */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80 text-xs">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">{t('sessions.volatility', 'Volatilité :')}</span>
                      <span className={`font-mono font-bold px-1.5 py-0.5 rounded ${session.colorTheme.badgeBg} ${session.colorTheme.badgeText}`}>
                        {session.volatilityRating}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-normal line-clamp-2">
                      {session.description}
                    </p>

                    {/* Main Assets */}
                    <div className="flex flex-wrap gap-1 pt-1">
                      {session.mainAssets.map((asset) => (
                        <span
                          key={asset}
                          className="px-1.5 py-0.5 bg-slate-900 text-slate-300 text-[10px] font-mono rounded border border-slate-800"
                        >
                          {asset}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: HEURES LES PLUS FORTES & CHEVAUCHEMENTS (PEAK VOLATILITY OVERLAPS) */}
      {(activeTabFilter === 'all' || activeTabFilter === 'overlaps') && (
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-500/20 rounded-lg text-amber-400 border border-amber-500/40">
                <Flame className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-200">
                {t('sessions.peakHoursHeader', 'Heures les Plus Fortes & Chevauchement de Séances (PICS DE VOLATILITÉ)')}
              </h3>
            </div>
            <span className="text-xs text-amber-400/90 font-mono font-bold bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20">
              ⚡ {t('sessions.highVolumeZone', 'Zones à très haut volume d\'injection d\'ordres')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SESSION_OVERLAPS.map((overlap) => {
              const isActive = getOverlapState(overlap);
              const startStr = formatHourWithOffset(overlap.startUtc, utcOffsetHours);
              const endStr = formatHourWithOffset(overlap.endUtc, utcOffsetHours);

              return (
                <div
                  key={overlap.id}
                  className={`p-4 rounded-xl border transition-all duration-300 relative flex flex-col justify-between space-y-3 shadow-md ${
                    isActive
                      ? 'bg-gradient-to-b from-amber-950/30 via-slate-900 to-slate-950 border-amber-500/50 shadow-amber-500/10'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    {/* Active Golden Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-slate-100 text-sm tracking-tight flex items-center gap-1.5">
                          <span>{overlap.name}</span>
                        </h4>
                        <p className="text-[11px] text-amber-400/90 font-medium">
                          {overlap.subtitle}
                        </p>
                      </div>

                      {isActive ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/50 flex items-center gap-1 shadow-md animate-pulse whitespace-nowrap">
                          <Flame className="w-3 h-3 text-amber-400" />
                          {t('sessions.activeStatus', 'EN COURS 🔥')}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono text-slate-400 bg-slate-800/80 border border-slate-700 whitespace-nowrap">
                          {t('sessions.upcomingStatus', 'À VENIR')}
                        </span>
                      )}
                    </div>

                    {/* Hours Badge & Score */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-950 rounded-lg border border-slate-800 font-mono text-xs">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="text-slate-300 font-bold tabular-nums">
                          {startStr} - {endStr}
                        </span>
                      </div>

                      <span className="text-[10px] sm:text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                        {overlap.volatilityLabel}
                      </span>
                    </div>

                    {/* Impact Summary */}
                    <p className="text-xs text-slate-300 mt-2.5 leading-relaxed">
                      {overlap.impactSummary}
                    </p>
                  </div>

                  {/* Recommendation & Best Assets */}
                  <div className="space-y-2 pt-2 border-t border-slate-800/80 text-xs">
                    <div className="p-2 bg-slate-950/80 rounded-lg border border-slate-800/80 text-[11px] text-emerald-300 leading-snug flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span><strong>{t('sessions.proTip', 'Conseil Pro :')}</strong> {overlap.recommendation}</span>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {overlap.bestAssets.map((asset) => (
                        <span
                          key={asset}
                          className="px-1.5 py-0.5 bg-slate-800 text-slate-200 text-[10px] font-mono rounded border border-slate-700"
                        >
                          {asset}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FOOTER INFO BANNER: TRADER GUIDANCE */}
      <div className="p-3.5 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 rounded-xl border border-indigo-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <div className="p-1.5 bg-indigo-500/20 text-indigo-300 rounded-lg border border-indigo-500/30 shrink-0 mt-0.5 md:mt-0">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <span className="font-extrabold text-slate-100 text-xs block">
              {t('sessions.strategicTip', 'Astuce Stratégique : Gestion de la Liquidité & Horaires')}
            </span>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {t('sessions.strategicDesc', "Pour le trading d'impulsion sur l'Or (XAU/USD) et les indices US (Nasdaq, S&P 500), concentrez vos prises de position durant le Chevauchement Londres + New York (13:00 - 16:00 UTC). C'est à ce moment que les spreads sont les plus étroits et le slippage le plus faible.")}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 text-indigo-300 text-[11px] font-mono sm:whitespace-nowrap bg-indigo-950/60 px-3 py-1.5 rounded-lg border border-indigo-500/30 w-full md:w-auto">
          <TrendingUp className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
          <span>{t('sessions.optimizedFor', 'Optimisé pour Day Trading & Scalping')}</span>
        </div>
      </div>
    </div>
  );
};
