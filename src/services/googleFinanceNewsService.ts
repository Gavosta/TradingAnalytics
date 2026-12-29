import { NewsItem } from '../types';
import { getApiUrl } from '../utils/apiConfig';
import { fetchNativeNews, shouldUseNativeDirectFeeds } from './nativeApiFallback';

/**
 * Fetch real Google Finance & Market News via server RSS proxy or native CapacitorHttp (100% live, zero synthetic fallback)
 */
export async function fetchGoogleFinanceNews(tickers: string[] = [], forceRefresh = false): Promise<NewsItem[]> {
  try {
    let items: NewsItem[] = [];
    if (shouldUseNativeDirectFeeds()) {
      const payload = await fetchNativeNews({
        tickers: tickers.length > 0 ? tickers.slice(0, 5).join(',') : undefined,
        forceRefresh,
      });
      items = Array.isArray(payload?.items) ? payload.items : [];
    } else {
      const params = new URLSearchParams();
      if (tickers.length > 0) params.set('tickers', tickers.slice(0, 5).join(','));
      if (forceRefresh) params.set('refresh', '1');
      const qs = params.toString();
      const res = await fetch(getApiUrl(`/api/news${qs ? `?${qs}` : ''}`), {
        cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(7000) : undefined,
      });
      if (!res.ok) return [];
      const data = await res.json();
      items = Array.isArray(data?.items) ? data.items : [];
    }
    return items.filter((item) => (item.source || '').toLowerCase().includes('google'));
  } catch {
    return [];
  }
}
