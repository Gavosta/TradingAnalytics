import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPriceDetailed, calculatePriceScaleTicks } from './priceFormatter';

describe('priceFormatter', () => {
  it('formats numbers with space thousands separator and decimal comma', () => {
    assert.equal(formatPriceDetailed(4055.24, 2), '4 055,24');
    assert.equal(formatPriceDetailed(1234567.8, 2), '1 234 567,80');
    assert.equal(formatPriceDetailed(1.08452, 5), '1,08452');
    assert.equal(formatPriceDetailed(NaN, 2), '0,00');
  });

  it('computes clean evenly spaced price scale ticks', () => {
    const ticks = calculatePriceScaleTicks(4050, 4060, 2, 10);
    assert.ok(ticks.length > 0);
    assert.ok(ticks[0].price >= 4050);
    assert.ok(ticks[ticks.length - 1].price <= 4060);
    assert.equal(calculatePriceScaleTicks(100, 100, 2, 5).length, 0);
  });
});
