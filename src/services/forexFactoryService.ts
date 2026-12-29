import { MacroEvent } from '../components/EconomicDataSection';
import { getApiUrl } from '../utils/apiConfig';
import { fetchNativeEconomicCalendar, shouldUseNativeDirectFeeds } from './nativeApiFallback';

export interface ForexFactoryRawEvent {
  title: string;
  country: string; // "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "CNY"
  date: string; // ISO String, e.g. "2026-12-17T08:30:00-05:00" or "2026-12-17T13:30:00.000Z"
  impact: 'High' | 'Medium' | 'Low' | 'Non-Economic' | 'Holiday';
  forecast?: string;
  previous?: string;
  actual?: string;
  sourceProvider?: string;
}

export const COUNTRY_MAP: Record<string, { flag: string; currency: string; name: string }> = {
  USD: { flag: '🇺🇸 US', currency: 'USD', name: 'États-Unis' },
  EUR: { flag: '🇪🇺 EU', currency: 'EUR', name: 'Zone Euro' },
  GBP: { flag: '🇬🇧 UK', currency: 'GBP', name: 'Royaume-Uni' },
  JPY: { flag: '🇯🇵 JP', currency: 'JPY', name: 'Japon' },
  CAD: { flag: '🇨🇦 CA', currency: 'CAD', name: 'Canada' },
  AUD: { flag: '🇦🇺 AU', currency: 'AUD', name: 'Australie' },
  NZD: { flag: '🇳🇿 NZ', currency: 'NZD', name: 'Nouvelle-Zélande' },
  CHF: { flag: '🇨🇭 CH', currency: 'CHF', name: 'Suisse' },
  CNY: { flag: '🇨🇳 CN', currency: 'CNY', name: 'Chine' },
};

const FF_CLIENT_CACHE_KEY = 'trading_app_last_ff_events_v1';

function saveOfficialFFCache(events: MacroEvent[], syncedAt: string) {
  try {
    localStorage.setItem(FF_CLIENT_CACHE_KEY, JSON.stringify({ events, syncedAt, savedAt: Date.now() }));
  } catch {
    // ignore storage errors
  }
}

function loadOfficialFFCache(): { events: MacroEvent[]; syncedAt: string } | null {
  try {
    const raw = localStorage.getItem(FF_CLIENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.events) && parsed.events.length > 0 && Date.now() - Number(parsed.savedAt || 0) < 24 * 3600_000) {
      return { events: parsed.events, syncedAt: parsed.syncedAt || new Date().toISOString() };
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Fetches real Forex Factory & live macro events from backend proxy or direct FairEconomy JSON feed.
 * Always prioritizes official Forex Factory events so dates & counts match forexfactory.com exactly.
 */
export async function fetchForexFactoryEvents(forceRefresh = false): Promise<{ events: MacroEvent[]; source: string; syncedAt: string }> {
  let serverTVFallback: { events: MacroEvent[]; syncedAt: string } | null = null;

  // 1. Inside standalone native Capacitor APK (no VITE_API_BASE_URL), fetch directly via CapacitorHttp
  if (shouldUseNativeDirectFeeds()) {
    try {
      const data = await fetchNativeEconomicCalendar(forceRefresh);
      if (Array.isArray(data.events) && data.events.length > 0) {
        const parsed = parseForexFactoryData(data.events);
        const syncedAt = data.syncedAt || new Date().toISOString();
        saveOfficialFFCache(parsed, syncedAt);
        return {
          events: parsed,
          source:
            data.source === 'live_forex_factory'
              ? 'Forex Factory Officiel + Temps Réel'
              : 'Calendrier Économique Live (Temps Réel)',
          syncedAt,
        };
      }
    } catch {
      // fall through to cache
    }
  } else {
    // 1. Try local server API route first (aggregates Forex Factory official feed + TradingView live actuals)
    try {
      const res = await fetch(getApiUrl(`/api/economic-calendar${forceRefresh ? '?refresh=1' : ''}`), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined,
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.events) && data.events.length > 0) {
        const parsed = parseForexFactoryData(data.events);
        const syncedAt = data.syncedAt || new Date().toISOString();
        if (data.source === 'live_forex_factory') {
          saveOfficialFFCache(parsed, syncedAt);
          return {
            events: parsed,
            source: 'Forex Factory Officiel + Temps Réel',
            syncedAt,
          };
        }
        serverTVFallback = { events: parsed, syncedAt };
      }
    }
    } catch {
      // try direct public feeds
    }
  }

  // 2. Direct external FairEconomy Forex Factory feed from user browser IP (keyless fallback when server IP is rate-limited)
  const directEvents: ForexFactoryRawEvent[] = [];
  const urls = [
    'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
    'https://nfs.faireconomy.media/ff_calendar_nextweek.json',
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: forceRefresh ? 'reload' : 'no-cache',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(5000) : undefined,
      });
      if (!res.ok) break;
      const raw: ForexFactoryRawEvent[] = await res.json();
      if (Array.isArray(raw) && raw.length > 0) {
        directEvents.push(...raw);
      }
    } catch {
      break;
    }
  }

  if (directEvents.length > 0) {
    const parsed = parseForexFactoryData(directEvents);
    const syncedAt = new Date().toISOString();
    saveOfficialFFCache(parsed, syncedAt);
    return {
      events: parsed,
      source: 'Forex Factory Officiel + Temps Réel',
      syncedAt,
    };
  }

  // 3. Last verified official Forex Factory snapshot saved in browser cache (prevents noisy Redbook/TradingView drift during 429 cooldown)
  const cachedOfficial = loadOfficialFFCache();
  if (cachedOfficial) {
    return {
      events: cachedOfficial.events,
      source: 'Forex Factory Officiel (Cache récent)',
      syncedAt: cachedOfficial.syncedAt,
    };
  }

  // 4. Final fallback: TradingView live calendar if no official FF snapshot exists yet
  if (serverTVFallback) {
    return {
      events: serverTVFallback.events,
      source: 'Calendrier Économique Live (Temps Réel)',
      syncedAt: serverTVFallback.syncedAt,
    };
  }

  return {
    events: [],
    source: 'Flux Forex Factory temporairement indisponible',
    syncedAt: new Date().toISOString(),
  };
}

export function parseForexFactoryData(rawEvents: ForexFactoryRawEvent[]): MacroEvent[] {
  const events: MacroEvent[] = [];

  rawEvents.forEach((item, index) => {
    if (!item.title || item.impact === 'Non-Economic' || item.impact === 'Holiday') return;

    const dt = new Date(item.date);
    if (isNaN(dt.getTime())) return;

    // Store strictly in UTC YYYY-MM-DD & HH:mm so formatWithTimezone shifts accurately into any user timezone
    const utcYear = dt.getUTCFullYear();
    const utcMonth = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const utcDay = String(dt.getUTCDate()).padStart(2, '0');
    const dateStr = `${utcYear}-${utcMonth}-${utcDay}`;

    const utcHours = String(dt.getUTCHours()).padStart(2, '0');
    const utcMinutes = String(dt.getUTCMinutes()).padStart(2, '0');
    const timeStr = `${utcHours}:${utcMinutes}`;

    const countryCode = String(item.country || 'USD').toUpperCase();
    const countryInfo = COUNTRY_MAP[countryCode] || {
      flag: `🏳️ ${countryCode}`,
      currency: countryCode,
      name: countryCode,
    };

    let impactLevel: 'FORT' | 'MOYEN' | 'FAIBLE' = 'FAIBLE';
    if (item.impact === 'High') impactLevel = 'FORT';
    else if (item.impact === 'Medium') impactLevel = 'MOYEN';

    // Categorization
    const titleLower = item.title.toLowerCase();
    let category: MacroEvent['category'] = 'Commerce / Indice';
    if (titleLower.includes('cpi') || titleLower.includes('ppi') || titleLower.includes('pce') || titleLower.includes('inflation') || titleLower.includes('prix') || titleLower.includes('price')) {
      category = 'Inflation';
    } else if (titleLower.includes('rate') || titleLower.includes('fomc') || titleLower.includes('ecb') || titleLower.includes('bce') || titleLower.includes('boj') || titleLower.includes('boe') || titleLower.includes('monetary') || titleLower.includes('taux') || titleLower.includes('mpc')) {
      category = 'Taux Directeurs';
    } else if (titleLower.includes('payroll') || titleLower.includes('employment') || titleLower.includes('unemployment') || titleLower.includes('jobs') || titleLower.includes('adp') || titleLower.includes('claims') || titleLower.includes('emploi') || titleLower.includes('chômage')) {
      category = 'Emploi';
    } else if (titleLower.includes('gdp') || titleLower.includes('pib') || titleLower.includes('growth') || titleLower.includes('croissance') || titleLower.includes('retail sales')) {
      category = 'Croissance / PIB';
    }

    const dayDisplay = dt.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });

    const forecastVal = item.forecast && String(item.forecast).trim() !== '' ? String(item.forecast).trim() : '-';
    const actualVal = item.actual && String(item.actual).trim() !== '' ? String(item.actual).trim() : '-';
    const previousVal = item.previous && String(item.previous).trim() !== '' ? String(item.previous).trim() : '-';

    // Determine market bias from actual vs forecast (or previous if no forecast)
    let bias: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE' = 'NEUTRE';
    const compareTarget = forecastVal !== '-' ? forecastVal : previousVal;
    if (actualVal !== '-' && compareTarget !== '-') {
      const actNum = parseFloat(actualVal.replace(/[^0-9.-]/g, ''));
      const fcNum = parseFloat(compareTarget.replace(/[^0-9.-]/g, ''));
      if (!isNaN(actNum) && !isNaN(fcNum)) {
        if (titleLower.includes('unemployment') || titleLower.includes('claims') || titleLower.includes('chômage')) {
          bias = actNum < fcNum ? 'HAUSSIER' : actNum > fcNum ? 'BAISSIER' : 'NEUTRE';
        } else {
          bias = actNum > fcNum ? 'HAUSSIER' : actNum < fcNum ? 'BAISSIER' : 'NEUTRE';
        }
      }
    }

    const providerText = item.sourceProvider === 'tradingview' ? 'Calendrier Macro Temps Réel' : 'Forex Factory';

    events.push({
      id: `ff-live-${dateStr}-${timeStr}-${index}-${countryInfo.currency}`,
      date: dateStr,
      dateDisplay: dayDisplay,
      time: timeStr,
      timestampMs: dt.getTime(),
      country: countryInfo.flag,
      currency: countryInfo.currency,
      event: item.title,
      category,
      impact: impactLevel,
      forecast: forecastVal,
      actual: actualVal,
      previous: previousVal,
      bias,
      period: 'week',
      description: `Donnée officielle ${providerText} : ${item.title} (${countryInfo.name} - ${countryInfo.currency}).`,
      tradingImpact: {
        crypto: `Volatilité attendue sur BTC et Altcoins lors de la publication de ${item.title}.`,
        forex: `Impact direct sur les paires ${countryInfo.currency}.`,
        gold: `Fluctuations possibles sur XAU/USD (Or) en réaction aux chiffres.`,
        stocks: `Catalyseur pour les indices boursiers (${countryInfo.currency === 'USD' ? 'S&P 500, Nasdaq' : 'Indices régionaux'}).`,
      },
    });
  });

  return events;
}
