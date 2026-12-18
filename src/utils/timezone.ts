export interface TimezoneOption {
  label: string;
  offsetHours: number;
}

const BROWSER_OFFSET_HOURS = -new Date().getTimezoneOffset() / 60;
const BROWSER_OFFSET_LABEL = `UTC${BROWSER_OFFSET_HOURS >= 0 ? '+' : ''}${BROWSER_OFFSET_HOURS}`;

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  { label: `Heure Locale (${BROWSER_OFFSET_LABEL})`, offsetHours: BROWSER_OFFSET_HOURS },
  { label: 'UTC-5 (New York / EST — Forex Factory)', offsetHours: -5 },
  { label: 'UTC-4 (New York / EDT)', offsetHours: -4 },
  { label: 'UTC-8 (Los Angeles / PST)', offsetHours: -8 },
  { label: 'UTC+0 (Londres / GMT)', offsetHours: 0 },
  { label: 'UTC+1 (Paris / Berlin / CET)', offsetHours: 1 },
  { label: 'UTC+2 (EEST / CEST)', offsetHours: 2 },
  { label: 'UTC+3 (Moscou / Istanbul)', offsetHours: 3 },
  { label: 'UTC+4 (Dubaï)', offsetHours: 4 },
  { label: 'UTC+8 (Singapour / HK)', offsetHours: 8 },
  { label: 'UTC+9 (Tokyo / JST)', offsetHours: 9 },
];

function toUtcIsoDate(d: Date): string {
  const yr = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dy = String(d.getUTCDate()).padStart(2, '0');
  return `${yr}-${mo}-${dy}`;
}

/**
 * Compute today's date, Forex Factory week boundaries (Sun-Sat), and month in the selected UTC offset
 */
export function getNowPartsInOffset(offsetHours: number, refNowMs: number = Date.now()): {
  todayIso: string;
  thisWeekStart: string;
  thisWeekEnd: string;
  nextWeekStart: string;
  nextWeekEnd: string;
  currentMonthValue: string;
} {
  const shiftedNow = new Date(refNowMs + offsetHours * 3600 * 1000);
  const todayIso = toUtcIsoDate(shiftedNow);
  const currentMonthValue = todayIso.slice(0, 7);

  // Forex Factory weeks run Sunday through Saturday
  const dow = shiftedNow.getUTCDay(); // 0 = Sun, 6 = Sat
  const thisWeekSun = new Date(Date.UTC(shiftedNow.getUTCFullYear(), shiftedNow.getUTCMonth(), shiftedNow.getUTCDate() - dow));
  const thisWeekSat = new Date(Date.UTC(thisWeekSun.getUTCFullYear(), thisWeekSun.getUTCMonth(), thisWeekSun.getUTCDate() + 6));
  const nextWeekSun = new Date(Date.UTC(thisWeekSun.getUTCFullYear(), thisWeekSun.getUTCMonth(), thisWeekSun.getUTCDate() + 7));
  const nextWeekSat = new Date(Date.UTC(thisWeekSun.getUTCFullYear(), thisWeekSun.getUTCMonth(), thisWeekSun.getUTCDate() + 13));

  return {
    todayIso,
    thisWeekStart: toUtcIsoDate(thisWeekSun),
    thisWeekEnd: toUtcIsoDate(thisWeekSat),
    nextWeekStart: toUtcIsoDate(nextWeekSun),
    nextWeekEnd: toUtcIsoDate(nextWeekSat),
    currentMonthValue,
  };
}

/**
 * Format date and time for an event or timestamp based on UTC offset hours.
 * Input dateStr (YYYY-MM-DD) and timeStr (HH:mm) are in UTC.
 */
export function formatWithTimezone(
  dateStr: string, // YYYY-MM-DD (UTC)
  timeStr: string, // HH:mm (UTC)
  offsetHours: number
): { formattedTime: string; formattedDate: string; dateIso: string; isToday: boolean; utcTimestampMs: number } {
  const parts = dateStr.split('-');
  const timeParts = timeStr.split(':');

  const year = parseInt(parts[0] || '2026', 10);
  const month = parseInt(parts[1] || '01', 10) - 1;
  const day = parseInt(parts[2] || '01', 10);
  const hours = parseInt(timeParts[0] || '00', 10);
  const minutes = parseInt(timeParts[1] || '00', 10);

  const baseUtcMs = Date.UTC(year, month, day, hours, minutes);
  const targetMs = baseUtcMs + offsetHours * 3600 * 1000;
  const targetDate = new Date(targetMs);

  const targetHours = targetDate.getUTCHours().toString().padStart(2, '0');
  const targetMins = targetDate.getUTCMinutes().toString().padStart(2, '0');
  const formattedTime = `${targetHours}:${targetMins}`;

  const dateIso = toUtcIsoDate(targetDate);

  const daysFr = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const monthsFr = ['Janv', 'Févr', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];

  const dayName = daysFr[targetDate.getUTCDay()];
  const monthName = monthsFr[targetDate.getUTCMonth()];
  const dayNum = targetDate.getUTCDate().toString().padStart(2, '0');

  const nowShifted = new Date(Date.now() + offsetHours * 3600 * 1000);
  const isToday =
    targetDate.getUTCFullYear() === nowShifted.getUTCFullYear() &&
    targetDate.getUTCMonth() === nowShifted.getUTCMonth() &&
    targetDate.getUTCDate() === nowShifted.getUTCDate();

  const formattedDate = `${dayName} ${dayNum} ${monthName}${isToday ? " (Aujourd'hui)" : ''}`;

  return { formattedTime, formattedDate, dateIso, isToday, utcTimestampMs: baseUtcMs };
}

/**
 * Format unix timestamp (in seconds) to localized date & time
 */
export function formatUnixTimestampWithOffset(
  unixTimeSeconds: number,
  offsetHours: number
): { timeStr: string; dateStr: string } {
  const targetMs = unixTimeSeconds * 1000 + offsetHours * 3600 * 1000;
  const date = new Date(targetMs);

  const hours = date.getUTCHours().toString().padStart(2, '0');
  const minutes = date.getUTCMinutes().toString().padStart(2, '0');
  const seconds = date.getUTCSeconds().toString().padStart(2, '0');

  const timeStr = `${hours}:${minutes}`;

  const monthsFr = ['Janv', 'Févr', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  const dateStr = `${date.getUTCDate()} ${monthsFr[date.getUTCMonth()]}`;

  return { timeStr, dateStr };
}

/**
 * Parse any news timestamp format into UTC Epoch Milliseconds
 */
export function parseNewsTimestampToMs(rawTimeStr: string): number {
  if (!rawTimeStr) return 0;

  // Format 1: YYYYMMDDTHHMMSS (e.g. 20260823T143000)
  if (rawTimeStr.length >= 15 && rawTimeStr.includes('T') && !rawTimeStr.includes('-')) {
    const parts = rawTimeStr.split('T');
    const datePart = parts[0];
    const timePart = parts[1];
    const year = parseInt(datePart.substring(0, 4), 10) || 2026;
    const month = (parseInt(datePart.substring(4, 6), 10) || 1) - 1;
    const day = parseInt(datePart.substring(6, 8), 10) || 1;
    const hours = parseInt(timePart.substring(0, 2), 10) || 0;
    const minutes = parseInt(timePart.substring(2, 4), 10) || 0;
    const seconds = parseInt(timePart.substring(4, 6), 10) || 0;
    return Date.UTC(year, month, day, hours, minutes, seconds);
  }

  // Format 2: YYYYMMDDHHMMSS (14 digits)
  if (/^\d{14}$/.test(rawTimeStr)) {
    const year = parseInt(rawTimeStr.substring(0, 4), 10) || 2026;
    const month = (parseInt(rawTimeStr.substring(4, 6), 10) || 1) - 1;
    const day = parseInt(rawTimeStr.substring(6, 8), 10) || 1;
    const hours = parseInt(rawTimeStr.substring(8, 10), 10) || 0;
    const minutes = parseInt(rawTimeStr.substring(10, 12), 10) || 0;
    const seconds = parseInt(rawTimeStr.substring(12, 14), 10) || 0;
    return Date.UTC(year, month, day, hours, minutes, seconds);
  }

  // Format 3: Standard ISO or Date-compatible string
  const d = new Date(rawTimeStr);
  if (!isNaN(d.getTime())) {
    return d.getTime();
  }

  return 0;
}

/**
 * Format financial news published string (YYYYMMDDTHHMMSS) or ISO string with offset
 */
export function formatNewsTimeWithOffset(
  rawTimeStr: string,
  offsetHours: number
): { timeDisplay: string; dateDisplay: string; relativeDisplay: string; timestampMs: number } {
  if (!rawTimeStr) return { timeDisplay: '', dateDisplay: '', relativeDisplay: '', timestampMs: 0 };

  const timestampMs = parseNewsTimestampToMs(rawTimeStr);
  let targetDate: Date;

  if (timestampMs > 0) {
    const targetMs = timestampMs + offsetHours * 3600 * 1000;
    targetDate = new Date(targetMs);
  } else {
    targetDate = new Date();
  }

  const targetHours = targetDate.getUTCHours().toString().padStart(2, '0');
  const targetMins = targetDate.getUTCMinutes().toString().padStart(2, '0');
  const timeDisplay = `${targetHours}:${targetMins}`;

  const monthsFr = ['Janv', 'Févr', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  const dateDisplay = `${targetDate.getUTCDate()} ${monthsFr[targetDate.getUTCMonth()]}`;

  // Relative time display
  const nowMs = Date.now();
  const diffSec = Math.max(0, Math.floor((nowMs - (timestampMs || nowMs)) / 1000));
  let relativeDisplay = '';

  if (diffSec < 60) {
    relativeDisplay = "À l'instant";
  } else if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    relativeDisplay = `Il y a ${mins} min`;
  } else if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    relativeDisplay = `Il y a ${hrs}h`;
  } else {
    const days = Math.floor(diffSec / 86400);
    relativeDisplay = `Il y a ${days}j`;
  }

  return { timeDisplay, dateDisplay, relativeDisplay, timestampMs };
}

/**
 * Calculate remaining seconds until the next candle opens for a given timeframe
 */
export function getRemainingSecondsForTimeframe(timeframe: string): number {
  const now = new Date();
  const currentSecs = now.getUTCSeconds();
  const currentMins = now.getUTCMinutes();
  const currentHours = now.getUTCHours();

  switch (timeframe) {
    case '1m': {
      return 60 - currentSecs;
    }
    case '5m': {
      const elapsedInBlock = (currentMins % 5) * 60 + currentSecs;
      return 300 - elapsedInBlock;
    }
    case '15m': {
      const elapsedInBlock = (currentMins % 15) * 60 + currentSecs;
      return 900 - elapsedInBlock;
    }
    case '1h': {
      const elapsedInBlock = currentMins * 60 + currentSecs;
      return 3600 - elapsedInBlock;
    }
    case '4h': {
      const elapsedInBlock = (currentHours % 4) * 3600 + currentMins * 60 + currentSecs;
      return 14400 - elapsedInBlock;
    }
    case '1D': {
      const elapsedInBlock = currentHours * 3600 + currentMins * 60 + currentSecs;
      return 86400 - elapsedInBlock;
    }
    default:
      return 60 - currentSecs;
  }
}

/**
 * Format total seconds into clock string (e.g., "04:15" or "01:22:05")
 */
export function formatCountdownTime(totalSeconds: number): string {
  if (isNaN(totalSeconds) || totalSeconds < 0) return '00:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

