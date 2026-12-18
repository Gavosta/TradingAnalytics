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
      const nowIso = new Date().toISOString().slice(0, 10);

      // Sort: High impact (FORT) first, then medium impact (MOYEN), then date close to today
      const sortedEvents = [...events].sort((a, b) => {
        const impactScore: Record<string, number> = { FORT: 3, MOYEN: 2, FAIBLE: 1 };
        const scoreA = (impactScore[a.impact] || 1) + (a.date === nowIso ? 10 : 0);
        const scoreB = (impactScore[b.impact] || 1) + (b.date === nowIso ? 10 : 0);
        return scoreB - scoreA;
      });

      return sortedEvents.slice(0, 15).map((evt, idx) => {
        const cleanDate = evt.date.replace(/-/g, '');
        const cleanTime = (evt.time || '12:00').replace(':', '') + '00';
        const timePublished = `${cleanDate}T${cleanTime}`;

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
          summary: `${impactBadge} — Annonce Macroéconomique Forex Factory. Devise affectée : ${evt.currency}. Prévision : ${evt.forecast || 'N/A'} | Précédent : ${evt.previous || 'N/A'}${hasActual ? ` | Actuel : ${evt.actual}` : ''}. Date : ${evt.dateDisplay} à ${evt.time} UTC.`,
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
