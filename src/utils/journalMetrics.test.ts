import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeJournalPerformance } from './journalMetrics';
import type { TradingJournalEntry } from '../types';

function makeTrade(overrides: Partial<TradingJournalEntry>): TradingJournalEntry {
  return {
    id: 't1',
    date: '2026-12-01',
    symbol: 'EUR/USD',
    type: 'BUY',
    lotSize: 1,
    pips: 10,
    entryPrice: 1.08,
    exitPrice: 1.081,
    pnl: 100,
    status: 'WIN',
    screenshots: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('journalMetrics', () => {
  it('computes net PnL, win rate, profit factor, payoff ratio, and max drawdown', () => {
    const entries: TradingJournalEntry[] = [
      makeTrade({ id: '1', date: '2026-12-01', pnl: 500, status: 'WIN' }),
      makeTrade({ id: '2', date: '2026-12-02', pnl: -200, status: 'LOSS' }),
      makeTrade({ id: '3', date: '2026-12-03', pnl: -100, status: 'LOSS' }),
      makeTrade({ id: '4', date: '2026-12-04', pnl: 400, status: 'WIN' }),
      makeTrade({ id: '5', date: '2026-12-05', pnl: 0, status: 'BREAKEVEN' }),
      makeTrade({ id: '6', date: '2026-12-06', pnl: 999, status: 'OPEN' }),
    ];

    const summary = computeJournalPerformance(entries);
    assert.equal(summary.totalTrades, 6);
    assert.equal(summary.closedTrades, 5);
    assert.equal(summary.openTrades, 1);
    assert.equal(summary.wins, 2);
    assert.equal(summary.losses, 2);
    assert.equal(summary.breakeven, 1);
    assert.equal(summary.winRatePct, 50);
    assert.equal(summary.netPnl, 600);
    assert.equal(summary.grossProfit, 900);
    assert.equal(summary.grossLoss, 300);
    assert.equal(summary.profitFactor, 3);
    assert.equal(summary.avgWin, 450);
    assert.equal(summary.avgLoss, 150);
    assert.equal(summary.avgPayoffRatio, 3);
    assert.equal(summary.maxDrawdown, 300);
    assert.equal(summary.equityCurve.length, 5);
  });

  it('handles empty journal safely', () => {
    const summary = computeJournalPerformance([]);
    assert.equal(summary.totalTrades, 0);
    assert.equal(summary.winRatePct, 0);
    assert.equal(summary.maxDrawdown, 0);
    assert.equal(summary.avgPayoffRatio, null);
  });
});
