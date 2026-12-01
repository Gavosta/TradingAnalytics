/**
 * Utility functions for precise price scale tick calculations and localized TradingView-style price formatting.
 */

export interface PriceTick {
  price: number;
  formatted: string;
  isMajor: boolean;
}

/**
 * Format a numeric price with space thousands separators and localized decimal comma/dot
 * E.g., 4055.24 -> "4 055,24" or "4055,24"
 */
export function formatPriceDetailed(val: number, decimals: number = 2): string {
  if (val === undefined || val === null || isNaN(val)) return '0,00';
  
  const fixed = val.toFixed(decimals);
  const parts = fixed.split('.');
  
  // Format integer part with non-breaking space or standard space for thousands
  const integerFormatted = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  
  if (parts.length > 1 && decimals > 0) {
    return `${integerFormatted},${parts[1]}`;
  }
  return integerFormatted;
}

/**
 * Compute clean, evenly spaced price scale tick marks for the Y-axis
 * producing precise ticks matching professional trading terminals (e.g. 4060,00 bold, 4059,00, 4058,00, etc.)
 */
export function calculatePriceScaleTicks(
  minPrice: number,
  maxPrice: number,
  decimals: number = 2,
  targetSteps: number = 10
): PriceTick[] {
  const range = maxPrice - minPrice;
  if (range <= 0 || isNaN(range)) return [];

  const rawStep = range / targetSteps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
  const normalizedStep = rawStep / (magnitude || 1);

  let cleanStep = magnitude;
  if (normalizedStep < 1.5) cleanStep = 1 * magnitude;
  else if (normalizedStep < 3.5) cleanStep = 2 * magnitude;
  else if (normalizedStep < 7.5) cleanStep = 5 * magnitude;
  else cleanStep = 10 * magnitude;

  if (cleanStep <= 0) cleanStep = 0.01;

  const startTick = Math.ceil(minPrice / cleanStep) * cleanStep;
  const ticks: PriceTick[] = [];

  // Limit loop safety
  let count = 0;
  for (let p = startTick; p <= maxPrice + cleanStep * 0.001; p += cleanStep) {
    if (count++ > 50) break;
    const roundedP = Number(p.toFixed(Math.max(decimals + 1, 6)));
    if (roundedP >= minPrice - cleanStep * 0.001 && roundedP <= maxPrice + cleanStep * 0.001) {
      const formatted = formatPriceDetailed(roundedP, decimals);
      // Determine major round level for bold emphasis (e.g. 4060, 4050, round numbers)
      const isMajor =
        Math.abs(roundedP % (cleanStep * 5)) < (cleanStep * 0.05) ||
        Math.abs(roundedP % 10) < 0.0001 ||
        Math.abs(roundedP % 1) < 0.0001;

      ticks.push({ price: roundedP, formatted, isMajor });
    }
  }

  return ticks;
}
