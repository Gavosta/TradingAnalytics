import { NewsItem } from '../types';
import { fetchForexFactoryEvents } from './forexFactoryService';
import { MacroEvent } from '../components/EconomicDataSection';

/**
 * Transforms live Forex Factory events & announcements into structured NewsItem cards (zero synthetic fallback)
 */
export async function fetchForexFactoryNews(forceRefresh = false): Promise<NewsItem[]> {
  try {
    const result = await fetchForexFactoryEvents(forceRefresh);
    const events: MacroEvent[] | null = result?.events || null;
    if (events && events.length > 0) {
      const now = new Date();
      const nowMs = now.getTime();
      const nowLocalIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

      const getEventLocalDate = (evt: MacroEvent): Date => {
        if (evt.timestampMs) return new Date(evt.timestampMs);
        const [yr, mo, dy] = evt.date.split('-').map((n) => parseInt(n, 10));
        const [hr, mn] = (evt.time || '12:00').split(':').map((n) => parseInt(n, 10));
        return new Date(Date.UTC(yr || 2026, (mo || 1) - 1, dy || 1, hr || 0, mn || 0));
      };

      const toLocalIso = (d: Date) =>
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      // Keep only announcements within [-24h, +24h] of now so the live news feed stays accurate
      const recentEvents = events.filter((evt) => {
        const ms = getEventLocalDate(evt).getTime();
        return Math.abs(ms - nowMs) <= 24 * 3600_000;
      });
      const pool = recentEvents.length > 0 ? recentEvents : events.slice(0, 10);

      // Sort: Today & High impact first, then closest to now
      const sortedEvents = [...pool].sort((a, b) => {
        const impactScore: Record<string, number> = { FORT: 3, MOYEN: 2, FAIBLE: 1 };
        const dtA = getEventLocalDate(a);
        const dtB = getEventLocalDate(b);
        const scoreA = (impactScore[a.impact] || 1) + (toLocalIso(dtA) === nowLocalIso ? 10 : 0);
        const scoreB = (impactScore[b.impact] || 1) + (toLocalIso(dtB) === nowLocalIso ? 10 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return Math.abs(dtA.getTime() - nowMs) - Math.abs(dtB.getTime() - nowMs);
      });

      return sortedEvents.slice(0, 12).map((evt, idx) => {
        const localDt = getEventLocalDate(evt);
        const timePublished = localDt.toISOString();
        const localDateDisplay = localDt.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short' });
        const localTimeDisplay = localDt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

        const impactBadge = evt.impact === 'FORT' ? '🔴 Impact Fort' : evt.impact === 'MOYEN' ? '🟠 Impact Moyen' : '🟡 Impact Faible';
        const hasActual = Boolean(evt.actual && evt.actual !== '-');

        let sentimentLabel: 'Bullish' | 'Somewhat-Bullish' | 'Neutral' | 'Somewhat-Bearish' | 'Bearish' = 'Neutral';
        if (hasActual) {
          sentimentLabel = evt.bias === 'BAISSIER' ? 'Bearish' : evt.bias === 'HAUSSIER' ? 'Bullish' : 'Neutral';
        } else if (evt.impact === 'FORT') {
          sentimentLabel = 'Somewhat-Bullish';
        }

        return {
          id: `ff-news-${idx}-${evt.id}`,
          title: `[Forex Factory] ${evt.country} ${evt.currency} : ${evt.event}`,
          url: 'https://www.forexfactory.com/calendar',
          time_published: timePublished,
          authors: ['Forex Factory Calendar & News'],
          summary: `${impactBadge} — Annonce Macroéconomique Forex Factory. Devise affectée : ${evt.currency}. Prévision : ${evt.forecast || 'N/A'} | Précédent : ${evt.previous || 'N/A'}${hasActual ? ` | Actuel : ${evt.actual}` : ''}. Date : ${localDateDisplay} à ${localTimeDisplay}.`,
          banner_image: null,
          source: 'Forex Factory',
          overall_sentiment_score: evt.impact === 'FORT' ? 0.4 : 0.1,
          overall_sentiment_label: sentimentLabel,
          ticker_sentiment: [
            { ticker: evt.currency, relevance_score: '0.95', ticker_sentiment_score: '0.3', ticker_sentiment_label: sentimentLabel },
            { ticker: 'EUR/USD', relevance_score: '0.7', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
          ],
        };
      });
    }
  } catch (err) {
    console.warn('Forex Factory news conversion error:', err);
  }

  return [];
}
