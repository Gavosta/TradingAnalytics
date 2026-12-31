import type { TradingJournalEntry } from '../types';

export interface JournalPerformanceSummary {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRatePct: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  avgWin: number;
  avgLoss: number;
  avgPayoffRatio: number | null;
  maxDrawdown: number;
  equityCurve: Array<{ date: string; equity: number }>;
}

/**
 * Computes closed-trade performance metrics and equity drawdown from journal entries.
 */
export function computeJournalPerformance(
  entries: TradingJournalEntry[]
): JournalPerformanceSummary {
  const sorted = [...entries].sort((a, b) => {
    const dateCmp = String(a.date || '').localeCompare(String(b.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });

  let wins = 0;
  let losses = 0;
  let breakeven = 0;
  let openTrades = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let netPnl = 0;
  let peakEquity = 0;
  let maxDrawdown = 0;
  const equityCurve: Array<{ date: string; equity: number }> = [];

  for (const entry of sorted) {
    if (entry.status === 'OPEN') {
      openTrades += 1;
      continue;
    }

    const pnl = Number.isFinite(Number(entry.pnl)) ? Number(entry.pnl) : 0;
    netPnl += pnl;

    if (entry.status === 'WIN' || (entry.status !== 'LOSS' && entry.status !== 'BREAKEVEN' && pnl > 0)) {
      wins += 1;
      if (pnl > 0) grossProfit += pnl;
    } else if (entry.status === 'LOSS' || (entry.status !== 'BREAKEVEN' && pnl < 0)) {
      losses += 1;
      if (pnl < 0) grossLoss += Math.abs(pnl);
    } else {
      breakeven += 1;
    }

    if (netPnl > peakEquity) {
      peakEquity = netPnl;
    }
    const drawdown = peakEquity - netPnl;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }

    equityCurve.push({
      date: entry.date,
      equity: Number(netPnl.toFixed(2)),
    });
  }

  const closedTrades = wins + losses + breakeven;
  const decisiveTrades = wins + losses;
  const winRatePct = decisiveTrades > 0 ? Number(((wins / decisiveTrades) * 100).toFixed(1)) : 0;
  const avgWin = wins > 0 ? Number((grossProfit / wins).toFixed(2)) : 0;
  const avgLoss = losses > 0 ? Number((grossLoss / losses).toFixed(2)) : 0;
  const profitFactor =
    grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? null : 0;
  const avgPayoffRatio = avgLoss > 0 ? Number((avgWin / avgLoss).toFixed(2)) : null;

  return {
    totalTrades: entries.length,
    closedTrades,
    openTrades,
    wins,
    losses,
    breakeven,
    winRatePct,
    netPnl: Number(netPnl.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    grossLoss: Number(grossLoss.toFixed(2)),
    profitFactor,
    avgWin,
    avgLoss,
    avgPayoffRatio,
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
    equityCurve,
  };
}
