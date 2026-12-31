import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getTradingJournalCSVTemplate,
  parseCSVNumber,
  parseCSVToRows,
  parseTradingJournalCSV,
} from './csvImport';

describe('csvImport', () => {
  it('parses semicolon and comma delimited CSVs with quoted fields and BOM', () => {
    const rows = parseCSVToRows('\uFEFFSymbole;Notes;Prix\n"EUR/USD";"Zone; forte";1,0850\nBTC;Breakout;95000');
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[1], ['EUR/USD', 'Zone; forte', '1,0850']);
  });

  it('normalizes currency symbols, spaces, and French decimal commas', () => {
    assert.equal(parseCSVNumber('1 250,75 €'), 1250.75);
    assert.equal(parseCSVNumber('$ -320.50'), -320.5);
    assert.equal(parseCSVNumber('', 42), 42);
  });

  it('parses the generated journal CSV template cleanly', () => {
    const csv = getTradingJournalCSVTemplate();
    const entries = parseTradingJournalCSV(csv);
    assert.equal(entries.length, 3);
    assert.equal(entries[0].symbol, 'EURUSD');
    assert.equal(entries[0].status, 'WIN');
    assert.equal(entries[2].type, 'BUY');
    assert.equal(entries[2].status, 'LOSS');
  });
});
