import React, { useState, useEffect } from 'react';
import { Clock, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage, Language } from '../context/LanguageContext';

export interface TradingSession {
  id: 'sydney' | 'tokyo' | 'london' | 'newyork';
  name: string;
  city: string;
  countryFlag: string;
  code: string;
  regionLabel: string;
  startUtc: number;
  endUtc: number;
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
    solidBg: string;
    textAccent: string;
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
    name: lang === 'fr' ? 'Sydney' : 'Sydney',
    city: lang === 'fr' ? 'Pacifique' : 'Pacific',
    countryFlag: '🇦🇺',
    code: 'AU',
    regionLabel: lang === 'fr' ? 'Session Pacifique' : 'Pacific Session',
    startUtc: 22,
    endUtc: 7,
    localTimeZoneLabel: 'AEST (UTC+10)',
    keyExchanges: ['ASX (Sydney)', 'NZX (Wellington)'],
    mainAssets: ['AUD/USD', 'NZD/USD', 'AUD/JPY', 'ASX 200'],
    description: lang === 'fr'
      ? 'Ouverture du jour mondial. Volume calme, idéal pour les paires AUD/NZD et la détection de ranges.'
      : 'Global trading day kickoff. Moderate volume, ideal for AUD/NZD pairs and range setups.',
    volatilityRating: lang === 'fr' ? 'Modérée' : 'Moderate',
    colorTheme: {
      border: 'border-cyan-500/30',
      bgGlow: 'from-cyan-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-cyan-500/10 border-cyan-500/30',
      badgeText: 'text-cyan-300',
      barColor: 'from-cyan-500 to-blue-400',
      solidBg: 'bg-cyan-500',
      textAccent: 'text-cyan-400',
    },
  },
  {
    id: 'tokyo',
    name: lang === 'fr' ? 'Tokyo' : 'Tokyo',
    city: lang === 'fr' ? 'Asie' : 'Asia',
    countryFlag: '🇯🇵',
    code: 'JP',
    regionLabel: lang === 'fr' ? 'Session Asiatique' : 'Asian Session',
    startUtc: 0,
    endUtc: 9,
    localTimeZoneLabel: 'JST (UTC+9)',
    keyExchanges: ['TSE (Tokyo)', 'HKEX (Hong Kong)', 'SGX (Singapour)'],
    mainAssets: ['USD/JPY', 'EUR/JPY', 'Nikkei 225', 'XAU'],
    description: lang === 'fr'
      ? 'Liquidité asiatique. Mouvements dictés par la BOJ, la Chine et les matières premières.'
      : 'Asian liquidity pool. Driven by BOJ policy, China data, and commodities.',
    volatilityRating: lang === 'fr' ? 'Moyenne' : 'Medium',
    colorTheme: {
      border: 'border-indigo-500/30',
      bgGlow: 'from-indigo-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-indigo-500/10 border-indigo-500/30',
      badgeText: 'text-indigo-300',
      barColor: 'from-indigo-500 to-violet-400',
      solidBg: 'bg-indigo-500',
      textAccent: 'text-indigo-400',
    },
  },
  {
    id: 'london',
    name: lang === 'fr' ? 'Londres' : 'London',
    city: lang === 'fr' ? 'Europe' : 'Europe',
    countryFlag: '🇬🇧',
    code: 'GB',
    regionLabel: lang === 'fr' ? 'Session Européenne' : 'European Session',
    startUtc: 7,
    endUtc: 16,
    localTimeZoneLabel: 'BST/GMT (UTC+1)',
    keyExchanges: ['LSE (Londres)', 'Frankfurt (DAX)', 'Euronext Paris'],
    mainAssets: ['EUR/USD', 'GBP/USD', 'XAU/USD', 'DAX 40'],
    description: lang === 'fr'
      ? 'Premier grand pic de volume. Établissement des grandes tendances et cassures majeures.'
      : 'First major daily volume surge. Establishes primary trends and breakouts.',
    volatilityRating: lang === 'fr' ? 'Élevée' : 'High',
    colorTheme: {
      border: 'border-amber-500/30',
      bgGlow: 'from-amber-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-amber-500/10 border-amber-500/30',
      badgeText: 'text-amber-300',
      barColor: 'from-amber-500 to-orange-400',
      solidBg: 'bg-amber-500',
      textAccent: 'text-amber-400',
    },
  },
  {
    id: 'newyork',
    name: lang === 'fr' ? 'New York' : 'New York',
    city: 'Wall Street',
    countryFlag: '🇺🇸',
    code: 'US',
    regionLabel: lang === 'fr' ? 'Session Américaine' : 'US Session',
    startUtc: 13,
    endUtc: 22,
    localTimeZoneLabel: 'EDT (UTC-4)',
    keyExchanges: ['NYSE', 'NASDAQ', 'CME Group'],
    mainAssets: ['S&P 500', 'Nasdaq', 'EUR/USD', 'XAU'],
    description: lang === 'fr'
      ? 'Volume maximal quotidien. Cloche NYSE, annonces FED/CPI/NFP et flux institutionnels.'
      : 'Highest global volume. NYSE bell, FED/CPI/NFP releases, and institutional flow.',
    volatilityRating: lang === 'fr' ? 'Élevée' : 'High',
    colorTheme: {
      border: 'border-emerald-500/30',
      bgGlow: 'from-emerald-950/20 via-slate-900/40 to-slate-950',
      badgeBg: 'bg-emerald-500/10 border-emerald-500/30',
      badgeText: 'text-emerald-300',
      barColor: 'from-emerald-500 to-teal-400',
      solidBg: 'bg-emerald-500',
      textAccent: 'text-emerald-400',
    },
  },
];

export const getSessionOverlaps = (lang: Language): SessionOverlap[] => [
  {
    id: 'london_ny',
    name: lang === 'fr' ? 'Londres + New York' : 'London + New York',
    subtitle: lang === 'fr' ? 'Pic mondial de liquidité' : 'Peak global liquidity',
    startUtc: 13,
    endUtc: 16,
    volatilityScore: 10,
    volatilityLabel: lang === 'fr' ? 'Extrême' : 'Extreme',
    bestAssets: ['XAU/USD', 'EUR/USD', 'GBP/USD', 'S&P 500', 'Nasdaq'],
    impactSummary: lang === 'fr'
      ? 'Plus de 70% des transactions mondiales sont exécutées durant cette fenêtre de 3 heures. Impulsions et breakouts maximaux.'
      : 'Over 70% of global volume executes in this 3-hour window. Maximum momentum and breakouts.',
    recommendation: lang === 'fr'
      ? 'Idéal pour Day Trading & Scalping : spreads les plus étroits et liquidité institutionnelle maximale.'
      : 'Ideal for Day Trading & Scalping: tightest spreads and peak institutional volume.',
  },
  {
    id: 'ny_opening_bell',
    name: lang === 'fr' ? 'Ouverture NYSE' : 'NYSE Opening Bell',
    subtitle: lang === 'fr' ? 'Flux algorithmique US' : 'US algorithmic flow',
    startUtc: 13.5,
    endUtc: 15,
    volatilityScore: 9,
    volatilityLabel: lang === 'fr' ? 'Très forte' : 'Very high',
    bestAssets: ['Nasdaq', 'S&P 500', 'Dow Jones', 'XAU'],
    impactSummary: lang === 'fr'
      ? 'Ouverture officielle du parquet de New York (09:30 EST). Forte pression directionnelle sur les 90 premières minutes.'
      : 'Official NYSE bell (09:30 EST). Heavy order pressure during the first 90 minutes.',
    recommendation: lang === 'fr'
      ? 'Prudence sur les fausses cassures les 15 premières minutes, puis suivisme de tendance.'
      : 'Watch for fakeouts in the first 15 minutes, then follow established momentum.',
  },
  {
    id: 'tokyo_london',
    name: lang === 'fr' ? 'Asie + Londres' : 'Asia + London',
    subtitle: lang === 'fr' ? 'Cassure des ranges asiatiques' : 'Asian range breakouts',
    startUtc: 7,
    endUtc: 9,
    volatilityScore: 8,
    volatilityLabel: lang === 'fr' ? 'Forte' : 'High',
    bestAssets: ['GBP/JPY', 'EUR/JPY', 'AUD/USD', 'DAX 40'],
    impactSummary: lang === 'fr'
      ? 'Passage de relais entre l’Asie et l’Europe. Les opérateurs européens cassent les extrêmes nocturnes.'
      : 'Handover between Asia and Europe. European desks challenge overnight highs and lows.',
    recommendation: lang === 'fr'
      ? 'Favorable aux stratégies Asian Range Breakout sur les paires Yen et le DAX.'
      : 'Good window for Asian Range Breakouts on Yen pairs and DAX 40.',
  },
  {
    id: 'london_fix',
    name: lang === 'fr' ? 'Fixing Londres (WM/Reuters)' : 'London Fix (WM/Reuters)',
    subtitle: lang === 'fr' ? 'Rebalancement institutionnel' : 'Institutional rebalancing',
    startUtc: 15.5,
    endUtc: 16.5,
    volatilityScore: 7,
    volatilityLabel: lang === 'fr' ? 'Forte' : 'High',
    bestAssets: ['EUR/USD', 'GBP/USD', 'USD/CHF', 'XAU'],
    impactSummary: lang === 'fr'
      ? 'Banques et fonds ajustent leurs couvertures devises au fixing officiel de Londres.'
      : 'Banks and pension funds rebalance FX hedges at the official London fix.',
    recommendation: lang === 'fr'
      ? 'Mouvements rapides et parfois brusques sur les paires majeures.'
      : 'Fast, sharp rebalancing moves across major FX pairs.',
  },
  {
    id: 'sydney_tokyo',
    name: lang === 'fr' ? 'Sydney + Tokyo' : 'Sydney + Tokyo',
    subtitle: lang === 'fr' ? 'Session Pacifique-Asie' : 'Pacific-Asian session',
    startUtc: 0,
    endUtc: 6,
    volatilityScore: 5,
    volatilityLabel: lang === 'fr' ? 'Régulière' : 'Steady',
    bestAssets: ['AUD/JPY', 'NZD/JPY', 'AUD/USD', 'USD/JPY'],
    impactSummary: lang === 'fr'
      ? 'Les centres financiers d’Océanie et d’Asie opèrent simultanément.'
      : 'Oceania and Asian financial hubs operate concurrently.',
    recommendation: lang === 'fr'
      ? 'Conditions régulières pour le suivi de tendance sur le Yen et le Dollar Australien.'
      : 'Steady conditions for trend-following on Yen and AUD pairs.',
  },
];

/** Compute local time segments (0..24) for a UTC interval on the device's clock */
function getLocalSegments(startUtc: number, endUtc: number, offsetHours: number): Array<{ left: number; width: number }> {
  const start = ((startUtc + offsetHours) % 24 + 24) % 24;
  const end = ((endUtc + offsetHours) % 24 + 24) % 24;
  if (start < end) {
    return [{ left: (start / 24) * 100, width: ((end - start) / 24) * 100 }];
  }
  return [
    { left: (start / 24) * 100, width: ((24 - start) / 24) * 100 },
    { left: 0, width: (end / 24) * 100 },
  ];
}

export const MarketSessionsCard: React.FC = () => {
  const { language, t } = useLanguage();
  const [now, setNow] = useState<Date>(() => new Date());
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'sessions' | 'overlaps'>('all');
  const [expandedOverlapId, setExpandedOverlapId] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const utcOffsetHours = -now.getTimezoneOffset() / 60;
  const currentUtcHours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const localHoursDecimal = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  const nowMarkerPercent = (localHoursDecimal / 24) * 100;

  const TRADING_SESSIONS = getTradingSessions(language);
  const SESSION_OVERLAPS = getSessionOverlaps(language);

  const formatHourWithOffset = (utcDecimal: number) => {
    const targetDecimal = ((utcDecimal + utcOffsetHours) % 24 + 24) % 24;
    const hours = Math.floor(targetDecimal);
    const minutes = Math.round((targetDecimal - hours) * 60);
    const adjHours = minutes === 60 ? (hours + 1) % 24 : hours;
    const adjMinutes = minutes === 60 ? 0 : minutes;
    return `${adjHours.toString().padStart(2, '0')}:${adjMinutes.toString().padStart(2, '0')}`;
  };

  const formatRemaining = (hoursDecimal: number) => {
    const h = Math.floor(hoursDecimal);
    const m = Math.floor((hoursDecimal - h) * 60);
    if (h === 0) return `${m}m`;
    return `${h}h${m.toString().padStart(2, '0')}`;
  };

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
      duration = 24 - startUtc + endUtc;
      if (currentUtcHours >= startUtc || currentUtcHours < endUtc) {
        isOpen = true;
        elapsed = currentUtcHours >= startUtc ? currentUtcHours - startUtc : 24 - startUtc + currentUtcHours;
      }
    }

    const progressPercent = isOpen ? Math.min(100, Math.max(0, (elapsed / duration) * 100)) : 0;
    const remainingHours = isOpen ? duration - elapsed : 0;

    let timeUntilOpen = 0;
    if (!isOpen) {
      if (startUtc < endUtc) {
        timeUntilOpen = currentUtcHours < startUtc ? startUtc - currentUtcHours : 24 - currentUtcHours + startUtc;
      } else {
        timeUntilOpen = startUtc - currentUtcHours;
        if (timeUntilOpen < 0) timeUntilOpen += 24;
      }
    }

    return {
      isOpen,
      progressPercent,
      remainingText: formatRemaining(remainingHours),
      untilOpenText: formatRemaining(timeUntilOpen),
    };
  };

  const getOverlapState = (overlap: SessionOverlap) => {
    const { startUtc, endUtc } = overlap;
    if (startUtc < endUtc) {
      return currentUtcHours >= startUtc && currentUtcHours < endUtc;
    }
    return currentUtcHours >= startUtc || currentUtcHours < endUtc;
  };

  const clockStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  const activeSessionsCount = TRADING_SESSIONS.filter((s) => getSessionState(s).isOpen).length;
  const activeOverlapsCount = SESSION_OVERLAPS.filter((o) => getOverlapState(o)).length;
  const londonNySegments = getLocalSegments(13, 16, utcOffsetHours);

  const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24];

  return (
    <section className="rounded-xl border border-slate-800/90 bg-slate-950/90 text-slate-100 p-4 sm:p-5 space-y-4 shadow-xl">
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-bold text-slate-100 text-base sm:text-lg tracking-tight">
              {t('sessions.title', 'Séances Boursières & Heures de Pointe')}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              <span className={activeSessionsCount > 0 ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                {activeSessionsCount}/4 {language === 'fr' ? 'ouvertes' : 'open'}
              </span>
              {activeOverlapsCount > 0 && (
                <>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-amber-400 font-semibold">
                    {activeOverlapsCount} {language === 'fr' ? 'pic actif' : 'active peak'}
                  </span>
                </>
              )}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Segmented View Control */}
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
            {(
              [
                { id: 'all', label: language === 'fr' ? 'Vue globale' : 'Overview' },
                { id: 'sessions', label: language === 'fr' ? 'Séances' : 'Sessions' },
                { id: 'overlaps', label: language === 'fr' ? 'Pics' : 'Peaks' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTabFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTabFilter === tab.id
                    ? 'bg-slate-800 text-slate-100 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Live Device Clock */}
          <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-cyan-300 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>{clockStr}</span>
          </div>
        </div>
      </div>

      {/* SECTION 1: 24H VISUAL TIMELINE + 4 COMPACT SESSION STRIPS */}
      {(activeTabFilter === 'all' || activeTabFilter === 'sessions') && (
        <div className="space-y-3">
          {/* Compact 24h Market Timeline (Device Local Time) */}
          <div className="hidden sm:block pt-1 pb-1">
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
              <span>{language === 'fr' ? 'Timeline 24h' : '24h timeline'}</span>
              <span className="font-mono text-slate-400">
                {language === 'fr'
                  ? 'Zone dorée : Londres + New York'
                  : 'Golden window: London + New York'}
              </span>
            </div>

            <div className="relative pl-[88px] pr-2">
              {/* Hour axis */}
              <div className="relative h-4 mb-1">
                {ticks.map((h) => (
                  <span
                    key={h}
                    style={{ left: `${(h / 24) * 100}%` }}
                    className={`absolute top-0 text-[10px] font-mono tabular-nums text-slate-500 ${
                      h === 0 ? '' : h === 24 ? '-translate-x-full' : '-translate-x-1/2'
                    }`}
                  >
                    {h.toString().padStart(2, '0')}h
                  </span>
                ))}
              </div>

              {/* Track container */}
              <div className="relative space-y-1.5">
                {/* Golden Overlap Background Highlight (London + NY) */}
                {londonNySegments.map((seg, idx) => (
                  <div
                    key={idx}
                    style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
                    className="absolute inset-y-0 bg-amber-500/10 border-x border-amber-500/20 pointer-events-none z-0"
                  />
                ))}

                {/* Session Rows */}
                {TRADING_SESSIONS.map((session) => {
                  const state = getSessionState(session);
                  const segments = getLocalSegments(session.startUtc, session.endUtc, utcOffsetHours);
                  return (
                    <div key={session.id} className="relative h-4 flex items-center">
                      <span className="absolute -left-[88px] w-[80px] text-right pr-1 text-[11px] font-medium truncate flex items-center justify-end gap-1.5">
                        <span className={state.isOpen ? 'text-slate-100' : 'text-slate-400'}>{session.name}</span>
                      </span>
                      <div className="relative w-full h-2 rounded-sm bg-slate-900/90 overflow-hidden">
                        {segments.map((seg, idx) => (
                          <div
                            key={idx}
                            style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
                            className={`absolute inset-y-0 rounded-sm transition-opacity ${session.colorTheme.solidBg} ${
                              state.isOpen ? 'opacity-90' : 'opacity-30'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}

                {/* Live "Now" Marker Line */}
                <div
                  style={{ left: `${nowMarkerPercent}%` }}
                  className="absolute -top-1.5 -bottom-1 w-px bg-cyan-300 z-10 pointer-events-none shadow-[0_0_8px_rgba(103,232,249,0.85)]"
                >
                  <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-cyan-300" />
                </div>
              </div>
            </div>
          </div>

          {/* 4 Compact Single-Row Session Summary Strips */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-3 pt-1 border-t border-slate-800/70 sm:border-t-0">
            {TRADING_SESSIONS.map((session) => {
              const state = getSessionState(session);
              const startStr = formatHourWithOffset(session.startUtc);
              const endStr = formatHourWithOffset(session.endUtc);

              return (
                <div
                  key={session.id}
                  className={`py-2.5 sm:p-3 sm:rounded-lg sm:border transition-colors flex flex-col gap-1.5 ${
                    state.isOpen
                      ? 'sm:bg-slate-900/90 sm:border-slate-700/90'
                      : 'sm:bg-slate-900/40 sm:border-slate-800/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">{session.code}</span>
                      <span className={`font-semibold text-sm truncate ${state.isOpen ? 'text-slate-100' : 'text-slate-300'}`}>
                        {session.name}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        state.isOpen ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {state.isOpen ? (language === 'fr' ? 'Ouvert' : 'Open') : (language === 'fr' ? 'Fermé' : 'Closed')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span className={state.isOpen ? 'text-cyan-300 font-semibold' : 'text-slate-400'}>
                      {startStr}–{endStr}
                    </span>
                    <span className={`text-[11px] ${state.isOpen ? 'text-emerald-400/90' : 'text-amber-400/80'}`}>
                      {state.isOpen
                        ? `${language === 'fr' ? 'Reste' : 'Left'} ${state.remainingText}`
                        : `${language === 'fr' ? 'Dans' : 'In'} ${state.untilOpenText}`}
                    </span>
                  </div>

                  {/* Slim 3px progress track */}
                  <div className="w-full h-[3px] rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-r ${session.colorTheme.barColor} transition-all duration-1000`}
                      style={{ width: state.isOpen ? `${state.progressPercent}%` : '0%' }}
                    />
                  </div>

                  {/* Quiet unboxed assets & volatility */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
                    <span className="truncate">{session.mainAssets.slice(0, 3).join(' · ')}</span>
                    <span className={`shrink-0 font-medium ${session.colorTheme.textAccent}`}>
                      {session.volatilityRating}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: COMPACT PEAK VOLATILITY OVERLAPS TABLE (EXPANDABLE ROWS) */}
      {(activeTabFilter === 'all' || activeTabFilter === 'overlaps') && (
        <div className="pt-2 border-t border-slate-800/80">
          <div className="flex items-baseline justify-between gap-2 mb-1.5">
            <h3 className="text-sm font-semibold text-slate-200">
              {language === 'fr' ? 'Fenêtres de volatilité & chevauchements' : 'Peak volatility windows & overlaps'}
            </h3>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              {language === 'fr' ? 'Cliquer pour voir le conseil pro' : 'Click row for details'}
            </span>
          </div>

          <div className="divide-y divide-slate-800/70">
            {SESSION_OVERLAPS.map((overlap) => {
              const isActive = getOverlapState(overlap);
              const startStr = formatHourWithOffset(overlap.startUtc);
              const endStr = formatHourWithOffset(overlap.endUtc);
              const isExpanded = expandedOverlapId === overlap.id;

              return (
                <div key={overlap.id} className={isActive ? 'bg-amber-500/[0.05]' : ''}>
                  <button
                    type="button"
                    onClick={() => setExpandedOverlapId(isExpanded ? null : overlap.id)}
                    className="w-full py-2.5 px-2 -mx-2 sm:mx-0 sm:px-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-900/60 transition-colors rounded-md cursor-pointer"
                  >
                    {/* Left: Title & Subtitle */}
                    <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
                      <span className={`font-semibold text-xs sm:text-sm truncate ${isActive ? 'text-amber-300' : 'text-slate-100'}`}>
                        {overlap.name}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                        {overlap.subtitle}
                      </span>
                    </div>

                    {/* Middle: Local Time Window */}
                    <span className={`font-mono text-xs tabular-nums shrink-0 ${isActive ? 'text-amber-200 font-bold' : 'text-slate-300'}`}>
                      {startStr}–{endStr}
                    </span>

                    {/* Volatility Meter Bar */}
                    <div className="hidden md:flex items-center gap-2 w-[132px] shrink-0">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${overlap.volatilityScore * 10}%` }}
                          className={`h-full rounded-full ${
                            overlap.volatilityScore >= 9
                              ? 'bg-amber-400'
                              : overlap.volatilityScore >= 7
                              ? 'bg-cyan-400'
                              : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <span className="text-[11px] text-slate-400 w-[58px] text-right truncate">
                        {overlap.volatilityLabel}
                      </span>
                    </div>

                    {/* Right: Status & Assets + Chevron */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="hidden lg:inline text-[11px] font-mono text-slate-400 max-w-[200px] truncate">
                        {overlap.bestAssets.slice(0, 3).join(' · ')}
                      </span>
                      <span
                        className={`text-[11px] font-medium w-[54px] text-right ${
                          isActive ? 'text-amber-400 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {isActive ? (language === 'fr' ? 'Actif' : 'Live') : (language === 'fr' ? 'À venir' : 'Later')}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-2.5 pb-3 pt-0.5 text-xs text-slate-300 space-y-1.5">
                      <p className="text-slate-400 leading-relaxed max-w-3xl">{overlap.impactSummary}</p>
                      <p className="text-emerald-300/95 leading-relaxed max-w-3xl">
                        <strong className="font-semibold">{language === 'fr' ? 'Conseil : ' : 'Tip: '}</strong>
                        {overlap.recommendation}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 pt-0.5">
                        {language === 'fr' ? 'Actifs clés : ' : 'Key assets: '}
                        <span className="text-slate-200">{overlap.bestAssets.join(' · ')}</span>
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
