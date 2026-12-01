import { TradingJournalEntry } from '../types';

/**
 * Parses a standard RFC 4180 CSV string (supporting both comma and semicolon delimiters) into rows of string arrays.
 */
export function parseCSVToRows(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, ''); // Strip BOM if present
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  // Detect primary delimiter: examine first line for commas vs semicolons outside quotes
  const firstLine = cleanText.split(/\r\n|\n|\r/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          // Escaped double quote
          currentField += '"';
          i++;
        } else {
          // Closing quote
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === delimiter) {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r') {
        if (nextChar === '\n') {
          i++;
        }
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  // Push last field and row if any
  if (currentField.length > 0 || inQuotes) {
    currentRow.push(currentField.trim());
  }
  if (currentRow.some((c) => c.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

/**
 * Normalizes a number string, handling both decimal dot (.) and French decimal comma (,).
 */
export function parseCSVNumber(val: any, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const clean = String(val).replace(/[$€£\s]/g, '').replace(',', '.');
  const num = parseFloat(clean);
  return isNaN(num) ? fallback : num;
}

/**
 * Parses and maps CSV data to TradingJournalEntry items (without 'id' and 'createdAt', maintaining app generation logic).
 */
export function parseTradingJournalCSV(
  csvText: string
): Omit<TradingJournalEntry, 'id' | 'createdAt'>[] {
  const rows = parseCSVToRows(csvText);
  if (rows.length < 2) {
    return [];
  }

  const headerRow = rows[0].map((h) => h.toLowerCase().trim());

  // Find column indices by scanning header aliases
  const findCol = (keywords: string[]): number => {
    return headerRow.findIndex((h) => keywords.some((k) => h.includes(k)));
  };

  const colDate = findCol(['date execution', 'date', 'time', 'heure', 'open time']);
  const colSymbol = findCol(['symbole', 'symbol', 'asset', 'pair', 'ticker', 'instrument']);
  const colType = findCol(['direction', 'type', 'side', 'action', 'ordre']);
  const colStatus = findCol(['statut', 'status', 'result', 'etat']);
  const colLot = findCol(['taille lot', 'lot size', 'lot', 'volume', 'lots', 'size']);
  const colEntry = findCol(['prix entree', 'entry price', 'entry', 'open price', 'prix d\'entree', 'pru']);
  const colExit = findCol(['prix sortie', 'exit price', 'exit', 'close price', 'tp', 'sl']);
  const colPips = findCol(['pips', 'pip', 'points']);
  const colPnl = findCol(['pnl net', 'pnl', 'p&l', 'gain', 'profit', 'net profit', 'perte']);
  const colStrategy = findCol(['strategie', 'strategy', 'setup', 'plan']);
  const colNotes = findCol(['notes', 'confluence', 'commentaire', 'comment', 'description']);

  const entries: Omit<TradingJournalEntry, 'id' | 'createdAt'>[] = [];
  const today = new Date().toISOString().split('T')[0];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];

    // Skip empty lines or summary rows
    if (!row || row.length === 0 || !row.some((cell) => cell.trim().length > 0)) {
      continue;
    }
    const firstCell = (row[0] || '').toUpperCase();
    if (firstCell.includes('TOTAL') || firstCell.includes('STATISTIQUE') || firstCell.includes('AUCUN_TRADE')) {
      continue;
    }

    // Extract symbol
    const rawSymbol = colSymbol >= 0 && row[colSymbol] ? row[colSymbol] : row[0];
    if (!rawSymbol || rawSymbol.toUpperCase().includes('TOTAL')) {
      continue;
    }
    const symbol = rawSymbol.toUpperCase().replace(/[^A-Z0-9/_-]/g, '').trim();
    if (!symbol) continue;

    // Extract date
    let date = today;
    if (colDate >= 0 && row[colDate]) {
      const rawDate = row[colDate].trim();
      // Test YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
        date = rawDate.substring(0, 10);
      } else if (/^\d{2}\/\d{2}\/\d{4}/.test(rawDate)) {
        // DD/MM/YYYY
        const parts = rawDate.split('/');
        date = `${parts[2]}-${parts[1]}-${parts[0]}`;
      } else if (/^\d{4}\/\d{2}\/\d{2}/.test(rawDate)) {
        date = rawDate.substring(0, 10).replace(/\//g, '-');
      }
    }

    // Extract Direction (BUY/SELL)
    let type: 'BUY' | 'SELL' = 'BUY';
    if (colType >= 0 && row[colType]) {
      const rawType = row[colType].toUpperCase().trim();
      if (rawType.includes('SELL') || rawType.includes('SHORT') || rawType.includes('VENTE') || rawType === 'S') {
        type = 'SELL';
      }
    }

    // Extract Lot Size
    const lotSize = colLot >= 0 ? parseCSVNumber(row[colLot], 0.1) : 0.1;

    // Extract Entry & Exit Prices
    const entryPrice = colEntry >= 0 ? parseCSVNumber(row[colEntry], 0) : 0;
    const exitPrice = colExit >= 0 ? parseCSVNumber(row[colExit], entryPrice) : entryPrice;

    // Extract PnL & Pips
    let pnl = colPnl >= 0 ? parseCSVNumber(row[colPnl], 0) : 0;
    let pips = colPips >= 0 ? parseCSVNumber(row[colPips], 0) : 0;

    // Auto-calculate pips if 0 and prices are present
    if (pips === 0 && entryPrice > 0 && exitPrice > 0) {
      const isJpy = symbol.includes('JPY');
      const isGold = symbol.includes('XAU') || symbol.includes('GOLD') || symbol.includes('XAG');
      const pipFactor = isJpy ? 100 : isGold ? 10 : 10000;
      const rawPipDiff = (exitPrice - entryPrice) * (type === 'BUY' ? 1 : -1) * pipFactor;
      pips = parseFloat(rawPipDiff.toFixed(1));
    }

    // Auto-calculate PnL if 0 and pips are known
    if (pnl === 0 && pips !== 0 && lotSize > 0) {
      pnl = parseFloat((pips * lotSize * 10).toFixed(2));
    }

    // Extract Status (WIN / LOSS / OPEN / BREAKEVEN)
    let status: 'WIN' | 'LOSS' | 'OPEN' | 'BREAKEVEN' = 'OPEN';
    if (colStatus >= 0 && row[colStatus]) {
      const rawStatus = row[colStatus].toUpperCase().trim();
      if (rawStatus.includes('WIN') || rawStatus.includes('GAGN') || rawStatus === 'W') {
        status = 'WIN';
      } else if (rawStatus.includes('LOSS') || rawStatus.includes('PERD') || rawStatus === 'L') {
        status = 'LOSS';
      } else if (rawStatus.includes('BREAK') || rawStatus.includes('BE') || rawStatus === 'NUL') {
        status = 'BREAKEVEN';
      } else if (rawStatus.includes('OPEN') || rawStatus.includes('EN COURS')) {
        status = 'OPEN';
      }
    } else {
      // Deduce from PnL / pips
      if (pnl > 0 || pips > 0) {
        status = 'WIN';
      } else if (pnl < 0 || pips < 0) {
        status = 'LOSS';
      } else if (entryPrice > 0 && exitPrice === entryPrice) {
        status = 'BREAKEVEN';
      }
    }

    const strategy = colStrategy >= 0 && row[colStrategy] ? row[colStrategy].trim() : '';
    const notes = colNotes >= 0 && row[colNotes] ? row[colNotes].trim() : '';

    entries.push({
      date,
      symbol,
      type,
      lotSize: lotSize > 0 ? lotSize : 0.1,
      pips,
      entryPrice,
      exitPrice,
      pnl,
      status,
      strategy,
      notes,
      screenshots: [],
    });
  }

  return entries;
}

/**
 * Generates an empty CSV template with headers and example trade rows for the user.
 */
export function getTradingJournalCSVTemplate(): string {
  const headers = [
    'Date Execution',
    'Symbole / Symbol',
    'Direction (BUY/SELL)',
    'Statut / Status',
    'Taille Lot / Lot Size',
    'Prix Entree / Entry Price',
    'Prix Sortie / Exit Price',
    'Pips (+/-)',
    'PnL Net ($)',
    'Strategie / Strategy',
    'Notes / Confluence',
  ];

  const sampleRows = [
    ['2026-09-28', 'EURUSD', 'BUY', 'WIN', '1.0', '1.0850', '1.0895', '45.0', '450.00', 'Breakout H1', 'Rebond support majeur + RSI survendu'],
    ['2026-09-27', 'XAUUSD', 'SELL', 'WIN', '0.5', '2650.00', '2635.00', '150.0', '750.00', 'Smart Money Concept', 'Rejet zone liquidité New York'],
    ['2026-09-26', 'BTC', 'BUY', 'LOSS', '0.2', '64200', '63800', '-400', '-80.00', 'Pullback EMA20', 'Cassure fausse mèche haussière'],
  ];

  const bom = '\uFEFF';
  return bom + [headers.join(','), ...sampleRows.map((r) => r.join(','))].join('\r\n');
}
