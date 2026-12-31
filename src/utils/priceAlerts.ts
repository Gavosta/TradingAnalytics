export type PriceAlertCondition = 'ABOVE' | 'BELOW';

export interface PriceAlertRule {
  id: string;
  symbol: string;
  condition: PriceAlertCondition;
  targetPrice: number;
  triggered: boolean;
  createdAt: string;
  triggeredAt?: string;
  triggeredPrice?: number;
  read?: boolean;
}

const STORAGE_KEY = 'trading_app_price_alerts_v1';

export function loadPriceAlerts(): PriceAlertRule[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PriceAlertRule =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.symbol === 'string' &&
        (item.condition === 'ABOVE' || item.condition === 'BELOW') &&
        Number.isFinite(Number(item.targetPrice)) &&
        Number(item.targetPrice) > 0
    );
  } catch {
    return [];
  }
}

export function savePriceAlerts(alerts: PriceAlertRule[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts.slice(0, 50)));
  } catch {
    // ignore storage quota failures
  }
}

/**
 * Pure evaluator returning alerts newly triggered by the supplied live price map
 * along with the updated alert list.
 */
export function evaluateTriggeredAlerts(
  alerts: PriceAlertRule[],
  priceBySymbol: Record<string, number>,
  nowIso: string = new Date().toISOString()
): { updated: PriceAlertRule[]; triggeredNow: PriceAlertRule[] } {
  const triggeredNow: PriceAlertRule[] = [];
  const updated = alerts.map((alert) => {
    if (alert.triggered) return alert;
    const key = alert.symbol.trim().toUpperCase();
    const livePrice = priceBySymbol[key];
    if (!Number.isFinite(livePrice) || livePrice <= 0) return alert;

    const hit =
      (alert.condition === 'ABOVE' && livePrice >= alert.targetPrice) ||
      (alert.condition === 'BELOW' && livePrice <= alert.targetPrice);

    if (!hit) return alert;

    const nextAlert: PriceAlertRule = {
      ...alert,
      triggered: true,
      triggeredAt: nowIso,
      triggeredPrice: livePrice,
      read: false,
    };
    triggeredNow.push(nextAlert);
    return nextAlert;
  });

  return { updated, triggeredNow };
}
