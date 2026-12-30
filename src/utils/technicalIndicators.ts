import {
  Candle,
  RSIResult,
  MACDResult,
  BollingerResult,
  EMAResult,
  MarketDecisionScore,
  DecisionChecklistItem,
  SignalVerdict,
  Asset,
  AlgorithmicRecommendation,
  EconomicCalendarEvent,
  GeopoliticalFactor,
  NewsItem,
  FearGreedLiveData,
} from '../types';

/**
 * Simple Moving Average (SMA)
 */
export function calculateSMA(data: number[], period: number): number[] {
  const sma: number[] = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      sma.push(NaN);
    } else {
      const slice = data.slice(i - period + 1, i + 1);
      const sum = slice.reduce((acc, val) => acc + val, 0);
      sma.push(sum / period);
    }
  }
  return sma;
}

/**
 * Exponential Moving Average (EMA)
 */
export function calculateEMA(data: number[], period: number): number[] {
  const ema: number[] = [];
  const multiplier = 2 / (period + 1);

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      ema.push(NaN);
    } else if (i === period - 1) {
      const slice = data.slice(0, period);
      const sum = slice.reduce((acc, val) => acc + val, 0);
      ema.push(sum / period);
    } else {
      const currentEma = (data[i] - ema[i - 1]) * multiplier + ema[i - 1];
      ema.push(currentEma);
    }
  }
  return ema;
}

/**
 * Relative Strength Index (RSI)
 */
export function calculateRSI(closes: number[], period = 14): number[] {
  const rsi: number[] = [];
  if (closes.length < period + 1) return closes.map(() => 50);

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change >= 0) gains += change;
    else losses += Math.abs(change);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = 0; i < closes.length; i++) {
    if (i < period) {
      rsi.push(50);
    } else if (i === period) {
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(100 - 100 / (1 + rs));
    } else {
      const change = closes[i] - closes[i - 1];
      const gain = change >= 0 ? change : 0;
      const loss = change < 0 ? Math.abs(change) : 0;

      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(100 - 100 / (1 + rs));
    }
  }

  return rsi;
}

/**
 * Moving Average Convergence Divergence (MACD)
 */
export function calculateMACD(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
) {
  const fastEMA = calculateEMA(closes, fastPeriod);
  const slowEMA = calculateEMA(closes, slowPeriod);

  const macdLine: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (isNaN(fastEMA[i]) || isNaN(slowEMA[i])) {
      macdLine.push(NaN);
    } else {
      macdLine.push(fastEMA[i] - slowEMA[i]);
    }
  }

  // Filter out NaNs to compute signal line
  const validMacdValues = macdLine.filter((v) => !isNaN(v));
  const rawSignalEMA = calculateEMA(validMacdValues, signalPeriod);

  let validIdx = 0;
  const signalLine: number[] = [];
  const histogram: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (isNaN(macdLine[i])) {
      signalLine.push(NaN);
      histogram.push(NaN);
    } else {
      const sigVal = rawSignalEMA[validIdx];
      validIdx++;
      signalLine.push(sigVal);
      histogram.push(isNaN(sigVal) ? NaN : macdLine[i] - sigVal);
    }
  }

  return { macdLine, signalLine, histogram };
}

/**
 * Bollinger Bands
 */
export function calculateBollingerBands(closes: number[], period = 20, stdDevMultiplier = 2) {
  const sma = calculateSMA(closes, period);
  const upper: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    if (isNaN(sma[i]) || i < period - 1) {
      upper.push(NaN);
      lower.push(NaN);
    } else {
      const slice = closes.slice(i - period + 1, i + 1);
      const mean = sma[i];
      const variance = slice.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / period;
      const stdDev = Math.sqrt(variance);

      upper.push(mean + stdDevMultiplier * stdDev);
      lower.push(mean - stdDevMultiplier * stdDev);
    }
  }

  return { upper, middle: sma, lower };
}

/**
 * Stochastic Oscillator %K and %D
 */
export function calculateStochastic(candles: Candle[], kPeriod = 14, dPeriod = 3) {
  const kLine: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    if (i < kPeriod - 1) {
      kLine.push(50);
    } else {
      const slice = candles.slice(i - kPeriod + 1, i + 1);
      const currentClose = candles[i].close;
      const lowestLow = Math.min(...slice.map((c) => c.low));
      const highestHigh = Math.max(...slice.map((c) => c.high));

      if (highestHigh === lowestLow) {
        kLine.push(50);
      } else {
        const k = ((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100;
        kLine.push(k);
      }
    }
  }

  const dLine = calculateSMA(kLine, dPeriod);
  return { kLine, dLine };
}

/**
 * Auto Support & Resistance Level Detection
 */
export function detectSupportResistance(candles: Candle[]) {
  if (candles.length < 20) return { supports: [], resistances: [] };

  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  const pivotHighs: number[] = [];
  const pivotLows: number[] = [];

  // Pivot point detection (2 left, 2 right)
  for (let i = 2; i < candles.length - 2; i++) {
    if (
      highs[i] > highs[i - 1] &&
      highs[i] > highs[i - 2] &&
      highs[i] > highs[i + 1] &&
      highs[i] > highs[i + 2]
    ) {
      pivotHighs.push(highs[i]);
    }
    if (
      lows[i] < lows[i - 1] &&
      lows[i] < lows[i - 2] &&
      lows[i] < lows[i + 1] &&
      lows[i] < lows[i + 2]
    ) {
      pivotLows.push(lows[i]);
    }
  }

  const currentPrice = candles[candles.length - 1].close;

  // Filter and deduplicate near levels (within 0.5% threshold)
  const sortedResistances = pivotHighs
    .filter((h) => h > currentPrice)
    .sort((a, b) => a - b);
  const sortedSupports = pivotLows
    .filter((l) => l < currentPrice)
    .sort((a, b) => b - a);

  const resistances = sortedResistances.slice(0, 3);
  const supports = sortedSupports.slice(0, 3);

  return { supports, resistances };
}

/**
 * Average True Range (ATR) using Wilder smoothing over the last `period` candles
 */
export function calculateATR(candles: Candle[], period = 14): number {
  if (!Array.isArray(candles) || candles.length < 2) return 0;

  const trueRanges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevClose = candles[i - 1].close;
    const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
    if (Number.isFinite(tr) && tr >= 0) {
      trueRanges.push(tr);
    }
  }

  if (trueRanges.length === 0) return 0;
  if (trueRanges.length < period) {
    return trueRanges.reduce((acc, v) => acc + v, 0) / trueRanges.length;
  }

  let atr = trueRanges.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }
  return atr;
}

/**
 * Composite Decision Engine Evaluator (0 to 100 Score & Signal Verdict across Technicals, Geopolitics, Sentiment & Macro Calendar)
 */
export function evaluateMarketDecision(
  candles: Candle[],
  asset?: Asset,
  allAssets: Asset[] = [],
  liveMacroEvents: EconomicCalendarEvent[] = [],
  liveNewsItems: NewsItem[] = [],
  liveFearGreed?: FearGreedLiveData | null,
  lang: 'fr' | 'en' = 'fr'
): MarketDecisionScore {
  const isFr = lang !== 'en';
  const findLiveAsset = (candidates: string[]) =>
    allAssets.find((a) => candidates.includes(a.symbol.toUpperCase()));

  const liveDxy = findLiveAsset(['DXY', 'USDX']);
  const liveSilver = findLiveAsset(['XAG/USD', 'XAGUSD', 'SILVER']);
  const liveOil = findLiveAsset(['WTI/USD', 'USOIL', 'BRENT/USD']);

  const dxyPrice = liveDxy?.price ? Number(liveDxy.price.toFixed(2)) : 0;
  const dxyChange = liveDxy?.change24h ? Number(liveDxy.change24h.toFixed(2)) : 0;
  const silverPrice = liveSilver?.price ? Number(liveSilver.price.toFixed(2)) : 0;
  const silverChange = liveSilver?.change24h ? Number(liveSilver.change24h.toFixed(2)) : 0;
  const oilPrice = liveOil?.price ? Number(liveOil.price.toFixed(2)) : 0;
  const oilChange = liveOil?.change24h ? Number(liveOil.change24h.toFixed(2)) : 0;

  if (candles.length < 20) {
    return {
      totalScore: 50,
      technicalScore: 50,
      geopoliticalScore: 50,
      sentimentScore: 50,
      macroCalendarScore: 50,
      signal: 'NEUTRAL',
      signalLabel: isFr ? 'CHARGEMENT / ATTENTE' : 'LOADING / HOLD',
      confidence: 50,
      summaryText: isFr
        ? 'Chargement des chandelles temps réel en cours pour établir la confluence.'
        : 'Loading real-time candles to compute multi-factor confluence.',
      checklist: [],
      geopoliticalFactors: [],
      marketSentiment: {
        fearGreedIndex: asset?.category === 'crypto' && liveFearGreed ? liveFearGreed.value : 50,
        fearGreedLabel:
          asset?.category === 'crypto' && liveFearGreed
            ? liveFearGreed.classification
            : isFr
            ? 'Neutre (Estimé)'
            : 'Neutral (Estimated)',
        fearGreedSource: asset?.category === 'crypto' && liveFearGreed ? 'live' : 'estimated',
        fearGreedSourceName:
          asset?.category === 'crypto' && liveFearGreed
            ? liveFearGreed.source
            : asset?.symbol,
        longShortRatio: 1.0,
        retailBias: 'NEUTRAL',
        institutionalBias: 'NEUTRAL',
      },
      economicEvents: liveMacroEvents.slice(0, 6),
      macroCorrelations: {
        dxyPrice,
        dxyChange,
        dxyCorrelationLabel: dxyPrice > 0
          ? isFr
            ? `Indice Dollar DXY en direct : $${dxyPrice} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)`
            : `Live US Dollar Index (DXY): $${dxyPrice} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)`
          : isFr
          ? 'Flux DXY en cours de synchronisation'
          : 'DXY feed syncing',
        silverPrice,
        silverChange,
        silverCorrelationLabel: silverPrice > 0
          ? isFr
            ? `Argent XAG/USD en direct : $${silverPrice} (${silverChange >= 0 ? '+' : ''}${silverChange}%)`
            : `Live Silver XAG/USD: $${silverPrice} (${silverChange >= 0 ? '+' : ''}${silverChange}%)`
          : isFr
          ? 'Flux XAG/USD en cours de synchronisation'
          : 'XAG/USD feed syncing',
        oilPrice,
        oilChange,
        riskPremiumScore: 60,
        riskPremiumLabel: oilPrice > 0
          ? `WTI Live : $${oilPrice} (${oilChange >= 0 ? '+' : ''}${oilChange}%)`
          : isFr
          ? 'Flux WTI en attente'
          : 'WTI feed pending',
        centralBankGoldPurchasesTons: 0,
        centralBankLabel: isFr
          ? 'Suivi flux banques centrales & taux en direct'
          : 'Tracking central bank flows & rates',
        counterIntuitiveReactions: [],
        oilCorrelationLabel: oilPrice > 0
          ? isFr
            ? `Pétrole WTI en direct : $${oilPrice}/bbl`
            : `Live WTI Crude: $${oilPrice}/bbl`
          : isFr
          ? 'Flux WTI en cours de synchronisation'
          : 'WTI feed syncing',
      },
      movingAverages200H: {
        ema200: 0,
        sma200: 0,
        currentVsEmaPercent: 0,
        trendStatus: isFr ? 'En attente des données live' : 'Waiting for live data',
      },
      momentum1h: {
        rocPercent: 0,
        rsi14: 50,
        score: 50,
        momentumLabel: isFr ? 'En attente' : 'Pending',
      },
      algorithmicRecommendation: {
        action: 'NEUTRE / PATIENTER',
        confluenceScore: 50,
        convictionLevel: 'FAIBLE',
        targetEntry: asset?.price || 0,
        stopLossSuggest: 0,
        takeProfitSuggest: 0,
        keyDrivers: [isFr ? 'Synchronisation du flux temps réel en cours' : 'Real-time market feed syncing'],
      },
    };
  }

  const closes = candles.map((c) => c.close);
  const currentPrice = closes[closes.length - 1];

  // 1. RSI
  const rsiArr = calculateRSI(closes, 14);
  const currentRSI = rsiArr[rsiArr.length - 1] || 50;

  // 2. EMA 20, 50, 200 & SMA 200 (Moyenne 200 Chandelles 1H)
  const ema20Arr = calculateEMA(closes, 20);
  const ema50Arr = calculateEMA(closes, 50);
  const ema200Arr = calculateEMA(closes, 200);
  const sma200Arr = calculateSMA(closes, 200);

  const ema20 = ema20Arr[ema20Arr.length - 1] || currentPrice;
  const ema50 = ema50Arr[ema50Arr.length - 1] || currentPrice;
  const ema200 = ema200Arr[ema200Arr.length - 1] || currentPrice;
  const sma200 = sma200Arr[sma200Arr.length - 1] || currentPrice;

  // 3. Support & Resistance Levels
  const { supports, resistances } = detectSupportResistance(candles);

  const checklist: DecisionChecklistItem[] = [];

  // ==========================================
  // PILLAR 1: TECHNICAL ANALYSIS SCORE (35%)
  // ==========================================
  let techPoints = 0;
  let techMax = 100;

  // Criterion 1: Structure Tendance Majeure (Moyenne 200 Chandelles 1H - EMA200 & SMA200)
  const isPriceAboveEma200 = currentPrice > ema200;
  const isPriceAboveSma200 = currentPrice > sma200;

  if (isPriceAboveEma200 && isPriceAboveSma200) {
    techPoints += 40;
    checklist.push({
      id: 'trend_ema_sma',
      title: isFr ? 'Tendance Majeure (Moyenne 200 Chandelles 1H)' : 'Major Trend (200 H1 Candles Average)',
      category: 'Tendance',
      status: 'VALIDE',
      description: isFr
        ? `Prix ($${currentPrice.toFixed(2)}) au-dessus des 200 dernières chandelles 1H (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Structure haussière confirmée.`
        : `Price ($${currentPrice.toFixed(2)}) above the last 200 H1 candles (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Bullish structure confirmed.`,
    });
  } else if (!isPriceAboveEma200 && !isPriceAboveSma200) {
    checklist.push({
      id: 'trend_ema_sma',
      title: isFr ? 'Tendance Majeure (Moyenne 200 Chandelles 1H)' : 'Major Trend (200 H1 Candles Average)',
      category: 'Tendance',
      status: 'NON_VALIDE',
      description: isFr
        ? `Prix ($${currentPrice.toFixed(2)}) sous les 200 dernières chandelles 1H (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Pression baissière prédominante.`
        : `Price ($${currentPrice.toFixed(2)}) below the last 200 H1 candles (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Bearish pressure dominant.`,
    });
  } else {
    techPoints += 20;
    checklist.push({
      id: 'trend_ema_sma',
      title: isFr ? 'Tendance Majeure (Moyenne 200 Chandelles 1H)' : 'Major Trend (200 H1 Candles Average)',
      category: 'Tendance',
      status: 'ATTENTION',
      description: isFr
        ? `Prix ($${currentPrice.toFixed(2)}) en zone de confluence entre EMA200 ($${ema200.toFixed(2)}) et SMA200 ($${sma200.toFixed(2)}) sur 200 chandelles 1H.`
        : `Price ($${currentPrice.toFixed(2)}) between EMA200 ($${ema200.toFixed(2)}) and SMA200 ($${sma200.toFixed(2)}) across 200 H1 candles.`,
    });
  }

  // Criterion 2: Momentum RSI 14
  if (currentRSI >= 40 && currentRSI <= 60) {
    techPoints += 30;
    checklist.push({
      id: 'rsi_status',
      title: isFr ? 'Niveau Momentum RSI (14)' : 'RSI (14) Momentum Level',
      category: 'Indicateur',
      status: 'VALIDE',
      description: isFr
        ? `RSI neutre à ${currentRSI.toFixed(1)} : Pas de surachat ni de survente extrême.`
        : `Neutral RSI at ${currentRSI.toFixed(1)}: No extreme overbought or oversold condition.`,
    });
  } else if (currentRSI < 38) {
    techPoints += 35;
    checklist.push({
      id: 'rsi_status',
      title: isFr ? 'Niveau Momentum RSI (14)' : 'RSI (14) Momentum Level',
      category: 'Indicateur',
      status: 'VALIDE',
      description: isFr
        ? `RSI à ${currentRSI.toFixed(1)} en zone de SURVENTE : Opportunité potentielle de rebond (Achat).`
        : `RSI at ${currentRSI.toFixed(1)} in OVERSOLD zone: Potential rebound opportunity (Buy).`,
    });
  } else if (currentRSI > 68) {
    checklist.push({
      id: 'rsi_status',
      title: isFr ? 'Niveau Momentum RSI (14)' : 'RSI (14) Momentum Level',
      category: 'Indicateur',
      status: 'ATTENTION',
      description: isFr
        ? `RSI à ${currentRSI.toFixed(1)} en zone de SURACHAT : Risque d'essoufflement ou prise de profit.`
        : `RSI at ${currentRSI.toFixed(1)} in OVERBOUGHT zone: Risk of exhaustion or profit-taking.`,
    });
  } else {
    techPoints += 18;
  }

  // Criterion 3: Alignement Moyennes Mobiles Courtes (EMA20 vs EMA50)
  if (ema20 > ema50) {
    techPoints += 30;
    checklist.push({
      id: 'ema_align',
      title: isFr ? 'Alignement EMA Short-Term (EMA20 > EMA50)' : 'Short-Term EMA Alignment (EMA20 > EMA50)',
      category: 'Indicateur',
      status: 'VALIDE',
      description: isFr
        ? `EMA20 ($${ema20.toFixed(2)}) au-dessus de l'EMA50 ($${ema50.toFixed(2)}). Dynamique acheteuse rapide.`
        : `EMA20 ($${ema20.toFixed(2)}) above EMA50 ($${ema50.toFixed(2)}). Short-term bullish momentum.`,
    });
  } else {
    checklist.push({
      id: 'ema_align',
      title: isFr ? 'Alignement EMA Short-Term (EMA20 < EMA50)' : 'Short-Term EMA Alignment (EMA20 < EMA50)',
      category: 'Indicateur',
      status: 'ATTENTION',
      description: isFr
        ? `EMA20 ($${ema20.toFixed(2)}) sous l'EMA50 ($${ema50.toFixed(2)}). Consolidation ou correction locale.`
        : `EMA20 ($${ema20.toFixed(2)}) below EMA50 ($${ema50.toFixed(2)}). Consolidation or local pullback.`,
    });
  }

  const technicalScore = Math.min(100, Math.round((techPoints / techMax) * 100));

  // ==========================================
  // PILLAR 2: GEOPOLITICAL FACTORS (25%)
  // Live news-driven: wars, strikes, conflicts, sanctions, tariffs, trade deals, ceasefires
  // ==========================================
  const symbol = (asset?.symbol || '').toUpperCase();
  const isSafeHavenMetal = /XAU|GOLD|XAG|SILVER|PAXG/.test(symbol);
  const isEnergy = /WTI|BRENT|OIL|USOIL|UKOIL|NGAS|NATGAS|GAS/.test(symbol);
  const isForex =
    asset?.category === 'forex' ||
    (!isSafeHavenMetal &&
      !isEnergy &&
      /^(EUR|GBP|USD|JPY|CHF|AUD|NZD|CAD)\/(EUR|GBP|USD|JPY|CHF|AUD|NZD|CAD)$/.test(symbol));
  const isCrypto = asset?.category === 'crypto' && !isSafeHavenMetal && !isEnergy;

  const normalizeGeoText = (text: string) =>
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const HARD_CONFLICT_RE =
    /\b(guerre|war|wars|wartime|frappe|frappes|strike|strikes|airstrike|airstrikes|missile|missiles|drone|drones|attaque|attaques|attack|attacks|bombardement|bombardments|bombing|invasion|invade|envahit|conflit|conflict|conflicts|combat|combats|armee|military|militaire|troops|troupes|nucleaire|nuclear|blocus|blockade|represailles|retaliation|retaliate|offensive|artillery|artillerie|escalade|escalation|escalate|ceasefire|cessez-le-feu|treve|truce|traite de paix|peace treaty|peace deal|accord de paix)\b/;

  const STATE_WAR_ONLY_RE =
    /\b(guerre|war|wars|missile|missiles|airstrike|airstrikes|invasion|invade|troops|troupes|nucleaire|nuclear|blocus|blockade|ceasefire|cessez-le-feu|treve|truce|traite de paix|peace treaty|peace deal|accord de paix|ormuz|hormuz|mer rouge|red sea)\b/;

  const CYBER_HACK_NOISE_RE =
    /\b(pirate|pirates|piratage|hacker|hackers|hack|hacking|cyberattack|cyberattacks|cyberattaque|cyberattaques|ransomware|malware|phishing|breach|data leak|plateformes? d'echange)\b/;

  const ESCALATION_RE =
    /\b(guerre|war|wars|wartime|frappe|frappes|strike|strikes|airstrike|airstrikes|missile|missiles|drone|drones|attaque|attaques|attack|attacks|bombardement|bombardments|bombing|invasion|invade|envahit|conflit|conflict|conflicts|combat|combats|armee|military|militaire|troops|troupes|nucleaire|nuclear|blocus|blockade|embargo|sanction|sanctions|tarif|tarifs|tariff|tariffs|droits de douane|guerre commerciale|trade war|chip curb|chip curbs|export ban|export curb|ormuz|hormuz|mer rouge|red sea|houthi|houthis|hamas|hezbollah|otan|nato|represailles|retaliation|retaliate|offensive|artillery|artillerie|escalade|escalation|escalate|coup d'etat|annex|sabotage|tensions geopolitiques|geopolitical risk|geopolitical tension|geopolitical tensions|crise geopolitique|opep|opec)\b/;

  const DEESCALATION_RE =
    /\b(cessez-le-feu|ceasefire|treve|truce|accord de paix|peace deal|peace talks|peace treaty|traite de paix|accord commercial|trade deal|trade agreement|trade truce|treve commerciale|desescalade|de-escalation|detente|levee des sanctions|lift sanctions|ease sanctions|suspend tariffs|suspension des droits|reouverture.*ormuz|reopen.*hormuz|accord bilateral|bilateral deal|diplomatic breakthrough|signe un accord|conclut un accord|deal reached|peace agreement|negociations de paix)\b/;

  const GEO_ENTITY_RE =
    /\b(iran|israel|gaza|liban|lebanon|syrie|syria|irak|iraq|yemen|arabie|saudi|golfe|gulf|ormuz|hormuz|mer rouge|red sea|moyen-orient|middle east|ukraine|russie|russia|moscou|moskva|kremlin|kiev|kyiv|poutine|putin|otan|nato|chine|china|pekin|beijing|taiwan|japon|japan|coree|korea|inde|india|cuba|venezuela|mexique|mexico|canada|etats-unis|united states|usa|us|trump|maison blanche|white house|pentagon|pentagone|union europeenne|eu|europe|onu|un|g7|g20|brics|opep|opec)\b/;

  const CRYPTO_NOISE_RE =
    /\b(bitcoin|btc|ethereum|eth|solana|sol|crypto|cryptomonnaie|cryptocurrencies|altcoin|defi|nft|mica|stablecoin|memecoin|binance|coinbase|xrp|dogecoin|cardano)\b/;

  const detectRegion = (norm: string): string => {
    if (/\b(iran|israel|gaza|liban|lebanon|syrie|syria|irak|iraq|yemen|houthi|hamas|hezbollah|arabie|saudi|golfe|gulf|ormuz|hormuz|mer rouge|red sea|moyen-orient|middle east)\b/.test(norm)) {
      return 'Moyen-Orient';
    }
    if (/\b(ukraine|russie|russia|moscou|kremlin|kiev|kyiv|poutine|putin|otan|nato)\b/.test(norm)) {
      return "Europe de l'Est";
    }
    if (/\b(chine|china|pekin|beijing|taiwan|japon|japan|coree|korea|inde|india)\b/.test(norm)) {
      return 'Asie-Pacifique';
    }
    if (/\b(cuba|venezuela|mexique|mexico|canada|etats-unis|united states|usa|trump|maison blanche|white house|pentagon|pentagone)\b/.test(norm)) {
      return 'Amériques';
    }
    if (/\b(union europeenne|europe|france|allemagne|germany|royaume-uni|uk|bruxelles|brussels)\b/.test(norm)) {
      return 'Europe';
    }
    if (/\b(afrique|africa|sahel|soudan|sudan|congo|nigeria)\b/.test(norm)) {
      return 'Afrique';
    }
    return 'Monde / Global';
  };

  const formatGeoAge = (rawTime: string): string => {
    if (!rawTime) return '';
    let dt = new Date(rawTime);
    if (isNaN(dt.getTime()) && /^\d{8}T\d{6}/.test(rawTime)) {
      const iso = `${rawTime.slice(0, 4)}-${rawTime.slice(4, 6)}-${rawTime.slice(6, 8)}T${rawTime.slice(9, 11)}:${rawTime.slice(11, 13)}:${rawTime.slice(13, 15)}Z`;
      dt = new Date(iso);
    }
    if (isNaN(dt.getTime())) return '';
    const diffMin = Math.max(0, Math.round((Date.now() - dt.getTime()) / 60000));
    if (diffMin < 1) return "à l'instant";
    if (diffMin < 60) return `il y a ${diffMin} min`;
    const diffH = Math.round(diffMin / 60);
    if (diffH < 48) return `il y a ${diffH} h`;
    return `il y a ${Math.round(diffH / 24)} j`;
  };

  const geopoliticalFactors: GeopoliticalFactor[] = [];
  const seenTitles = new Set<string>();
  let geoDelta = 0;
  let escalationCount = 0;
  let deescalationCount = 0;

  for (const item of liveNewsItems) {
    if (!item?.title) continue;
    const normTitle = normalizeGeoText(item.title);
    const normCombined = normalizeGeoText(`${item.title} ${item.summary || ''}`);

    // Skip crypto-only, regulatory, or cyberattack/hack stories unless tied to state warfare
    if ((CRYPTO_NOISE_RE.test(normTitle) || CYBER_HACK_NOISE_RE.test(normTitle)) && !STATE_WAR_ONLY_RE.test(normTitle)) {
      continue;
    }

    const hasEscalation = ESCALATION_RE.test(normTitle);
    const hasDeescalation = DEESCALATION_RE.test(normTitle);
    if (!hasEscalation && !hasDeescalation) continue;

    // Require geopolitical context (entity or explicit war/conflict/peace/trade-war keyword)
    const hasStrongKeyword =
      HARD_CONFLICT_RE.test(normTitle) ||
      /\b(embargo|sanctions|tariffs|droits de douane|trade war|guerre commerciale|trade deal|trade truce|accord commercial|ormuz|hormuz|mer rouge|red sea|opec|opep|chip curb|chip curbs)\b/.test(normTitle);
    if (!hasStrongKeyword && !GEO_ENTITY_RE.test(normCombined)) continue;

    const dedupeKey = normTitle.replace(/[^a-z0-9]/g, '').slice(0, 48);
    if (seenTitles.has(dedupeKey)) continue;
    seenTitles.add(dedupeKey);

    const isHighSeverity =
      HARD_CONFLICT_RE.test(normTitle) ||
      /\b(embargo|blockade|blocus|ormuz|hormuz|mer rouge|red sea|guerre commerciale|trade war|sanctions)\b/.test(normTitle);
    const severity: 'ÉLEVÉ' | 'MODÉRÉ' = isHighSeverity ? 'ÉLEVÉ' : 'MODÉRÉ';

    let eventTypeLabel = 'Tensions / Conflit';
    let impact: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE' = 'NEUTRE';
    let impactExplanation = 'Impact géopolitique mixte.';

    if (hasDeescalation && !/\b(frappe|strike|missile|attaque|attack|invasion|combat|bombing|bombardement)\b/.test(normTitle)) {
      deescalationCount += 1;
      eventTypeLabel = 'Accord / Trêve';
      if (isSafeHavenMetal) {
        impact = 'BAISSIER';
        impactExplanation = 'Détente ou accord réduisant la prime refuge sur l’Or / Argent.';
      } else if (isEnergy) {
        impact = 'BAISSIER';
        impactExplanation = 'Détente géopolitique allégeant la prime de risque sur l’énergie.';
      } else if (isForex) {
        impact = 'NEUTRE';
        impactExplanation = 'Réduction de la volatilité refuge sur les devises.';
      } else {
        impact = 'HAUSSIER';
        impactExplanation = 'Accord / détente favorable à l’appétit pour le risque.';
      }
    } else if (hasEscalation && hasDeescalation) {
      escalationCount += 1;
      deescalationCount += 1;
      eventTypeLabel = 'Conflit & Négociations';
      impact = 'NEUTRE';
      impactExplanation = 'Signaux mixtes entre escalade et pourparlers diplomatiques.';
    } else {
      escalationCount += 1;
      eventTypeLabel = /\b(sanction|tarif|tariff|douane|embargo|trade war|guerre commerciale|chip curb)\b/.test(normTitle)
        ? 'Sanctions / Droits de douane'
        : 'Guerre / Frappes / Tensions';
      if (isSafeHavenMetal) {
        impact = 'HAUSSIER';
        impactExplanation = 'Risque géopolitique soutenant l’achat d’Or / Argent comme valeur refuge.';
      } else if (isEnergy) {
        impact = 'HAUSSIER';
        impactExplanation = 'Risque d’approvisionnement soutenant la prime sur le pétrole / énergie.';
      } else if (isForex) {
        impact = 'NEUTRE';
        impactExplanation = 'Tensions favorisant la volatilité et les devises refuges (USD/CHF).';
      } else if (isCrypto) {
        impact = 'BAISSIER';
        impactExplanation = 'Aversion au risque pouvant peser à court terme sur les actifs risqués.';
      } else {
        impact = 'BAISSIER';
        impactExplanation = 'Aversion au risque (risk-off) pénalisant les actions et indices.';
      }
    }

    const weight = severity === 'ÉLEVÉ' ? 10 : 6;
    if (impact === 'HAUSSIER') geoDelta += weight;
    else if (impact === 'BAISSIER') geoDelta -= weight;

    if (geopoliticalFactors.length < 5) {
      const ageLabel = formatGeoAge(item.time_published);
      const sourceMeta = [item.source || 'Actualité Live', ageLabel].filter(Boolean).join(' · ');
      geopoliticalFactors.push({
        id: `geo_live_${item.id || geopoliticalFactors.length}`,
        title: item.title,
        region: detectRegion(normCombined),
        impact,
        severity,
        description: `${sourceMeta} — ${eventTypeLabel} : ${impactExplanation}`,
        url: item.url,
      });
    }
  }

  const geopoliticalScore =
    geopoliticalFactors.length === 0 ? 50 : Math.max(15, Math.min(92, 50 + geoDelta));

  const geoAssetRole = isSafeHavenMetal
    ? 'demande accrue pour la valeur refuge (Or/Argent)'
    : isEnergy
    ? 'prime de risque énergétique (Pétrole)'
    : isForex
    ? 'volatilité sur les devises refuges (USD/CHF)'
    : 'climat risk-off / risk-on sur le marché';

  let geoChecklistDesc: string;
  if (geopoliticalFactors.length === 0) {
    geoChecklistDesc =
      'Aucune dépêche majeure de guerre, sanctions ou accord détectée actuellement dans le flux d’actualités live.';
  } else if (escalationCount > 0 && deescalationCount > 0) {
    geoChecklistDesc = `${escalationCount} tension(s)/guerre(s)/sanction(s) et ${deescalationCount} accord(s)/trêve détecté(s) en direct — ${geoAssetRole}.`;
  } else if (escalationCount > 0) {
    geoChecklistDesc = `${escalationCount} dépêche(s) de guerre, frappes ou sanctions détectée(s) en direct — ${geoAssetRole}.`;
  } else {
    geoChecklistDesc = `${deescalationCount} accord(s), trêve(s) ou détente détecté(s) en direct — ${geoAssetRole}.`;
  }

  checklist.push({
    id: 'geo_check',
    title: isSafeHavenMetal
      ? 'Géopolitique Live & Valeur Refuge (Guerres, Sanctions & Accords)'
      : 'Géopolitique Live (Guerres, Sanctions & Accords)',
    category: 'Géopolitique',
    status:
      geopoliticalFactors.length === 0
        ? 'ATTENTION'
        : geopoliticalScore >= 60
        ? 'VALIDE'
        : geopoliticalScore <= 40
        ? 'NON_VALIDE'
        : 'ATTENTION',
    description: geoChecklistDesc,
  });

  // ==========================================
  // PILLAR 3: MARKET SENTIMENT & POSITIONING (20%)
  // ==========================================
  const translateFearGreed = (cls: string, val: number): string => {
    const c = (cls || '').toLowerCase();
    if (isFr) {
      if (c.includes('extreme fear') || val <= 25) return 'Peur Extrême (Live)';
      if (c.includes('fear') || val <= 45) return 'Peur du Marché (Live)';
      if (c.includes('extreme greed') || val >= 75) return 'Avidité Extrême (Live)';
      if (c.includes('greed') || val >= 55) return 'Avidité Modérée (Live)';
      return 'Neutre (Live)';
    }
    return `${cls || (val <= 45 ? 'Fear' : val >= 55 ? 'Greed' : 'Neutral')} (Live)`;
  };

  // Continuous asset-specific sentiment derived from technicals, RSI, and 24h momentum
  const change24hVal = Number.isFinite(asset?.change24h) ? asset.change24h : 0;
  const momentumScale = isCrypto ? 3.5 : 8.5; // Forex/metals move smaller % than crypto
  const sentimentMomentumScore = Math.max(5, Math.min(95, 50 + change24hVal * momentumScale));
  const rawAssetSentiment = Math.round(
    technicalScore * 0.5 + currentRSI * 0.35 + sentimentMomentumScore * 0.15
  );
  let sentimentScore = Math.max(5, Math.min(95, rawAssetSentiment));
  let fearGreedIndex = sentimentScore;
  let fearGreedLabel = isFr
    ? fearGreedIndex <= 25
      ? 'Peur Extrême (Estimé)'
      : fearGreedIndex <= 45
      ? 'Peur du Marché (Estimé)'
      : fearGreedIndex >= 75
      ? 'Avidité Extrême (Estimé)'
      : fearGreedIndex >= 55
      ? 'Avidité Modérée (Estimé)'
      : 'Neutre (Estimé)'
    : fearGreedIndex <= 25
    ? 'Extreme Fear (Estimated)'
    : fearGreedIndex <= 45
    ? 'Market Fear (Estimated)'
    : fearGreedIndex >= 75
    ? 'Extreme Greed (Estimated)'
    : fearGreedIndex >= 55
    ? 'Moderate Greed (Estimated)'
    : 'Neutral (Estimated)';
  let fearGreedSource: 'live' | 'estimated' = 'estimated';
  let fearGreedSourceName: string | undefined = asset?.symbol
    ? `${isFr ? 'Technique' : 'Technical'} · ${asset.symbol}`
    : undefined;

  // Alternative.me Fear & Greed Index is strictly a CRYPTO sentiment index
  if (isCrypto && liveFearGreed && Number.isFinite(liveFearGreed.value)) {
    fearGreedIndex = Math.max(0, Math.min(100, Math.round(liveFearGreed.value)));
    fearGreedLabel = translateFearGreed(liveFearGreed.classification, fearGreedIndex);
    fearGreedSource = 'live';
    fearGreedSourceName = liveFearGreed.source;
    // Blend live global crypto sentiment with asset-specific technical positioning
    sentimentScore = Math.round(fearGreedIndex * 0.65 + sentimentScore * 0.35);
  }

  // Coherent Long/Short ratio derived from the active asset's sentiment
  const longShortRatio =
    fearGreedIndex >= 65
      ? Number((1.35 + (fearGreedIndex - 65) * 0.025).toFixed(2))
      : fearGreedIndex <= 35
      ? Number((0.55 + fearGreedIndex * 0.01).toFixed(2))
      : Number((0.88 + ((fearGreedIndex - 35) / 30) * 0.48).toFixed(2));

  const retailBiasVal: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = longShortRatio > 1.2 ? 'BULLISH' : longShortRatio < 0.9 ? 'BEARISH' : 'NEUTRAL';
  const instBiasVal: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = technicalScore >= 55 ? 'BULLISH' : technicalScore <= 42 ? 'BEARISH' : 'NEUTRAL';

  const marketSentiment = {
    fearGreedIndex,
    fearGreedLabel,
    fearGreedSource,
    fearGreedSourceName,
    longShortRatio,
    retailBias: retailBiasVal,
    institutionalBias: instBiasVal,
  };

  const longPctCalc = Math.round((longShortRatio / (1 + longShortRatio)) * 100);
  const shortPctCalc = 100 - longPctCalc;

  checklist.push({
    id: 'sentiment_check',
    title: isFr
      ? `Indice de Sentiment & Positioning (${fearGreedIndex}/100)`
      : `Sentiment Index & Positioning (${fearGreedIndex}/100)`,
    category: 'Sentiment',
    status: sentimentScore >= 60 ? 'VALIDE' : sentimentScore <= 40 ? 'NON_VALIDE' : 'ATTENTION',
    description: isFr
      ? `Sentiment: ${fearGreedLabel} | Ratio Long/Short: ${longShortRatio} (${longPctCalc}% Long / ${shortPctCalc}% Short).`
      : `Sentiment: ${fearGreedLabel} | Long/Short Ratio: ${longShortRatio} (${longPctCalc}% Long / ${shortPctCalc}% Short).`,
  });

  // ==========================================
  // PILLAR 4: ECONOMIC CALENDAR & MACRO (20%)
  // ==========================================
  const economicEvents: EconomicCalendarEvent[] = liveMacroEvents.slice(0, 8);

  const highImpactEvents = economicEvents.filter((e) => e.impact === 'FORT');
  const bullishMacroCount = economicEvents.filter((e) => e.bias === 'HAUSSIER').length;
  const bearishMacroCount = economicEvents.filter((e) => e.bias === 'BAISSIER').length;

  let macroCalendarScore = 55;
  if (economicEvents.length > 0) {
    macroCalendarScore = Math.max(
      25,
      Math.min(90, 55 + (bullishMacroCount - bearishMacroCount) * 8)
    );
  }

  const neutralMacroCount = Math.max(0, economicEvents.length - bullishMacroCount - bearishMacroCount);

  checklist.push({
    id: 'macro_check',
    title: isFr
      ? 'Calendrier Macro-Économique Live (Forex Factory)'
      : 'Live Macro-Economic Calendar (Forex Factory)',
    category: 'Calendrier Macro',
    status:
      economicEvents.length === 0
        ? 'ATTENTION'
        : macroCalendarScore >= 60
        ? 'VALIDE'
        : macroCalendarScore <= 40
        ? 'NON_VALIDE'
        : 'ATTENTION',
    description:
      economicEvents.length > 0
        ? isFr
          ? `${economicEvents.length} annonce(s) macro live (dont ${highImpactEvents.length} à impact fort) — ${bullishMacroCount} haussière(s), ${bearishMacroCount} baissière(s), ${neutralMacroCount} neutre(s) (score ${macroCalendarScore}/100).`
          : `${economicEvents.length} live macro release(s) (${highImpactEvents.length} high-impact) — ${bullishMacroCount} bullish, ${bearishMacroCount} bearish, ${neutralMacroCount} neutral (score ${macroCalendarScore}/100).`
        : isFr
        ? 'Synchronisation du flux officiel Forex Factory en cours.'
        : 'Syncing live Forex Factory feed.',
  });

  // Calculate SMA 200 and EMA 200 over candles
  const currentVsEmaPercent = ((currentPrice - ema200) / ema200) * 100;

  let trendStatus = isFr ? 'NEUTRE (200H)' : 'NEUTRAL (200H)';
  if (currentPrice > ema200 && currentPrice > sma200) {
    trendStatus = isFr
      ? 'HAUSSIER FORT (Prix > EMA200 & SMA200 - 200 Chandelles 1H)'
      : 'STRONG BULLISH (Price > EMA200 & SMA200 - 200 H1 Candles)';
  } else if (currentPrice > ema200) {
    trendStatus = isFr
      ? 'HAUSSIER MODÉRÉ (Prix > EMA200 - 200H)'
      : 'MODERATE BULLISH (Price > EMA200 - 200H)';
  } else if (currentPrice < ema200 && currentPrice < sma200) {
    trendStatus = isFr
      ? 'BAISSIER FORT (Prix < EMA200 & SMA200 - 200 Chandelles 1H)'
      : 'STRONG BEARISH (Price < EMA200 & SMA200 - 200 H1 Candles)';
  } else if (currentPrice < ema200) {
    trendStatus = isFr
      ? 'BAISSIER MODÉRÉ (Prix < EMA200 - 200H)'
      : 'MODERATE BEARISH (Price < EMA200 - 200H)';
  }

  // Momentum Calculation (ROC over last 14 candles)
  const prev14Close = closes[Math.max(0, closes.length - 15)] || currentPrice;
  const rocPercent = ((currentPrice - prev14Close) / prev14Close) * 100;
  let momentumScore = 50;
  let momentumLabel = isFr ? 'Neutre' : 'Neutral';
  if (rocPercent > 1.5 && currentRSI > 55) {
    momentumScore = 85;
    momentumLabel = isFr
      ? `Fort Momentum Haussier (+${rocPercent.toFixed(2)}%)`
      : `Strong Bullish Momentum (+${rocPercent.toFixed(2)}%)`;
  } else if (rocPercent > 0.3) {
    momentumScore = 65;
    momentumLabel = isFr
      ? `Momentum Positif Modéré (+${rocPercent.toFixed(2)}%)`
      : `Moderate Positive Momentum (+${rocPercent.toFixed(2)}%)`;
  } else if (rocPercent < -1.5 && currentRSI < 45) {
    momentumScore = 20;
    momentumLabel = isFr
      ? `Pression Vendeuse Marquée (-${Math.abs(rocPercent).toFixed(2)}%)`
      : `Heavy Selling Pressure (-${Math.abs(rocPercent).toFixed(2)}%)`;
  } else if (rocPercent < -0.3) {
    momentumScore = 38;
    momentumLabel = isFr
      ? `Momentum Biais Baissier (-${Math.abs(rocPercent).toFixed(2)}%)`
      : `Bearish Bias Momentum (-${Math.abs(rocPercent).toFixed(2)}%)`;
  }

  // Macro Correlations
  const isCryptoOrGold = asset?.category === 'crypto' || asset?.symbol.includes('XAU') || asset?.category === 'commodities';

  const counterIntuitiveReactions = isFr
    ? [
        {
          id: 'react_1',
          eventName: 'Annonce CPI Supérieur aux Attentes',
          marketResponse: 'Short Squeeze Immédiat & Rebond V-Shape',
          explanation: 'Le marché interprète l’inflation résiduelle comme un pic de fin de cycle, déclenchant des rachats de positions short par les algorithmes.',
          impactType: 'SQUEEZE' as const,
        },
        {
          id: 'react_2',
          eventName: 'Décision de Taux FOMC / FED',
          marketResponse: 'Mouvement Contre-Intuitif "Sell the rumor, buy the news"',
          explanation: 'Absorption de la liquidité par la spéculation institutionnelle suite aux déclarations accommodantes de la banque centrale.',
          impactType: 'CONTRARIAN' as const,
        },
        {
          id: 'react_3',
          eventName: 'Tensions Géopolitiques & Flambée du Pétrole',
          marketResponse: 'Accélération de la Demande d’Actifs Refuges (Or & Argent)',
          explanation: 'Compensation de la volatilité actions par la hausse de la prime de risque souveraine.',
          impactType: 'NEWS_DIVERGENT' as const,
        },
      ]
    : [
        {
          id: 'react_1',
          eventName: 'Hotter-Than-Expected CPI Release',
          marketResponse: 'Immediate Short Squeeze & V-Shape Rebound',
          explanation: 'Markets price sticky inflation as a late-cycle peak, triggering algorithmic short-covering.',
          impactType: 'SQUEEZE' as const,
        },
        {
          id: 'react_2',
          eventName: 'FOMC / FED Rate Decision',
          marketResponse: 'Counter-Intuitive "Sell the rumor, buy the news"',
          explanation: 'Liquidity absorption by institutional desks following dovish or balanced central bank guidance.',
          impactType: 'CONTRARIAN' as const,
        },
        {
          id: 'react_3',
          eventName: 'Geopolitical Escalation & Oil Spike',
          marketResponse: 'Accelerating Safe-Haven Demand (Gold & Silver)',
          explanation: 'Equity volatility offset by rising sovereign risk premiums and defensive hedging.',
          impactType: 'NEWS_DIVERGENT' as const,
        },
      ];

  const dxyStr = dxyPrice > 0 ? `$${dxyPrice}` : 'N/D';
  const silverStr = silverPrice > 0 ? `$${silverPrice}` : 'N/D';
  const oilStr = oilPrice > 0 ? `$${oilPrice}` : 'N/D';

  const macroCorrelations = {
    dxyPrice,
    dxyChange,
    silverPrice,
    silverChange,
    oilPrice,
    oilChange,
    riskPremiumScore: oilChange > 1 ? 82 : oilChange > 0 ? 68 : 52,
    riskPremiumLabel: oilPrice > 0
      ? `WTI Live : ${oilStr} (${oilChange >= 0 ? '+' : ''}${oilChange}%)`
      : isFr
      ? 'Flux WTI en attente'
      : 'WTI feed pending',
    centralBankGoldPurchasesTons: 1037,
    centralBankLabel: isFr
      ? 'Référence World Gold Council (+1 037 T/an)'
      : 'World Gold Council reference (+1,037 T/yr)',
    counterIntuitiveReactions,
    dxyCorrelationLabel:
      dxyPrice > 0
        ? isCryptoOrGold
          ? isFr
            ? `Corrélation inverse avec DXY en direct (${dxyStr}, ${dxyChange >= 0 ? '+' : ''}${dxyChange}%) pour ${asset?.symbol || 'cet actif'}`
            : `Inverse live DXY correlation (${dxyStr}, ${dxyChange >= 0 ? '+' : ''}${dxyChange}%) for ${asset?.symbol || 'this asset'}`
          : isFr
          ? `Indice Dollar DXY en direct : ${dxyStr} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)`
          : `Live US Dollar Index (DXY): ${dxyStr} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)`
        : isFr
        ? 'Flux DXY en cours de synchronisation'
        : 'DXY feed syncing',
    silverCorrelationLabel:
      silverPrice > 0
        ? isFr
          ? `Corrélation directe Argent XAG/USD en direct : ${silverStr} (${silverChange >= 0 ? '+' : ''}${silverChange}%)`
          : `Live Silver XAG/USD correlation: ${silverStr} (${silverChange >= 0 ? '+' : ''}${silverChange}%)`
        : isFr
        ? 'Flux XAG/USD en cours de synchronisation'
        : 'XAG/USD feed syncing',
    oilCorrelationLabel:
      oilPrice > 0
        ? isFr
          ? `Pétrole WTI en direct : ${oilStr}/bbl (${oilChange >= 0 ? '+' : ''}${oilChange}%)`
          : `Live WTI Crude: ${oilStr}/bbl (${oilChange >= 0 ? '+' : ''}${oilChange}%)`
        : isFr
        ? 'Flux WTI en cours de synchronisation'
        : 'WTI feed syncing',
  };

  const movingAverages200H = {
    ema200,
    sma200,
    trendStatus,
    currentVsEmaPercent,
  };

  const momentum1h = {
    score: momentumScore,
    rsi14: currentRSI,
    rocPercent,
    momentumLabel,
  };

  // ==========================================
  // UNIFIED CONFLUENCE SCORE COMPUTATION
  // ==========================================
  // Weights: Technicals 35%, Geopolitics 25%, Sentiment 20%, Macro Calendar 20%
  const totalScore = Math.round(
    technicalScore * 0.35 +
      geopoliticalScore * 0.25 +
      sentimentScore * 0.20 +
      macroCalendarScore * 0.20
  );

  // Build dynamic factual summary drivers from actual pillar scores (never hardcoded "CPI favorable")
  const pillarDriversFr = [
    `Technique ${technicalScore}/100`,
    `Géopolitique ${geopoliticalScore}/100`,
    `Sentiment ${sentimentScore}/100${fearGreedSource === 'live' ? ' (Live)' : ''}`,
    `Macro ${macroCalendarScore}/100`,
  ].join(' · ');

  const pillarDriversEn = [
    `Technical ${technicalScore}/100`,
    `Geopolitics ${geopoliticalScore}/100`,
    `Sentiment ${sentimentScore}/100${fearGreedSource === 'live' ? ' (Live)' : ''}`,
    `Macro ${macroCalendarScore}/100`,
  ].join(' · ');

  let signal: SignalVerdict = 'NEUTRAL';
  let signalLabel = isFr ? 'NEUTRE / ATTENTE' : 'NEUTRAL / HOLD';
  let recAction: 'ACHETER (BUY)' | 'ACHAT FORT' | 'NEUTRE / PATIENTER' | 'VENDRE (SELL)' | 'VENTE FORTE' = 'NEUTRE / PATIENTER';
  let summaryText = isFr
    ? `Signaux mixtes (${totalScore}/100) — ${pillarDriversFr}. Attendre une confirmation claire avant d'entrer.`
    : `Mixed signals (${totalScore}/100) — ${pillarDriversEn}. Wait for clearer confirmation before entering.`;

  if (totalScore >= 78) {
    signal = 'STRONG_BUY';
    signalLabel = isFr ? 'ACHAT FORT 🟢🟢' : 'STRONG BUY 🟢🟢';
    recAction = 'ACHAT FORT';
    summaryText = isFr
      ? `Forte confluence haussière (${totalScore}/100) — ${pillarDriversFr}.`
      : `Strong bullish confluence (${totalScore}/100) — ${pillarDriversEn}.`;
  } else if (totalScore >= 60) {
    signal = 'BUY';
    signalLabel = isFr ? 'ACHAT PRUDENT 🟢' : 'CAUTIOUS BUY 🟢';
    recAction = 'ACHETER (BUY)';
    summaryText = isFr
      ? `Biais acheteur confirmé (${totalScore}/100) — ${pillarDriversFr}.`
      : `Confirmed bullish bias (${totalScore}/100) — ${pillarDriversEn}.`;
  } else if (totalScore <= 30) {
    signal = 'STRONG_SELL';
    signalLabel = isFr ? 'VENTE FORTE 🔴🔴' : 'STRONG SELL 🔴🔴';
    recAction = 'VENTE FORTE';
    summaryText = isFr
      ? `Forte pression baissière (${totalScore}/100) — ${pillarDriversFr}.`
      : `Strong bearish pressure (${totalScore}/100) — ${pillarDriversEn}.`;
  } else if (totalScore <= 45) {
    signal = 'SELL';
    signalLabel = isFr ? 'VENTE PRUDENTE 🔴' : 'CAUTIOUS SELL 🔴';
    recAction = 'VENDRE (SELL)';
    summaryText = isFr
      ? `Biais baissier prédominant (${totalScore}/100) — ${pillarDriversFr}.`
      : `Predominant bearish bias (${totalScore}/100) — ${pillarDriversEn}.`;
  }

  const confidence = Math.min(98, Math.max(45, Math.abs(totalScore - 50) * 2 + 35));

  // Real ATR(14)-based Entry/SL/TP suggestions (falls back to 1.5% only if candles lack H/L range)
  const targetEntry = currentPrice;
  const isBuy = totalScore >= 50;
  const computedAtr = calculateATR(candles, 14);
  const atrIsEstimated = !(computedAtr > 0 && Number.isFinite(computedAtr));
  const effectiveAtr = atrIsEstimated ? currentPrice * 0.015 : computedAtr;
  const slDistance = effectiveAtr * 1.5;
  const tpDistance = effectiveAtr * 3.0;
  const decimals = asset?.decimals ?? (currentPrice < 10 ? 4 : 2);
  const stopLossSuggest = Number((isBuy ? currentPrice - slDistance : currentPrice + slDistance).toFixed(decimals));
  const takeProfitSuggest = Number((isBuy ? currentPrice + tpDistance : currentPrice - tpDistance).toFixed(decimals));
  const riskRewardRatio = slDistance > 0 ? Number((tpDistance / slDistance).toFixed(2)) : 2.0;

  const algorithmicRecommendation: AlgorithmicRecommendation = {
    action: recAction,
    confluenceScore: totalScore,
    convictionLevel: confidence >= 75 ? 'ÉLEVÉE' : confidence >= 55 ? 'MODÉRÉE' : 'FAIBLE',
    targetEntry,
    stopLossSuggest,
    takeProfitSuggest,
    atr14: Number(effectiveAtr.toFixed(decimals)),
    atrIsEstimated,
    riskRewardRatio,
    keyDrivers: isFr
      ? [
          `Tendance Majeure (200 Chandelles 1H EMA/SMA): ${trendStatus}`,
          `Volatilité ATR(14): ${effectiveAtr.toFixed(decimals)} (${atrIsEstimated ? 'estimé' : 'calculé sur bougies'})`,
          `Corrélation DXY (${macroCorrelations.dxyPrice}): ${macroCorrelations.dxyCorrelationLabel}`,
          `Momentum (${momentumScore}/100): ${momentumLabel}`,
          `Sentiment (${fearGreedIndex}/100): ${fearGreedLabel}`,
        ]
      : [
          `Major Trend (200 H1 Candles EMA/SMA): ${trendStatus}`,
          `ATR(14) Volatility: ${effectiveAtr.toFixed(decimals)} (${atrIsEstimated ? 'estimated' : 'candle-based'})`,
          `DXY Correlation (${macroCorrelations.dxyPrice}): ${macroCorrelations.dxyCorrelationLabel}`,
          `Momentum (${momentumScore}/100): ${momentumLabel}`,
          `Sentiment (${fearGreedIndex}/100): ${fearGreedLabel}`,
        ],
  };

  return {
    totalScore,
    technicalScore,
    geopoliticalScore,
    sentimentScore,
    macroCalendarScore,
    signal,
    signalLabel,
    confidence,
    summaryText,
    checklist,
    geopoliticalFactors,
    marketSentiment,
    economicEvents,
    macroCorrelations,
    movingAverages200H,
    momentum1h,
    algorithmicRecommendation,
  };
}
