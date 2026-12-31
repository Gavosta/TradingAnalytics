import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Filter,
  Search,
  Check,
  Info,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Sparkles,
  BarChart3,
  ShieldAlert,
  X,
  RotateCw,
  TrendingUp,
} from 'lucide-react';
import { Asset } from '../types';
import { formatWithTimezone, getNowPartsInOffset } from '../utils/timezone';
import { fetchForexFactoryEvents } from '../services/forexFactoryService';
import { useLanguage } from '../context/LanguageContext';
import { CountryFlag } from './CountryFlag';

export interface MacroEvent {
  id: string;
  date: string; // YYYY-MM-DD (UTC)
  dateDisplay: string; // e.g. "Jeu 30 Juil"
  time: string; // e.g. "14:30" (UTC)
  timestampMs?: number;
  country: string; // e.g. "🇺🇸 US"
  currency: string; // "USD", "EUR", "GBP", "JPY", "CNY", "CAD"
  event: string;
  category: 'Inflation' | 'Taux Directeurs' | 'Emploi' | 'Croissance / PIB' | 'Commerce / Indice';
  impact: 'FORT' | 'MOYEN' | 'FAIBLE';
  forecast: string;
  actual: string;
  previous: string;
  bias: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE';
  period: 'day' | 'week' | 'month';
  description: string;
  tradingImpact: {
    crypto: string;
    forex: string;
    gold: string;
    stocks: string;
  };
}

// Translates a MacroEvent object according to chosen language ('fr' or 'en')
function translateMacroEvent(evt: MacroEvent, language: string): MacroEvent {
  if (language === 'fr') return evt;

  let eventName = evt.event;
  if (!evt.id.startsWith('ff-live-')) {
    if (eventName.includes("ISM Manufacturier")) eventName = "US ISM Manufacturing Index";
    else if (eventName.includes("Rapport JOLTS")) eventName = "JOLTS Job Openings Report";
    else if (eventName.includes("Rapport ADP")) eventName = "ADP Private Employment Report";
    else if (eventName.includes("Rapport Officiel Emploi NFP") || eventName.includes("NFP")) eventName = "Official NFP Employment & Unemployment Rate Report";
    else if (eventName.includes("Banque du Canada")) eventName = "Bank of Canada Rate Decision";
    else if (eventName.includes("Banque d'Australie") || eventName.includes("Banque d’Australie")) eventName = "Reserve Bank of Australia (RBA) Rate Decision";
    else if (eventName.includes("Indice des Prix à la Consommation") || eventName.includes("IPC")) eventName = "Consumer Price Index (CPI MoM/YoY)";
    else if (eventName.includes("BCE")) eventName = "ECB Rate Decision & Press Conference";
    else if (eventName.includes("Ventes au Détail")) eventName = "US Retail Sales (MoM)";
    else if (eventName.includes("Zone Euro")) eventName = "Eurozone Flash CPI Inflation (YoY)";
    else if (eventName.includes("Banque du Japon") || eventName.includes("BOJ")) eventName = "Bank of Japan (BOJ) Rate Decision";
    else if (eventName.includes("FOMC") || eventName.includes("Réserve Fédérale")) eventName = "FOMC Rate Decision & Fed Press Conference";
    else if (eventName.includes("IFO")) eventName = "Germany IFO Business Climate";
    else if (eventName.includes("PIB")) eventName = "US Advance GDP Growth (Q/Q)";
    else if (eventName.includes("PCE")) eventName = "Core PCE Price Index (MoM/YoY)";
    else if (eventName.includes("Chômage") || eventName.includes("chômage")) eventName = "Weekly Unemployment Claims";
  }

  let category = evt.category;
  if ((category as string) === 'Commerce / Indice') category = 'Trade / Index' as any;
  else if ((category as string) === 'Emploi') category = 'Employment' as any;
  else if ((category as string) === 'Taux Directeurs') category = 'Interest Rates' as any;
  else if ((category as string) === 'Inflation') category = 'Inflation' as any;
  else if ((category as string) === 'Croissance / PIB') category = 'Growth / GDP' as any;

  let bias = evt.bias;
  if ((bias as string) === 'HAUSSIER') bias = 'BULLISH' as any;
  else if ((bias as string) === 'BAISSIER') bias = 'BEARISH' as any;
  else if ((bias as string) === 'NEUTRE') bias = 'NEUTRAL' as any;

  let description = evt.description;
  if (description.includes("Enquête d'activité mensuelle majeure")) {
    description = "Major monthly activity survey of purchasing managers in the US manufacturing sector.";
  } else if (description.includes("Rapport officiel sur les postes à pourvoir aux USA")) {
    description = "Official report on job openings in the US, an essential barometer of labor market tightness.";
  } else if (description.includes("Estimation avancée des créations d'emplois")) {
    description = "Early estimation of private sector job creation in the US ahead of official NFP data.";
  } else if (description.includes("L'annonce économique la plus volatile du mois")) {
    description = "The most volatile economic release of the month. Measures non-farm job creation and US unemployment rate.";
  } else if (description.includes("Annonce du taux directeur canadien")) {
    description = "Canadian benchmark policy rate announcement and Bank of Canada monetary policy statement.";
  } else if (description.includes("Politique monétaire de la Reserve Bank of Australia")) {
    description = "Monetary policy decision and guidance from the Reserve Bank of Australia.";
  } else if (description.includes("Principale mesure de l'inflation de consommation")) {
    description = "Primary measurement of consumer inflation in the US. Critical input for Federal Reserve rate policy.";
  } else if (description.includes("Annonce des taux d'intérêt de la Banque Centrale Européenne")) {
    description = "European Central Bank interest rate decision for the Eurozone.";
  } else if (description.includes("Indicateur clé de la consommation des ménages")) {
    description = "Key indicator of household consumer spending accounting for 70% of US GDP.";
  } else if (description.includes("Estimation globale de l'inflation des prix à la consommation")) {
    description = "Overall estimate of consumer price inflation across the 20 Eurozone countries.";
  } else if (description.includes("Orientation de la politique monétaire japonaise")) {
    description = "Japanese monetary policy guidance and interest rate stance. Crucial for global carry trades.";
  } else if (description.includes("L'événement macro le plus suivi au monde")) {
    description = "The most closely watched macro event globally. Sets US benchmark interest rates and monetary policy trajectory.";
  } else if (description.includes("Enquête auprès de 9 000 entreprises allemandes")) {
    description = "Survey of 9,000 German businesses regarding current and future business climate.";
  } else if (description.includes("Estimation officielle de la croissance économique")) {
    description = "Official estimate of overall real economic growth in the United States.";
  } else if (description.includes("L'indicateur d'inflation n°1 privilégié par la Réserve Fédérale")) {
    description = "The Fed's preferred #1 inflation metric used to adjust benchmark interest rates.";
  } else if (description.includes("Événement direct en provenance de Forex Factory")) {
    description = description.replace("Événement direct en provenance de Forex Factory:", "Live event directly from Forex Factory:");
  }

  let tradingImpact = { ...evt.tradingImpact };
  if (evt.tradingImpact) {
    if (evt.tradingImpact.crypto) {
      if (evt.tradingImpact.crypto.includes("Un ISM solide renforce")) tradingImpact.crypto = "A strong ISM boosts macroeconomic confidence and risk appetite on Bitcoin and altcoins.";
      else if (evt.tradingImpact.crypto.includes("Stabilité du sentiment")) tradingImpact.crypto = "Market sentiment stability if job openings remain steady.";
      else if (evt.tradingImpact.crypto.includes("Sert de pré-catalyseur")) tradingImpact.crypto = "Serves as a pre-catalyst for the crypto market ahead of Friday NFP.";
      else if (evt.tradingImpact.crypto.includes("Provoque les plus grandes bougies")) tradingImpact.crypto = "Triggers the largest impulse candles of the month on BTC/USD and ETH/USD.";
      else if (evt.tradingImpact.crypto.includes("Un CPI inférieur aux attentes")) tradingImpact.crypto = "A lower-than-expected CPI propels the crypto market upward.";
      else if (evt.tradingImpact.crypto.includes("Un ton accommodant")) tradingImpact.crypto = "A dovish tone from Jerome Powell triggers strong rallies across BTC and Altcoins.";
      else if (evt.tradingImpact.crypto.includes("Preuve de la force")) tradingImpact.crypto = "Evidence of US consumer strength supports risk assets.";
      else if (evt.tradingImpact.crypto.includes("Soutient la hausse si la hausse des prix")) tradingImpact.crypto = "Supports upward momentum if price increases remain contained.";
      else tradingImpact.crypto = evt.tradingImpact.crypto;
    }
    if (evt.tradingImpact.forex) {
      if (evt.tradingImpact.forex.includes("Effet positif direct sur le Dollar Index")) tradingImpact.forex = "Direct positive effect on the US Dollar Index (DXY) and downward pressure on EUR/USD.";
      else if (evt.tradingImpact.forex.includes("Sursaut temporaire")) tradingImpact.forex = "Temporary rally in the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Rebond intraday possible")) tradingImpact.forex = "Possible intraday rebound for the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Volatilité massive sur l'USDX")) tradingImpact.forex = "Massive volatility across USDX, EUR/USD, GBP/USD, and USD/JPY.";
      else if (evt.tradingImpact.forex.includes("Détermine la direction du Dollar")) tradingImpact.forex = "Determines medium-term US Dollar direction.";
      else if (evt.tradingImpact.forex.includes("Volatilité maximale sur l'ensemble")) tradingImpact.forex = "Maximum volatility across all major Forex pairs.";
      else if (evt.tradingImpact.forex.includes("Soutient le Dollar US")) tradingImpact.forex = "Supports the US Dollar.";
      else if (evt.tradingImpact.forex.includes("Impulsion majeure sur EUR/USD")) tradingImpact.forex = "Major impulse on EUR/USD and EUR/GBP.";
      else tradingImpact.forex = evt.tradingImpact.forex;
    }
    if (evt.tradingImpact.gold) {
      if (evt.tradingImpact.gold.includes("L'Or (XAU/USD) peut refluer")) tradingImpact.gold = "Gold (XAU/USD) may pull back if the Dollar appreciates sharply.";
      else if (evt.tradingImpact.gold.includes("Consolidation sur les supports")) tradingImpact.gold = "Consolidation near key support levels.";
      else if (evt.tradingImpact.gold.includes("Mouvements rapides de $30 à $60")) tradingImpact.gold = "Rapid price swings of $30 to $60/oz on Gold (XAU/USD).";
      else if (evt.tradingImpact.gold.includes("Protection majeure contre l'inflation")) tradingImpact.gold = "Major inflation hedge for Gold.";
      else if (evt.tradingImpact.gold.includes("Envolée ou correction de $40 à $80")) tradingImpact.gold = "Rally or correction of $40 to $80/oz on Gold.";
      else if (evt.tradingImpact.gold.includes("Fixe la tendance mensuelle")) tradingImpact.gold = "Sets the monthly closing trend for Gold.";
      else tradingImpact.gold = evt.tradingImpact.gold;
    }
    if (evt.tradingImpact.stocks) {
      if (evt.tradingImpact.stocks.includes("Impact favorable sur les indices")) tradingImpact.stocks = "Favorable impact on Wall Street indices (US500, US30, NAS100).";
      else if (evt.tradingImpact.stocks.includes("Définit la tendance générale")) tradingImpact.stocks = "Establishes overall trend for major indices (NAS100, US30).";
      else if (evt.tradingImpact.stocks.includes("Rallye puissant sur le Nasdaq 100")) tradingImpact.stocks = "Powerful rally on Nasdaq 100 if inflation cools down.";
      else if (evt.tradingImpact.stocks.includes("Orientation de l'ensemble des marchés")) tradingImpact.stocks = "Guides global stock market direction.";
      else if (evt.tradingImpact.stocks.includes("Très favorable à la grande distribution")) tradingImpact.stocks = "Very favorable for retail and tech stocks.";
      else if (evt.tradingImpact.stocks.includes("Catalyseur pour le S&P 500")) tradingImpact.stocks = "Catalyst for S&P 500 and Dow Jones.";
      else tradingImpact.stocks = evt.tradingImpact.stocks;
    }
  }

  return {
    ...evt,
    event: eventName,
    category,
    bias,
    description,
    tradingImpact,
  };
}


interface EconomicDataSectionProps {
  activeAsset: Asset;
  viewMode?: 'grid' | 'list' | 'today';
  onChangeViewMode?: (mode: 'grid' | 'list' | 'today') => void;
  selectedImpacts?: ('FORT' | 'MOYEN' | 'FAIBLE')[];
  onChangeSelectedImpacts?: (impacts: ('FORT' | 'MOYEN' | 'FAIBLE')[]) => void;
  selectedCurrencies?: string[];
  onChangeSelectedCurrencies?: (currencies: string[]) => void;
  selectedMonthValue?: string;
  onChangeSelectedMonthValue?: (month: string) => void;
}

export const EconomicDataSection: React.FC<EconomicDataSectionProps> = ({
  activeAsset,
  viewMode: controlledViewMode,
  onChangeViewMode,
  selectedImpacts: controlledImpacts,
  onChangeSelectedImpacts,
  selectedCurrencies: controlledCurrencies,
  onChangeSelectedCurrencies,
  selectedMonthValue: controlledMonthValue,
  onChangeSelectedMonthValue,
}) => {
  const { language, t } = useLanguage();
  // Always use the device's local timezone offset
  const utcOffsetHours = -new Date().getTimezoneOffset() / 60;

  // Device Clock
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setNow(new Date());
    }, 1000);
    const onVis = () => {
      if (!document.hidden) setNow(new Date());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const systemTimeFormatted = now.toLocaleTimeString(language === 'fr' ? 'fr-FR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const systemDateFormatted = now.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // 1. Month / Year Selector State (Generates 12 upcoming months)
  const availableMonths = useMemo(() => {
    const list = [];
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    for (let i = 0; i < 12; i++) {
      const d = new Date(currentYear, currentMonth + i, 1);
      const year = d.getFullYear();
      const monthIndex = d.getMonth();
      const monthStr = String(monthIndex + 1).padStart(2, '0');
      const value = `${year}-${monthStr}`;

      const rawLabel = d.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', { month: 'long', year: 'numeric' });
      const capitalized = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
      const label = i === 0 ? `${capitalized} (${language === 'fr' ? 'Présent' : 'Current'})` : capitalized;

      list.push({
        value,
        year,
        monthIndex,
        label,
        isCurrent: i === 0,
      });
    }
    return list;
  }, [now.getFullYear(), now.getMonth(), language]);

  const [localMonthValue, setLocalMonthValue] = useState<string>(availableMonths[0].value);
  const selectedMonthValue = controlledMonthValue !== undefined ? controlledMonthValue : localMonthValue;
  const setSelectedMonthValue = (val: string) => {
    if (onChangeSelectedMonthValue) onChangeSelectedMonthValue(val);
    else setLocalMonthValue(val);
  };

  // Current active month object
  const activeMonthObj = useMemo(() => {
    return availableMonths.find((m) => m.value === selectedMonthValue) || availableMonths[0];
  }, [availableMonths, selectedMonthValue]);

  // Navigate next/prev month
  const handlePrevMonth = () => {
    const idx = availableMonths.findIndex((m) => m.value === selectedMonthValue);
    if (idx > 0) {
      setSelectedMonthValue(availableMonths[idx - 1].value);
      setSelectedDay(null);
    }
  };

  const handleNextMonth = () => {
    const idx = availableMonths.findIndex((m) => m.value === selectedMonthValue);
    if (idx < availableMonths.length - 1) {
      setSelectedMonthValue(availableMonths[idx + 1].value);
      setSelectedDay(null);
    }
  };

  // Default view mode is always Grid (calendar)
  const viewMode: 'grid' | 'list' | 'today' = 'grid';
  void controlledViewMode;
  void onChangeViewMode;

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_view_mode', 'grid');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_month', selectedMonthValue);
    } catch {
      // ignore
    }
  }, [selectedMonthValue]);

  // Today ISO date string in active utcOffsetHours
  const weekRanges = useMemo(() => {
    return getNowPartsInOffset(utcOffsetHours, now.getTime());
  }, [utcOffsetHours, Math.floor(now.getTime() / 60000)]);

  const todayIsoStr = weekRanges.todayIso;

  // Selected Day Filter (YYYY-MM-DD or null for whole month)
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Multi-Impact Filter (High, Medium, Low - all enabled by default so the user never misses an event)
  const [localImpacts, setLocalImpacts] = useState<('FORT' | 'MOYEN' | 'FAIBLE')[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_impacts');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ['FORT', 'MOYEN', 'FAIBLE'];
  });

  const selectedImpacts = controlledImpacts !== undefined ? controlledImpacts : localImpacts;
  const setSelectedImpacts = (imp: ('FORT' | 'MOYEN' | 'FAIBLE')[] | ((prev: ('FORT' | 'MOYEN' | 'FAIBLE')[]) => ('FORT' | 'MOYEN' | 'FAIBLE')[])) => {
    const nextVal = typeof imp === 'function' ? imp(selectedImpacts) : imp;
    if (onChangeSelectedImpacts) onChangeSelectedImpacts(nextVal);
    else setLocalImpacts(nextVal);
  };

  // Currency Multi-Filter & Search
  const [localCurrencies, setLocalCurrencies] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('trading_app_macro_currencies');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ['ALL'];
  });

  const selectedCurrencies = controlledCurrencies !== undefined ? controlledCurrencies : localCurrencies;
  const setSelectedCurrencies = (curr: string[] | ((prev: string[]) => string[])) => {
    const nextVal = typeof curr === 'function' ? curr(selectedCurrencies) : curr;
    if (onChangeSelectedCurrencies) onChangeSelectedCurrencies(nextVal);
    else setLocalCurrencies(nextVal);
  };

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_impacts', JSON.stringify(selectedImpacts));
    } catch {
      // ignore
    }
  }, [selectedImpacts]);

  useEffect(() => {
    try {
      localStorage.setItem('trading_app_macro_currencies', JSON.stringify(selectedCurrencies));
    } catch {
      // ignore
    }
  }, [selectedCurrencies]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEvent, setSelectedEvent] = useState<MacroEvent | null>(null);

  // Live Forex Factory state (100% real data, zero static fallback)
  const [ffLiveEvents, setFfLiveEvents] = useState<MacroEvent[] | null>(null);
  const [isFFSyncing, setIsFFSyncing] = useState<boolean>(true);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>('');
  const [ffSource, setFfSource] = useState<string>('Forex Factory Live Stream');
  const [quickPeriod, setQuickPeriod] = useState<'this_week' | 'next_week' | 'today' | 'month'>('this_week');

  const syncForexFactoryFeed = async (forceRefresh = true, showSpinner = true) => {
    if (showSpinner) setIsFFSyncing(true);
    try {
      const result = await fetchForexFactoryEvents(forceRefresh);
      if (result?.events) {
        setFfLiveEvents(result.events);
      }
      if (result?.source) setFfSource(result.source);
    } catch {
      // keep existing live events on transient network hiccup
    }
    setLastSyncedTime(new Date().toLocaleTimeString());
    if (showSpinner) setIsFFSyncing(false);
  };

  useEffect(() => {
    let active = true;
    const syncFF = async (forceRefresh = false, showSpinner = false) => {
      if (showSpinner) setIsFFSyncing(true);
      try {
        const result = await fetchForexFactoryEvents(forceRefresh);
        if (active && result?.events) {
          setFfLiveEvents(result.events);
          if (result?.source) setFfSource(result.source);
        }
      } catch {
        if (active) setFfLiveEvents((prev) => prev ?? []);
      } finally {
        if (active) {
          setLastSyncedTime(new Date().toLocaleTimeString());
          setIsFFSyncing(false);
        }
      }
    };
    syncFF(true, true);

    // Auto sync live macro feed every 30 seconds (pauses when tab is hidden)
    const interval = setInterval(() => {
      if (!document.hidden) syncFF(false, false);
    }, 30000);

    const handleForceSync = () => syncFF(true, false);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncFF(true, false);
    };
    window.addEventListener('api_keys_updated', handleForceSync);
    window.addEventListener('account_connected_refresh', handleForceSync);
    window.addEventListener('app_force_refresh', handleForceSync);
    window.addEventListener('focus', handleForceSync);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('api_keys_updated', handleForceSync);
      window.removeEventListener('account_connected_refresh', handleForceSync);
      window.removeEventListener('app_force_refresh', handleForceSync);
      window.removeEventListener('focus', handleForceSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Complete repository of real-time events translated AND shifted to active utcOffsetHours
  type LocalizedMacroEvent = MacroEvent & {
    displayDateIso: string;
    displayTime: string;
    displayDateLabel: string;
    sortMs: number;
  };

  const allEventsForView: LocalizedMacroEvent[] = useMemo(() => {
    const rawEvents: MacroEvent[] = ffLiveEvents || [];

    return rawEvents
      .map((evt) => {
        const translated = translateMacroEvent(evt, language);
        const tz = formatWithTimezone(translated.date, translated.time, utcOffsetHours, language === 'en' ? 'en' : 'fr');
        return {
          ...translated,
          displayDateIso: tz.dateIso,
          displayTime: tz.formattedTime,
          displayDateLabel: tz.formattedDate,
          sortMs: translated.timestampMs ?? tz.utcTimestampMs,
        };
      })
      .sort((a, b) => a.sortMs - b.sortMs);
  }, [ffLiveEvents, language, utcOffsetHours]);

  // Events matching active filters (Impact + Currency + Search) — drives BOTH the calendar grid and the event list instantaneously
  const eventsMatchingFilters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEventsForView.filter((evt) => {
      if (!selectedImpacts.includes(evt.impact)) return false;
      if (!selectedCurrencies.includes('ALL') && !selectedCurrencies.includes(evt.currency)) return false;
      if (q !== '') {
        const matchEvent = evt.event.toLowerCase().includes(q);
        const matchCountry = evt.country.toLowerCase().includes(q);
        const matchCategory = evt.category.toLowerCase().includes(q);
        if (!matchEvent && !matchCountry && !matchCategory) return false;
      }
      return true;
    });
  }, [allEventsForView, selectedImpacts, selectedCurrencies, searchQuery]);

  // Next upcoming high-impact event matching active currency/impact filters (exact timestamp comparison)
  const nextHighImpactEvent = useMemo(() => {
    const nowMs = Date.now();
    const currencyScoped = allEventsForView.filter(
      (e) =>
        e.impact === 'FORT' &&
        e.sortMs >= nowMs - 5 * 60_000 &&
        (selectedCurrencies.includes('ALL') || selectedCurrencies.includes(e.currency))
    );
    return currencyScoped.length > 0 ? currencyScoped[0] : null;
  }, [allEventsForView, selectedCurrencies]);

  // Filter events for the list/table (respects selectedDay or quickPeriod + all active filters)
  const filteredEvents = useMemo(() => {
    if (selectedDay) {
      return eventsMatchingFilters.filter((evt) => evt.displayDateIso === selectedDay);
    }
    if (quickPeriod === 'this_week') {
      return eventsMatchingFilters.filter(
        (e) => e.displayDateIso >= weekRanges.thisWeekStart && e.displayDateIso <= weekRanges.thisWeekEnd
      );
    }
    if (quickPeriod === 'next_week') {
      return eventsMatchingFilters.filter(
        (e) => e.displayDateIso >= weekRanges.nextWeekStart && e.displayDateIso <= weekRanges.nextWeekEnd
      );
    }
    if (quickPeriod === 'today') {
      return eventsMatchingFilters.filter((e) => e.displayDateIso === weekRanges.todayIso);
    }
    const monthPrefix = activeMonthObj.value; // YYYY-MM
    const inMonth = eventsMatchingFilters.filter((e) => e.displayDateIso.startsWith(monthPrefix));
    return inMonth;
  }, [eventsMatchingFilters, selectedDay, quickPeriod, weekRanges, activeMonthObj.value]);

  // Group filtered events chronologically by weekday/date (e.g., Lundi 4 mai, Mardi 5 mai, ...)
  // Past days default to collapsed; user clicks toggle overrides cleanly.
  const [dayToggleOverrides, setDayToggleOverrides] = useState<Record<string, boolean>>({});
  const isDayCollapsed = (dateIso: string) => {
    if (selectedDay === dateIso) return false;
    if (Object.prototype.hasOwnProperty.call(dayToggleOverrides, dateIso)) {
      return dayToggleOverrides[dateIso];
    }
    return dateIso < todayIsoStr;
  };
  const toggleDayCollapsed = (dateIso: string) => {
    const currentlyCollapsed = isDayCollapsed(dateIso);
    setDayToggleOverrides((prev) => ({
      ...prev,
      [dateIso]: !currentlyCollapsed,
    }));
  };

  const groupedEventsByDay = useMemo(() => {
    const groups = new Map<string, typeof filteredEvents>();
    for (const evt of filteredEvents) {
      const key = evt.displayDateIso;
      const list = groups.get(key);
      if (list) list.push(evt);
      else groups.set(key, [evt]);
    }
    const dayFormatter = new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateIso, events]) => {
        const [y, m, d] = dateIso.split('-').map(Number);
        const rawLabel =
          y && m && d ? dayFormatter.format(new Date(Date.UTC(y, m - 1, d, 12))) : dateIso;
        const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
        const highImpactCount = events.filter((e) => e.impact === 'FORT').length;
        const sortedEvents = [...events].sort((a, b) => a.displayTime.localeCompare(b.displayTime));
        return {
          dateIso,
          label,
          isToday: dateIso === todayIsoStr,
          highImpactCount,
          events: sortedEvents,
        };
      });
  }, [filteredEvents, language, todayIsoStr]);

  // Keep selected event synchronized with latest live data (clear when no matches)
  useEffect(() => {
    if (filteredEvents.length === 0) {
      setSelectedEvent(null);
      return;
    }
    const match = selectedEvent ? filteredEvents.find((e) => e.id === selectedEvent.id) : null;
    setSelectedEvent(match || filteredEvents[0]);
  }, [filteredEvents]);

  // Calendar Grid Data Calculation for Active Month — respects active currency, impact & search filters immediately!
  const calendarDaysData = useMemo(() => {
    const year = activeMonthObj.year;
    const month = activeMonthObj.monthIndex;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 for Sunday, 6 for Saturday (matches Forex Factory)

    const days = [];

    // Blank padding cells
    for (let i = 0; i < firstDayIndex; i++) {
      days.push({ dayNumber: null, dateIso: null, events: [], isToday: false });
    }

    // Days of month
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvts = eventsMatchingFilters.filter((e) => e.displayDateIso === dateIso);
      const isToday = dateIso === todayIsoStr;

      days.push({
        dayNumber: day,
        dateIso,
        events: dayEvts,
        isToday,
      });
    }

    return days;
  }, [activeMonthObj, eventsMatchingFilters, todayIsoStr]);

  const toggleImpact = (impact: 'FORT' | 'MOYEN' | 'FAIBLE') => {
    setSelectedImpacts((prev) => {
      if (prev.includes(impact)) {
        if (prev.length === 1) return prev;
        return prev.filter((i) => i !== impact);
      } else {
        return [...prev, impact];
      }
    });
  };

  const selectAllImpacts = () => {
    setSelectedImpacts(['FORT', 'MOYEN', 'FAIBLE']);
  };

  const toggleCurrency = (curr: string) => {
    if (curr === 'ALL') {
      setSelectedCurrencies(['ALL']);
      return;
    }
    setSelectedCurrencies((prev) => {
      let next = prev.filter((c) => c !== 'ALL');
      if (next.includes(curr)) {
        next = next.filter((c) => c !== curr);
      } else {
        next.push(curr);
      }
      if (next.length === 0) return ['ALL'];
      return next;
    });
  };

  const highImpactCount = filteredEvents.filter((e) => e.impact === 'FORT').length;

  return (
    <div className="space-y-5">

      {/* Next High-Impact Release Alert Banner */}
      {nextHighImpactEvent && (
        <div className="bg-gradient-to-r from-rose-950/40 via-slate-900 to-amber-950/30 border border-rose-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-md">
          <div className="flex items-center gap-2.5">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500" />
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-rose-300">
                {language === 'fr' ? '⚡ Prochain Événement Majeur :' : '⚡ Next Major Event:'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-slate-100 font-semibold bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                <CountryFlag code={nextHighImpactEvent.currency || nextHighImpactEvent.country} />
                <span>{nextHighImpactEvent.event}</span>
              </span>
              <span className="text-slate-400 font-mono">
                📅 {nextHighImpactEvent.displayDateLabel} {language === 'fr' ? 'à' : 'at'} {nextHighImpactEvent.displayTime}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
              🔴 IMPACT FORT (FOREX FACTORY)
            </span>
          </div>
        </div>
      )}

      {/* Control Panel: Quick Period Navigation + Month Navigation + Mode Visuel + Filters */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4 shadow-xl space-y-3 sm:space-y-4">
        
        {/* Quick Period Buttons (Forex Factory style) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap items-center gap-2">

            <button
              onClick={() => {
                setQuickPeriod('this_week');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                !selectedDay && quickPeriod === 'this_week'
                  ? 'bg-cyan-600 text-slate-50'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700'
              }`}
            >
              <span>{language === 'fr' ? 'Cette Semaine' : 'This Week'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('today');
                setSelectedDay(weekRanges.todayIso);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                selectedDay === weekRanges.todayIso
                  ? 'bg-cyan-600 text-slate-50'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700'
              }`}
            >
              <span>{language === 'fr' ? "Aujourd'hui" : 'Today'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('next_week');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                !selectedDay && quickPeriod === 'next_week'
                  ? 'bg-cyan-600 text-slate-50'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700'
              }`}
            >
              <span>{language === 'fr' ? 'Semaine Prochaine' : 'Next Week'}</span>
            </button>

            <button
              onClick={() => {
                setQuickPeriod('month');
                setSelectedDay(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                !selectedDay && quickPeriod === 'month'
                  ? 'bg-cyan-600 text-slate-50'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-slate-100 hover:border-slate-700'
              }`}
            >
              <span>{language === 'fr' ? 'Mois Complet' : 'Full Month'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          
          {/* 1. SELECTION DU MOIS (PRESENT ET FUTUR) */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarIcon className="w-4 h-4 text-emerald-400" />
              <span>{language === 'fr' ? 'Mois :' : 'Month:'}</span>
            </span>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                onClick={handlePrevMonth}
                disabled={availableMonths.findIndex((m) => m.value === selectedMonthValue) === 0}
                className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-850 rounded"
                title={language === 'fr' ? 'Mois précédent' : 'Previous month'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <select
                value={selectedMonthValue}
                onChange={(e) => {
                  setSelectedMonthValue(e.target.value);
                  setSelectedDay(null);
                }}
                className="bg-slate-900 text-emerald-400 font-bold text-xs rounded px-3 py-1 border border-slate-800 focus:outline-none focus:border-emerald-500 font-mono"
              >
                {availableMonths.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <button
                onClick={handleNextMonth}
                disabled={
                  availableMonths.findIndex((m) => m.value === selectedMonthValue) ===
                  availableMonths.length - 1
                }
                className="p-1.5 text-slate-400 hover:text-slate-100 disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-850 rounded"
                title={language === 'fr' ? 'Mois suivant' : 'Next month'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </div>

        {/* 3. MULTI-IMPACT & CURRENCY FILTERS */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          {/* Multi-Impact selector */}
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-medium flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-cyan-400" />
              <span>{language === 'fr' ? 'Impacts :' : 'Impacts:'}</span>
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={selectAllImpacts}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
                  selectedImpacts.length === 3
                    ? 'bg-slate-750 text-cyan-300 border-cyan-500/50 shadow-sm'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
                title={language === 'fr' ? 'Afficher tous les niveaux d\'impact (Fort + Moyen + Faible)' : 'Show all impact levels (High + Medium + Low)'}
              >
                {selectedImpacts.length === 3 && <Check className="w-3 h-3 stroke-[3]" />}
                <span>⭐ {language === 'fr' ? 'TOUT (Fort + Moy + Faible)' : 'ALL (High + Med + Low)'}</span>
              </button>

              <button
                onClick={() => toggleImpact('FORT')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedImpacts.includes('FORT')
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                    : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                }`}
              >
                {selectedImpacts.includes('FORT') && <Check className="w-3 h-3 stroke-[2.5]" />}
                <span>{language === 'fr' ? 'Fort' : 'High'}</span>
              </button>

              <button
                onClick={() => toggleImpact('MOYEN')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedImpacts.includes('MOYEN')
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                }`}
              >
                {selectedImpacts.includes('MOYEN') && <Check className="w-3 h-3 stroke-[2.5]" />}
                <span>{language === 'fr' ? 'Moyen' : 'Medium'}</span>
              </button>

              <button
                onClick={() => toggleImpact('FAIBLE')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  selectedImpacts.includes('FAIBLE')
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-950 text-slate-500 border-slate-800 hover:text-slate-300'
                }`}
              >
                {selectedImpacts.includes('FAIBLE') && <Check className="w-3 h-3 stroke-[2.5]" />}
                <span>{language === 'fr' ? 'Faible' : 'Low'}</span>
              </button>
            </div>
          </div>

          {/* Currency multi-selector */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span className="text-slate-400 font-medium">
              {language === 'fr' ? 'Zones / Devises :' : 'Regions / Currencies:'}
            </span>
            <div className="flex items-center flex-wrap gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800 max-w-full">
              {['ALL', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'CNY'].map((curr) => {
                const isSelected = selectedCurrencies.includes(curr);
                return (
                  <button
                    key={curr}
                    onClick={() => toggleCurrency(curr)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-all ${
                      isSelected
                        ? 'bg-slate-800 text-cyan-400 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {curr === 'ALL' ? (language === 'fr' ? 'Toutes' : 'All') : curr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search bar */}
          <div className="relative max-w-xs w-full sm:w-auto">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder={language === 'fr' ? 'Rechercher (CPI, NFP, FOMC)...' : 'Search (CPI, NFP, FOMC)...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg pl-8 pr-3 py-1 text-xs text-slate-200 outline-none"
            />
          </div>
        </div>

        {/* Selected Day Active Filter Chip */}
        {selectedDay && (
          <div className="flex items-center gap-2 pt-1 border-t border-slate-800/60">
            <span className="text-xs text-slate-400">
              {language === 'fr' ? 'Filtre par jour :' : 'Filter by day:'}
            </span>
            <span className="bg-emerald-500/20 text-emerald-300 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border border-emerald-500/40 flex items-center gap-1.5">
              <span>
                {(() => {
                  const [y, m, d] = selectedDay.split('-').map(Number);
                  const dt = new Date(y, m - 1, d);
                  return dt.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
                    weekday: 'short',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                })()}
              </span>
              <button
                onClick={() => {
                  setSelectedDay(null);
                  if (quickPeriod === 'today') setQuickPeriod('this_week');
                }}
                className="hover:text-white"
                title={language === 'fr' ? 'Retirer le filtre du jour' : 'Clear day filter'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          </div>
        )}
      </div>

      {/* VISUAL MONTH CALENDAR GRID */}
      {viewMode === 'grid' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 sm:p-4 shadow-xl space-y-2.5 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-800 pb-2">
            <h3 className="font-bold text-slate-200 text-xs sm:text-sm flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{activeMonthObj.label}</span>
            </h3>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[10px] sm:text-[11px] font-bold text-slate-400 font-mono">
            {(language === 'fr'
              ? ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
              : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
            ).map((d) => (
              <div key={d} className="py-1 bg-slate-950/60 rounded border border-slate-850">
                {d}
              </div>
            ))}
          </div>

          {/* Grid Cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {calendarDaysData.map((cell, idx) => {
              if (!cell.dayNumber) {
                return (
                  <div
                    key={`blank-${idx}`}
                    className="min-h-[48px] sm:min-h-[64px] bg-slate-950/20 border border-slate-850/40 rounded-lg"
                  />
                );
              }

              const isSelectedDay = selectedDay === cell.dateIso;
              const hasEvents = cell.events.length > 0;
              const highCount = cell.events.filter((e) => e.impact === 'FORT').length;
              const medCount = cell.events.filter((e) => e.impact === 'MOYEN').length;
              const lowCount = cell.events.filter((e) => e.impact === 'FAIBLE').length;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() => {
                    setSelectedDay(cell.dateIso);
                  }}
                  className={`min-h-[50px] sm:min-h-[68px] p-1 sm:p-2 rounded-lg border text-left transition-all flex flex-col justify-between relative group min-w-0 ${
                    isSelectedDay
                      ? 'bg-slate-800 border-emerald-400 shadow-md ring-2 ring-emerald-500/20'
                      : cell.isToday
                      ? 'bg-emerald-500/15 border-emerald-400/70 hover:bg-emerald-500/20 shadow-sm'
                      : hasEvents
                      ? 'bg-slate-950/90 border-slate-800 hover:border-slate-700 hover:bg-slate-850/60'
                      : 'bg-slate-950/40 border-slate-850/60 opacity-60 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-[11px] sm:text-xs font-bold font-mono ${
                        cell.isToday
                          ? 'text-emerald-300 font-extrabold'
                          : isSelectedDay
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {cell.isToday && (
                      <span className="hidden sm:inline text-[9px] font-bold px-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                        {language === 'fr' ? 'Auj.' : 'Today'}
                      </span>
                    )}
                  </div>

                  {/* Events impact indicators */}
                  {hasEvents ? (
                    <div className="space-y-0.5 sm:space-y-1 mt-1">
                      <div className="flex items-center gap-0.5 sm:gap-1 flex-wrap">
                        {highCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-rose-500"
                            title={language === 'fr' ? `${highCount} Fort Impact` : `${highCount} High Impact`}
                          />
                        )}
                        {medCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-500"
                            title={language === 'fr' ? `${medCount} Impact Moyen` : `${medCount} Medium Impact`}
                          />
                        )}
                        {lowCount > 0 && (
                          <span
                            className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-emerald-500"
                            title={language === 'fr' ? `${lowCount} Faible Impact` : `${lowCount} Low Impact`}
                          />
                        )}
                      </div>
                      <div className="hidden sm:block text-[10px] text-slate-400 font-mono line-clamp-1 group-hover:text-slate-200">
                        {cell.events[0].event.split(' ')[0]} {cell.events.length > 1 ? `+${cell.events.length - 1}` : ''}
                      </div>
                      <div className="sm:hidden text-[9px] text-slate-400 font-mono leading-none">
                        {cell.events.length}
                      </div>
                    </div>
                  ) : (
                    <div className="hidden sm:block text-[9px] text-slate-600 font-mono">{language === 'fr' ? 'Calme' : 'Calm'}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Events List & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Economic Events List (2 Cols) */}
        <div className="lg:col-span-2 space-y-3">
          {isFFSyncing && allEventsForView.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
              <RotateCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-300">
                {language === 'fr'
                  ? 'Chargement des données officielles Forex Factory en temps réel...'
                  : 'Loading official real-time Forex Factory data...'}
              </p>
            </div>
          ) : allEventsForView.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
              <h4 className="font-bold text-slate-200 text-sm">
                {language === 'fr'
                  ? 'Flux Forex Factory temporairement inaccessible.'
                  : 'Forex Factory live feed temporarily unreachable.'}
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {language === 'fr'
                  ? "Aucune donnée fictive n'est affichée. Cliquez ci-dessous pour relancer la synchronisation officielle en temps réel."
                  : 'No synthetic data is shown. Click below to retry the official live feed.'}
              </p>
              <button
                onClick={() => syncForexFactoryFeed(true)}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{language === 'fr' ? 'Synchroniser Forex Factory' : 'Sync Forex Factory'}</span>
              </button>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
              <h4 className="font-bold text-slate-200 text-sm">
                {language === 'fr'
                  ? 'Aucun événement ne correspond aux filtres pour cette sélection.'
                  : 'No events match the filters for this selection.'}
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {language === 'fr'
                  ? "Essayez d'ajuster le filtre de jour ou d'activer tous les niveaux d'impact (Fort, Moyen, Faible)."
                  : 'Try adjusting the day filter or enabling all impact levels (High, Medium, Low).'}
              </p>
              <button
                onClick={() => {
                  setSelectedDay(null);
                  setSelectedImpacts(['FORT', 'MOYEN', 'FAIBLE']);
                  setSelectedCurrencies(['ALL']);
                  setSearchQuery('');
                }}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                {language === 'fr' ? 'Réinitialiser les filtres' : 'Reset filters'}
              </button>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              <div className="px-3 sm:px-4 py-3 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-1 text-xs font-bold text-slate-300">
                <span className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-400" />
                  <span>
                    {language === 'fr' ? 'Données Économiques' : 'Economic Data'} ({filteredEvents.length} {language === 'fr' ? 'événements' : 'events'})
                  </span>
                </span>
              </div>

              <div>
                {groupedEventsByDay.map((group) => {
                  const isCollapsed = isDayCollapsed(group.dateIso);
                  return (
                    <div
                      key={group.dateIso}
                      className={`border-b last:border-b-0 ${
                        group.isToday
                          ? 'border-emerald-500/35 ring-1 ring-inset ring-emerald-500/25'
                          : 'border-slate-800'
                      }`}
                    >
                      {/* Day Group Header */}
                      <button
                        type="button"
                        onClick={() => toggleDayCollapsed(group.dateIso)}
                        className={`w-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer border-b ${
                          group.isToday
                            ? 'bg-emerald-500/25 hover:bg-emerald-500/30 border-emerald-500/30'
                            : 'bg-slate-950/90 hover:bg-slate-850/80 border-slate-800/70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          {isCollapsed ? (
                            <ChevronRight className={`w-4 h-4 shrink-0 ${group.isToday ? 'text-emerald-300' : 'text-slate-400'}`} />
                          ) : (
                            <ChevronDown className={`w-4 h-4 shrink-0 ${group.isToday ? 'text-emerald-300' : 'text-cyan-400'}`} />
                          )}
                          <span
                            className={`text-xs sm:text-sm font-extrabold tracking-wide ${
                              group.isToday ? 'text-emerald-200' : 'text-slate-100'
                            }`}
                          >
                            {group.label}
                          </span>
                          {group.isToday && (
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 uppercase">
                              {language === 'fr' ? "Aujourd'hui" : 'Today'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                          {group.highImpactCount > 0 && (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                              {group.highImpactCount} {language === 'fr' ? 'fort' : 'high'}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 font-semibold">
                            {group.events.length} {language === 'fr' ? (group.events.length > 1 ? 'annonces' : 'annonce') : (group.events.length > 1 ? 'events' : 'event')}
                          </span>
                        </div>
                      </button>

                      {/* Events for this Day */}
                      {!isCollapsed && (
                        <div className={`divide-y ${group.isToday ? 'divide-emerald-500/20' : 'divide-slate-800/70'}`}>
                          {group.events.map((evt) => {
                            const isSelected = selectedEvent?.id === evt.id;
                            const formattedTime = evt.displayTime;
                            return (
                              <div
                                key={evt.id}
                                onClick={() => setSelectedEvent(evt)}
                                className={`p-3.5 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                  group.isToday
                                    ? isSelected
                                      ? 'bg-emerald-500/25 border-l-4 border-emerald-400'
                                      : 'bg-emerald-500/15 hover:bg-emerald-500/20'
                                    : isSelected
                                    ? 'bg-slate-800/80 border-l-4 border-emerald-400'
                                    : 'hover:bg-slate-850/60'
                                }`}
                              >
                                {/* Left: Time & Event Details */}
                                <div className="flex items-start gap-3">
                                  <div
                                    className={`flex items-center justify-center border px-2.5 py-2 rounded-lg shrink-0 text-center min-w-[64px] ${
                                      group.isToday
                                        ? 'bg-emerald-950/90 border-emerald-500/40'
                                        : 'bg-slate-950 border-slate-800'
                                    }`}
                                  >
                                    <span className="text-xs font-bold text-emerald-400 font-mono">
                                      {formattedTime}
                                    </span>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-100 text-xs">
                                        <CountryFlag code={evt.currency || evt.country} />
                                        <span className="font-mono text-[10px] text-slate-400">{evt.currency}</span>
                                      </span>
                                      <span className="font-semibold text-slate-200 text-xs">
                                        {evt.event}
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 bg-slate-950 border border-slate-800 rounded">
                                        {evt.category}
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                                      <span>
                                        {language === 'fr' ? 'Prévision :' : 'Forecast:'} <strong className="text-slate-300">{evt.forecast}</strong>
                                      </span>
                                      <span>
                                        {language === 'fr' ? 'Actuel :' : 'Actual:'}{' '}
                                        <strong
                                          className={
                                            evt.actual === '-'
                                              ? 'text-slate-500 font-mono'
                                              : evt.bias === 'HAUSSIER' || (evt.bias as string) === 'BULLISH'
                                              ? 'text-emerald-400 font-bold font-mono'
                                              : evt.bias === 'BAISSIER' || (evt.bias as string) === 'BEARISH'
                                              ? 'text-rose-400 font-bold font-mono'
                                              : 'text-slate-200 font-bold font-mono'
                                          }
                                        >
                                          {evt.actual}
                                        </strong>
                                      </span>
                                      <span>
                                        {language === 'fr' ? 'Précédent :' : 'Previous:'} <strong className="text-slate-400">{evt.previous}</strong>
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Right: Impact Badge & Bias */}
                                <div className="flex items-center gap-2 justify-end shrink-0">
                                  <span
                                    className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-md border ${
                                      evt.impact === 'FORT'
                                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                        : evt.impact === 'MOYEN'
                                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                    }`}
                                  >
                                    {evt.impact === 'FORT'
                                      ? (language === 'fr' ? '🔴 Impact Fort' : '🔴 High Impact')
                                      : evt.impact === 'MOYEN'
                                      ? (language === 'fr' ? '🟠 Impact Moyen' : '🟠 Medium Impact')
                                      : (language === 'fr' ? '🟢 Faible' : '🟢 Low Impact')}
                                  </span>

                                  <span
                                    className={`text-[10px] font-mono font-bold px-2 py-1 rounded border ${
                                      evt.bias === 'HAUSSIER' || (evt.bias as string) === 'BULLISH'
                                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                        : evt.bias === 'BAISSIER' || (evt.bias as string) === 'BEARISH'
                                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                        : 'bg-slate-800 text-slate-400 border-slate-700'
                                    }`}
                                  >
                                    {evt.bias}
                                  </span>

                                  <ChevronRight className="w-4 h-4 text-slate-500" />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Detailed Event Inspector (1 Col) */}
        <div className="lg:col-span-1">
          {selectedEvent ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 sm:p-5 shadow-2xl lg:sticky lg:top-20 space-y-4">
              <div>
                <div className="text-xs text-slate-400 font-mono mb-1">
                  {
                    formatWithTimezone(selectedEvent.date, selectedEvent.time, utcOffsetHours, language === 'en' ? 'en' : 'fr')
                      .formattedDate
                  }{' '}
                  {language === 'fr' ? 'à' : 'at'}{' '}
                  {
                    formatWithTimezone(selectedEvent.date, selectedEvent.time, utcOffsetHours, language === 'en' ? 'en' : 'fr')
                      .formattedTime
                  }{' '}
                  <span className="inline-flex items-center gap-1 align-middle ml-1">
                    (<CountryFlag code={selectedEvent.currency || selectedEvent.country} className="w-3.5 h-2.5 rounded-[1px] inline-block" /> {selectedEvent.currency})
                  </span>
                </div>
                <h3 className="font-bold text-slate-100 text-base leading-tight">
                  {selectedEvent.event}
                </h3>
              </div>

              {/* Data numbers summary */}
              <div className="grid grid-cols-3 gap-2 bg-slate-950 p-3 rounded-lg border border-slate-800 text-center font-mono text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Précédent' : 'Previous'}
                  </span>
                  <span className="font-bold text-slate-300">{selectedEvent.previous}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Prévision' : 'Forecast'}
                  </span>
                  <span className="font-bold text-cyan-400">{selectedEvent.forecast}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase block">
                    {language === 'fr' ? 'Actuel' : 'Actual'}
                  </span>
                  <span className="font-bold text-emerald-400">{selectedEvent.actual}</span>
                </div>
              </div>

              {/* General Description */}
              <div className="space-y-1">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                  {language === 'fr' ? 'Description de la donnée :' : 'Data Description:'}
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed bg-slate-950/60 p-3 rounded-lg border border-slate-850">
                  {selectedEvent.description}
                </p>
              </div>

              {/* Asset Specific Trading Impact Breakdown */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
                  <span>{language === 'fr' ? 'Impact Attendu sur les Actifs :' : 'Expected Impact on Assets:'}</span>
                  <span className="text-emerald-400 text-[10px] font-mono">
                    {language === 'fr' ? 'Biais' : 'Bias'} {selectedEvent.bias}
                  </span>
                </h4>

                <div className="space-y-2 text-xs">
                  {/* Crypto */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span>{language === 'fr' ? 'Cryptomonnaies (BTC/ETH) :' : 'Cryptocurrencies (BTC/ETH):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.crypto}
                    </p>
                  </div>

                  {/* Forex */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      <span>Forex (EUR/USD, DXY) :</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.forex}
                    </p>
                  </div>

                  {/* Gold */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-yellow-400" />
                      <span>{language === 'fr' ? 'Matières Premières (Gold XAU/USD) :' : 'Commodities (Gold XAU/USD):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.gold}
                    </p>
                  </div>

                  {/* Stocks */}
                  <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5 text-[11px]">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span>{language === 'fr' ? 'Actions & Indices (S&P500, Nasdaq) :' : 'Stocks & Indices (S&P500, Nasdaq):'}</span>
                    </span>
                    <p className="text-[11px] text-slate-400 leading-normal pl-3.5">
                      {selectedEvent.tradingImpact.stocks}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-slate-400 text-xs">
              {language === 'fr'
                ? "Sélectionnez un événement pour afficher l'analyse d'impact détaillée."
                : 'Select an event to display detailed impact analysis.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
