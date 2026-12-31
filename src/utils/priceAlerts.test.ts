import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTriggeredAlerts, type PriceAlertRule } from './priceAlerts';

describe('priceAlerts', () => {
  it('triggers ABOVE and BELOW alerts once without re-triggering already fired rules', () => {
    const alerts: PriceAlertRule[] = [
      { id: '1', symbol: 'BTC/USD', condition: 'ABOVE', targetPrice: 95000, triggered: false, createdAt: '2026-12-01T00:00:00Z' },
      { id: '2', symbol: 'EUR/USD', condition: 'BELOW', targetPrice: 1.07, triggered: false, createdAt: '2026-12-01T00:00:00Z' },
      { id: '3', symbol: 'AAPL', condition: 'ABOVE', targetPrice: 200, triggered: true, createdAt: '2026-12-01T00:00:00Z' },
      { id: '4', symbol: 'GOLD', condition: 'BELOW', targetPrice: 2500, triggered: false, createdAt: '2026-12-01T00:00:00Z' },
    ];

    const { updated, triggeredNow } = evaluateTriggeredAlerts(
      alerts,
      { 'BTC/USD': 96200, 'EUR/USD': 1.08, AAPL: 250, GOLD: 2490 },
      '2026-12-31T12:00:00.000Z'
    );

    assert.equal(triggeredNow.length, 2);
    assert.deepEqual(
      triggeredNow.map((a) => a.id),
      ['1', '4']
    );
    assert.equal(updated.find((a) => a.id === '1')?.triggered, true);
    assert.equal(updated.find((a) => a.id === '1')?.triggeredAt, '2026-12-31T12:00:00.000Z');
    assert.equal(updated.find((a) => a.id === '2')?.triggered, false);

    // Second pass must not re-fire
    const second = evaluateTriggeredAlerts(updated, { 'BTC/USD': 97000, GOLD: 2400 });
    assert.equal(second.triggeredNow.length, 0);
  });
});
