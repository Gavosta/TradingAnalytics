import { StockPortfolioItem, TradingJournalEntry } from '../types';

/**
 * Escapes a cell value for standard RFC 4180 CSV format.
 * Wraps values containing commas, quotes, or newlines in quotes, and escapes double quotes.
 */
export function escapeCSV(value: any): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Initiates client-side file download of CSV content with UTF-8 BOM for Excel/Sheets compatibility.
 */
export function downloadCSVFile(filename: string, csvContent: string): void {
  // Prepend UTF-8 Byte Order Mark (BOM) so Microsoft Excel, LibreOffice, and Google Sheets display accented letters and symbols correctly
  const bom = '\uFEFF';
  const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports stock portfolio data to CSV for external spreadsheet and algorithmic analysis.
 */
export function exportStockPortfolioToCSV(
  portfolio: StockPortfolioItem[],
  options?: {
    filename?: string;
    displayCurrency?: string;
  }
): { filename: string; count: number } {
  const today = new Date().toISOString().split('T')[0];
  const filename = options?.filename || `portefeuille_titres_${today}.csv`;

  const headers = [
    'Symbole / Symbol',
    'Nom / Asset Name',
    'Type / Category',
    'Devise / Currency',
    'Quantite / Quantity',
    'PRU Moyen ($) / Avg Cost',
    'Prix Actuel ($) / Current Price',
    'Total Investi ($) / Cost Basis',
    'Valeur Marche ($) / Market Value',
    'Plus-Moins Value ($) / Unrealized PnL',
    'Performance (%) / Return',
    'Secteur / Sector',
    'Pays / Country',
    'Dividende par Action ($) / Dividend Per Share',
    'Dividendes Annuels ($) / Annual Dividends',
    'Rendement (%) / Dividend Yield',
    'Frequence / Frequency',
    'Date Paiement / Payment Date',
    'Date Ex-Dividende / Ex Date',
    'ID Position',
  ];

  const rows: string[][] = [];

  let totalInvested = 0;
  let totalMarketValue = 0;
  let totalAnnualDividends = 0;
  let totalShares = 0;

  if (portfolio.length === 0) {
    rows.push([
      'AUCUN_HISTORIQUE',
      'Aucune position enregistrée dans le portefeuille pour le moment',
      'ACTION',
      'USD',
      '0',
      '0.00',
      '0.00',
      '0.00',
      '0.00',
      '0.00',
      '0.00%',
      'N/A',
      'N/A',
      '0.00',
      '0.00',
      '0.00%',
      'quarterly',
      '',
      '',
      'empty',
    ]);
  } else {
    portfolio.forEach((item) => {
      const shares = item.shares || 0;
      const avgCost = item.avgCostBasis || 0;
      const currentPrice = item.currentPrice || 0;
      const invested = shares * avgCost;
      const marketValue = shares * currentPrice;
      const pnl = marketValue - invested;
      const pnlPercent = invested > 0 ? (pnl / invested) * 100 : 0;
      const annualDiv = item.annualDividendPerShare || 0;
      const totalDiv = shares * annualDiv;
      const divYield = currentPrice > 0 ? (annualDiv / currentPrice) * 100 : 0;

      totalInvested += invested;
      totalMarketValue += marketValue;
      totalAnnualDividends += totalDiv;
      totalShares += shares;

      rows.push([
        item.symbol,
        item.name || item.symbol,
        item.assetType || 'ACTION',
        item.currency || 'USD',
        shares.toString(),
        avgCost.toFixed(4),
        currentPrice.toFixed(4),
        invested.toFixed(2),
        marketValue.toFixed(2),
        pnl.toFixed(2),
        `${pnlPercent >= 0 ? '+' : ''}${pnlPercent.toFixed(2)}%`,
        item.sector || 'Autre',
        item.country || 'Monde',
        annualDiv.toFixed(4),
        totalDiv.toFixed(2),
        `${divYield.toFixed(2)}%`,
        item.dividendFrequency || 'quarterly',
        item.nextPaymentDate || '',
        item.nextExDividendDate || '',
        item.id,
      ]);
    });
  }

  // Calculate overall metrics
  const totalPnL = totalMarketValue - totalInvested;
  const totalPnLPercent = totalInvested > 0 ? (totalPnL / totalInvested) * 100 : 0;
  const overallYield = totalMarketValue > 0 ? (totalAnnualDividends / totalMarketValue) * 100 : 0;

  // Add a blank separator line and a total summary row
  rows.push([]);
  rows.push([
    'TOTAL PORTEFEUILLE',
    `${portfolio.length} positions`,
    '',
    'USD',
    totalShares.toString(),
    '',
    '',
    totalInvested.toFixed(2),
    totalMarketValue.toFixed(2),
    totalPnL.toFixed(2),
    `${totalPnLPercent >= 0 ? '+' : ''}${totalPnLPercent.toFixed(2)}%`,
    '',
    '',
    '',
    totalAnnualDividends.toFixed(2),
    `${overallYield.toFixed(2)}%`,
    '',
    '',
    '',
    '',
  ]);

  const csvContent = [
    headers.map(escapeCSV).join(','),
    ...rows.map((row) => row.map(escapeCSV).join(',')),
  ].join('\r\n');

  downloadCSVFile(filename, csvContent);
  return { filename, count: portfolio.length };
}

/**
 * Converts journalEntries into a downloadable CSV file string formatted for spreadsheet applications.
 */
export function convertJournalEntriesToCSV(
  journalEntries: TradingJournalEntry[],
  options?: { filterLabel?: string }
): string {
  const today = new Date().toISOString().split('T')[0];

  const headers = [
    'ID Trade',
    'Date Execution',
    'Symbole / Symbol',
    'Direction (BUY/SELL)',
    'Statut / Status',
    'Taille Lot / Lot Size',
    'Prix Entree / Entry Price',
    'Prix Sortie / Exit Price',
    'Pips (+/-)',
    'PnL Net ($)',
    'Gain-Perte par Lot ($)',
    'Strategie / Strategy',
    'Notes / Confluence',
    'Captures Ecran (Nb)',
    'Date Enregistrement / Timestamp',
  ];

  const rows: string[][] = [];

  let totalLots = 0;
  let totalPips = 0;
  let totalPnl = 0;
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let opens = 0;

  if (journalEntries.length === 0) {
    rows.push([
      'AUCUN_TRADE',
      today,
      'N/A',
      'BUY',
      'OPEN',
      '0',
      '0.00',
      '0.00',
      '0',
      '0.00',
      '0.00',
      'N/A',
      'Aucun historique de trade enregistré pour le moment',
      '0',
      new Date().toISOString(),
    ]);
  } else {
    journalEntries.forEach((trade) => {
      const lotSize = trade.lotSize || 0;
      const pips = trade.pips || 0;
      const pnl = trade.pnl || 0;
      const pnlPerLot = lotSize > 0 ? pnl / lotSize : 0;

      totalLots += lotSize;
      totalPips += pips;
      totalPnl += pnl;

      if (trade.status === 'WIN') wins++;
      else if (trade.status === 'LOSS') losses++;
      else if (trade.status === 'BREAKEVEN') breakevens++;
      else if (trade.status === 'OPEN') opens++;

      rows.push([
        trade.id,
        trade.date,
        trade.symbol,
        trade.type,
        trade.status,
        lotSize.toString(),
        (trade.entryPrice || 0).toString(),
        (trade.exitPrice || 0).toString(),
        pips.toString(),
        pnl.toFixed(2),
        pnlPerLot.toFixed(2),
        trade.strategy || '',
        trade.notes || '',
        (trade.screenshots?.length || 0).toString(),
        trade.createdAt || '',
      ]);
    });
  }

  const closedTrades = wins + losses + breakevens;
  const winRate = closedTrades > 0 ? ((wins / closedTrades) * 100).toFixed(1) : '0.0';

  // Add blank line and summary row
  rows.push([]);
  rows.push([
    'TOTAL / STATISTIQUES',
    `${journalEntries.length} trades`,
    `${wins}W / ${losses}L / ${breakevens}BE / ${opens}OPEN`,
    '',
    `Win Rate: ${winRate}%`,
    totalLots.toFixed(2),
    '',
    '',
    totalPips.toFixed(1),
    totalPnl.toFixed(2),
    '',
    options?.filterLabel ? `Filtre: ${options.filterLabel}` : '',
    '',
    '',
    '',
  ]);

  return [
    headers.map(escapeCSV).join(','),
    ...rows.map((row) => row.map(escapeCSV).join(',')),
  ].join('\r\n');
}

/**
 * Converts journalEntries into a downloadable CSV file format and triggers download.
 */
export function downloadJournalCSV(
  journalEntries: TradingJournalEntry[],
  filename?: string
): { filename: string; count: number } {
  const today = new Date().toISOString().split('T')[0];
  const targetFilename = filename || `trading_journal_${today}.csv`;
  const csvContent = convertJournalEntriesToCSV(journalEntries);
  downloadCSVFile(targetFilename, csvContent);
  return { filename: targetFilename, count: journalEntries.length };
}

/**
 * Exports trading journal entries to CSV for trade review, journaling and statistical analysis.
 */
export function exportTradingJournalToCSV(
  entries: TradingJournalEntry[],
  options?: {
    filename?: string;
    filterLabel?: string;
  }
): { filename: string; count: number } {
  const today = new Date().toISOString().split('T')[0];
  const targetFilename = options?.filename || `journal_de_trading_${today}.csv`;
  const csvContent = convertJournalEntriesToCSV(entries, options);
  downloadCSVFile(targetFilename, csvContent);
  return { filename: targetFilename, count: entries.length };
}
