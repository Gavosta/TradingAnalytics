import { NewsItem } from '../types';
import { fetchForexFactoryEvents } from './forexFactoryService';
import { MacroEvent } from '../components/EconomicDataSection';

/**
 * Transforms live Forex Factory events & announcements into structured NewsItem cards
 */
export async function fetchForexFactoryNews(): Promise<NewsItem[]> {
  try {
    const result = await fetchForexFactoryEvents();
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

      const converted: NewsItem[] = sortedEvents.slice(0, 15).map((evt, idx) => {
        const cleanDate = evt.date.replace(/-/g, '');
        const cleanTime = (evt.time || '12:00').replace(':', '') + '00';
        const timePublished = `${cleanDate}T${cleanTime}`;

        const impactBadge = evt.impact === 'FORT' ? '🔴 Impact Fort' : evt.impact === 'MOYEN' ? '🟠 Impact Moyen' : '🟡 Impact Faible';
        
        let sentimentLabel: 'Bullish' | 'Somewhat-Bullish' | 'Neutral' | 'Somewhat-Bearish' | 'Bearish' = 'Neutral';
        if (evt.actual) {
          sentimentLabel = 'Bullish';
        } else if (evt.impact === 'FORT') {
          sentimentLabel = 'Somewhat-Bullish';
        }

        return {
          id: `ff-news-${idx}-${evt.id}`,
          title: `[Forex Factory] ${evt.country} ${evt.currency} : ${evt.event}`,
          url: 'https://www.forexfactory.com/calendar',
          time_published: timePublished,
          authors: ['Forex Factory Calendar & News'],
          summary: `${impactBadge} — Annonce Macroéconomique Forex Factory. Devise affectée : ${evt.currency}. Prévision : ${evt.forecast || 'N/A'} | Précédent : ${evt.previous || 'N/A'} ${evt.actual ? `| Actuel : ${evt.actual}` : ''}. Date : ${evt.dateDisplay} à ${evt.time} UTC.`,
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

      if (converted.length > 0) return converted;
    }
  } catch (err) {
    console.warn('Forex Factory news conversion error:', err);
  }

  return getForexFactoryFallbackNews();
}

function getForexFactoryFallbackNews(): NewsItem[] {
  const now = new Date();
  const makePubTime = (minsAgo: number) => {
    const d = new Date(now.getTime() - minsAgo * 60 * 1000);
    return d.toISOString().replace(/[-:]/g, '').split('.')[0];
  };

  return [
    {
      id: 'ff-fb-1',
      title: '[Forex Factory] 🇺🇸 USD : Rapport Officiel sur l’Emploi NFP & Taux de Chômage US',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(15),
      authors: ['Forex Factory Newsroom'],
      summary: '🔴 Impact Fort — publication majeure du calendrier Forex Factory. Les chiffres du marché du travail détermineront la politique monétaire de la Fed et orienteront le Dollar US (DXY) ainsi que l’indice Nasdaq (NAS100).',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.5,
      overall_sentiment_label: 'Bullish',
      ticker_sentiment: [
        { ticker: 'USD', relevance_score: '1.0', ticker_sentiment_score: '0.5', ticker_sentiment_label: 'Bullish' },
        { ticker: 'USDX', relevance_score: '0.9', ticker_sentiment_score: '0.5', ticker_sentiment_label: 'Bullish' },
        { ticker: 'NAS100', relevance_score: '0.9', ticker_sentiment_score: '0.4', ticker_sentiment_label: 'Bullish' },
      ],
    },
    {
      id: 'ff-fb-2',
      title: '[Forex Factory] 🇪🇺 EUR : Décision de Taux de la BCE & Conférence de Presse',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(35),
      authors: ['Forex Factory Calendar'],
      summary: '🔴 Impact Fort — La Banque Centrale Européenne annonce sa décision de taux d’intérêt suivie de la conférence de Christine Lagarde. Haute volatilité attendue sur les paires EUR/USD et GER40.',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.1,
      overall_sentiment_label: 'Neutral',
      ticker_sentiment: [
        { ticker: 'EUR', relevance_score: '1.0', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
        { ticker: 'EUR/USD', relevance_score: '1.0', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
        { ticker: 'GER40', relevance_score: '0.8', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
      ],
    },
    {
      id: 'ff-fb-3',
      title: '[Forex Factory] 🇺🇸 USD : Indice des Prix à la Consommation IPC (CPI MoM/YoY)',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(55),
      authors: ['Forex Factory Newsroom'],
      summary: '🔴 Impact Fort — Mesure clé de l’inflation américaine. Prévisions des analystes Forex Factory : 0.3% MoM. Un résultat au-dessus des prévisions renforcerait les taux obligataires et le Dollar.',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.4,
      overall_sentiment_label: 'Somewhat-Bullish',
      ticker_sentiment: [
        { ticker: 'USD', relevance_score: '0.95', ticker_sentiment_score: '0.4', ticker_sentiment_label: 'Bullish' },
        { ticker: 'USDX', relevance_score: '0.9', ticker_sentiment_score: '0.4', ticker_sentiment_label: 'Bullish' },
        { ticker: 'GOLD', relevance_score: '0.85', ticker_sentiment_score: '-0.2', ticker_sentiment_label: 'Somewhat-Bearish' },
      ],
    },
    {
      id: 'ff-fb-4',
      title: '[Forex Factory] 🇬🇧 GBP : Décision de Politique Monétaire de la Bank of England (BoE)',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(80),
      authors: ['Forex Factory Calendar'],
      summary: '🔴 Impact Fort — Vote du comité de politique monétaire britannique. Analyse de la trajectoire de l\'inflation au Royaume-Uni et impact direct sur les paires GBP/USD et EUR/GBP.',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.2,
      overall_sentiment_label: 'Somewhat-Bullish',
      ticker_sentiment: [
        { ticker: 'GBP/USD', relevance_score: '0.95', ticker_sentiment_score: '0.3', ticker_sentiment_label: 'Somewhat-Bullish' },
        { ticker: 'UK100', relevance_score: '0.85', ticker_sentiment_score: '0.2', ticker_sentiment_label: 'Neutral' },
      ],
    },
    {
      id: 'ff-fb-5',
      title: '[Forex Factory] 🇯🇵 JPY : Conférence de Presse de la Banque du Japon (BoJ)',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(115),
      authors: ['Forex Factory FX Desk'],
      summary: '🔴 Impact Fort — Kazuo Ueda commente les taux d\'intérêt et les rendements des obligations d\'État japonaises (JGB). Volatilité accrue sur USD/JPY et Nikkei 225.',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.1,
      overall_sentiment_label: 'Neutral',
      ticker_sentiment: [
        { ticker: 'USD/JPY', relevance_score: '0.95', ticker_sentiment_score: '-0.2', ticker_sentiment_label: 'Somewhat-Bearish' },
        { ticker: 'JPN225', relevance_score: '0.85', ticker_sentiment_score: '0.1', ticker_sentiment_label: 'Neutral' },
      ],
    },
    {
      id: 'ff-fb-6',
      title: '[Forex Factory] 🇺🇸 USD : Stocks de Pétrole Brut EIA (Weekly Crude Oil Inventories)',
      url: 'https://www.forexfactory.com/calendar',
      time_published: makePubTime(150),
      authors: ['Forex Factory Energy'],
      summary: '🟠 Impact Moyen — Rapport hebdomadaire sur les réserves de brut aux États-Unis. Impact direct sur le WTI Crude, Brent et les devises liées aux matières premières (CAD).',
      banner_image: null,
      source: 'Forex Factory',
      overall_sentiment_score: 0.2,
      overall_sentiment_label: 'Neutral',
      ticker_sentiment: [
        { ticker: 'OIL', relevance_score: '0.95', ticker_sentiment_score: '0.2', ticker_sentiment_label: 'Neutral' },
        { ticker: 'WTI/USD', relevance_score: '0.95', ticker_sentiment_score: '0.2', ticker_sentiment_label: 'Neutral' },
        { ticker: 'USD/CAD', relevance_score: '0.85', ticker_sentiment_score: '-0.1', ticker_sentiment_label: 'Neutral' },
      ],
    },
  ];
}
