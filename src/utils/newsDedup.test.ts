import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  deduplicateNewsWithLanguagePriority,
  getNewsCanonicalImageKey,
  getNewsCanonicalSlugKey,
  getNewsCanonicalTitleKey,
  inferItemLang,
} from './newsDedup';
import type { NewsItem } from '../types';

function makeItem(overrides: Partial<NewsItem>): NewsItem {
  return {
    id: 'test-1',
    title: 'Sample financial headline',
    url: 'https://example.com/news/sample-financial-headline-today',
    time_published: '2026-12-31T10:00:00.000Z',
    authors: ['Desk'],
    summary: 'Summary',
    banner_image: null,
    source: 'Example',
    overall_sentiment_score: 0,
    overall_sentiment_label: 'Neutral',
    ticker_sentiment: [],
    ...overrides,
  };
}

describe('newsDedup', () => {
  it('infers French vs English language accurately', () => {
    assert.equal(
      inferItemLang({ title: 'Le marché des actions progresse en hausse', source: 'Le Monde', url: 'https://www.lemonde.fr/eco' }),
      'fr'
    );
    assert.equal(
      inferItemLang({ title: 'Stock futures climb ahead of Fed decision', source: 'CNBC', url: 'https://cnbc.com/markets' }),
      'en'
    );
  });

  it('normalizes title, image, and slug keys safely', () => {
    assert.equal(getNewsCanonicalTitleKey('L’Or bondit à un sommet !'), 'lorbonditaunsommet');
    assert.equal(getNewsCanonicalImageKey('https://www.cdn.example.com/images/default.png'), '');
    assert.equal(
      getNewsCanonicalImageKey('https://www.cdn.example.com/photos/2026/bitcoin-rally-chart.jpg'),
      'img:cdn.example.com/photos/2026/bitcoin-rally-chart.jpg'
    );
    assert.equal(
      getNewsCanonicalSlugKey('https://news.google.com/rss/articles/some-long-hyphenated-slug-here'),
      ''
    );
  });

  it('deduplicates cross-language stories and prioritizes preferredLang while keeping banner image', () => {
    const enItem = makeItem({
      id: 'en-1',
      lang: 'en',
      title: 'Bitcoin rallies above key resistance level',
      url: 'https://cointelegraph.com/news/bitcoin-rallies-above-key-resistance-level',
      banner_image: 'https://images.cointelegraph.com/images/bitcoin-rally-resistance-2026.jpg',
    });
    const frItem = makeItem({
      id: 'fr-1',
      lang: 'fr',
      title: 'Bitcoin bondit au-dessus de la résistance clé',
      url: 'https://fr.cointelegraph.com/news/bitcoin-bondit-resistance-cle',
      banner_image: 'https://images.cointelegraph.com/images/bitcoin-rally-resistance-2026.jpg',
    });

    const deduped = deduplicateNewsWithLanguagePriority([enItem, frItem], 'fr', (i) =>
      new Date(i.time_published).getTime()
    );
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].lang, 'fr');
    assert.ok(deduped[0].banner_image);
  });
});
