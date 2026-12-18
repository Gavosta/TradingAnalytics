import { MacroEvent } from '../components/EconomicDataSection';
import { getApiUrl } from '../utils/apiConfig';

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

/**
 * Fetches real Forex Factory & live macro events from backend proxy or direct FairEconomy JSON feed
 */
export async function fetchForexFactoryEvents(forceRefresh = false): Promise<{ events: MacroEvent[]; source: string; syncedAt: string }> {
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
        const sourceLabel =
          data.source === 'live_forex_factory'
            ? 'Forex Factory Officiel + Temps Réel'
            : 'Calendrier Économique Live (Temps Réel)';
        return {
          events: parseForexFactoryData(data.events),
          source: sourceLabel,
          syncedAt: data.syncedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // try direct public feeds
  }

  // 2. Direct external FairEconomy Forex Factory feed (keyless public CDN fallback)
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
      if (!res.ok) continue;
      const raw: ForexFactoryRawEvent[] = await res.json();
      if (Array.isArray(raw) && raw.length > 0) {
        return {
          events: parseForexFactoryData(raw),
          source: 'Forex Factory Direct Feed',
          syncedAt: new Date().toISOString(),
        };
      }
    } catch {
      // try next
    }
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

    const dayDisplay = dt.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });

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
