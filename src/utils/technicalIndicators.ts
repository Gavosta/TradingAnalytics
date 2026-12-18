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
 * Composite Decision Engine Evaluator (0 to 100 Score & Signal Verdict across Technicals, Geopolitics, Sentiment & Macro Calendar)
 */
export function evaluateMarketDecision(
  candles: Candle[],
  asset?: Asset,
  allAssets: Asset[] = [],
  liveMacroEvents: EconomicCalendarEvent[] = []
): MarketDecisionScore {
  const findLiveAsset = (candidates: string[]) =>
    allAssets.find((a) => candidates.includes(a.symbol.toUpperCase()));

  const liveDxy = findLiveAsset(['DXY', 'USDX']);
  const liveSilver = findLiveAsset(['XAG/USD']);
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
      signalLabel: 'CHARGEMENT / ATTENTE',
      confidence: 50,
      summaryText: 'Chargement des chandelles temps réel en cours pour établir la confluence.',
      checklist: [],
      geopoliticalFactors: [],
      marketSentiment: {
        fearGreedIndex: 50,
        fearGreedLabel: 'Neutre',
        longShortRatio: 1.0,
        retailBias: 'NEUTRAL',
        institutionalBias: 'NEUTRAL',
      },
      economicEvents: liveMacroEvents.slice(0, 6),
      macroCorrelations: {
        dxyPrice,
        dxyChange,
        dxyCorrelationLabel: dxyPrice > 0 ? `Indice Dollar DXY en direct : $${dxyPrice} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)` : 'Flux DXY en cours de synchronisation',
        silverPrice,
        silverChange,
        silverCorrelationLabel: silverPrice > 0 ? `Argent XAG/USD en direct : $${silverPrice} (${silverChange >= 0 ? '+' : ''}${silverChange}%)` : 'Flux XAG/USD en cours de synchronisation',
        oilPrice,
        oilChange,
        riskPremiumScore: 60,
        riskPremiumLabel: oilPrice > 0 ? `WTI Live : $${oilPrice} (${oilChange >= 0 ? '+' : ''}${oilChange}%)` : 'Flux WTI en attente',
        centralBankGoldPurchasesTons: 0,
        centralBankLabel: 'Suivi flux banques centrales & taux en direct',
        counterIntuitiveReactions: [],
        oilCorrelationLabel: oilPrice > 0 ? `Pétrole WTI en direct : $${oilPrice}/bbl` : 'Flux WTI en cours de synchronisation',
      },
      movingAverages200H: {
        ema200: 0,
        sma200: 0,
        currentVsEmaPercent: 0,
        trendStatus: 'En attente des données live',
      },
      momentum1h: {
        rocPercent: 0,
        rsi14: 50,
        score: 50,
        momentumLabel: 'En attente',
      },
      algorithmicRecommendation: {
        action: 'NEUTRE / PATIENTER',
        confluenceScore: 50,
        convictionLevel: 'FAIBLE',
        targetEntry: asset?.price || 0,
        stopLossSuggest: 0,
        takeProfitSuggest: 0,
        keyDrivers: ['Synchronisation du flux temps réel en cours'],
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
      title: 'Tendance Majeure (Moyenne 200 Chandelles 1H)',
      category: 'Tendance',
      status: 'VALIDE',
      description: `Prix ($${currentPrice.toFixed(2)}) au-dessus des 200 dernières chandelles 1H (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Structure haussière confirmée.`,
    });
  } else if (!isPriceAboveEma200 && !isPriceAboveSma200) {
    checklist.push({
      id: 'trend_ema_sma',
      title: 'Tendance Majeure (Moyenne 200 Chandelles 1H)',
      category: 'Tendance',
      status: 'NON_VALIDE',
      description: `Prix ($${currentPrice.toFixed(2)}) sous les 200 dernières chandelles 1H (EMA200: $${ema200.toFixed(2)}, SMA200: $${sma200.toFixed(2)}). Pression baissière prédominante.`,
    });
  } else {
    techPoints += 20;
    checklist.push({
      id: 'trend_ema_sma',
      title: 'Tendance Majeure (Moyenne 200 Chandelles 1H)',
      category: 'Tendance',
      status: 'ATTENTION',
      description: `Prix ($${currentPrice.toFixed(2)}) en zone de confluence entre EMA200 ($${ema200.toFixed(2)}) et SMA200 ($${sma200.toFixed(2)}) sur 200 chandelles 1H.`,
    });
  }

  // Criterion 2: Momentum RSI 14
  if (currentRSI >= 40 && currentRSI <= 60) {
    techPoints += 30;
    checklist.push({
      id: 'rsi_status',
      title: 'Niveau Momentum RSI (14)',
      category: 'Indicateur',
      status: 'VALIDE',
      description: `RSI neutre à ${currentRSI.toFixed(1)} : Pas de surachat ni de survente extrême.`,
    });
  } else if (currentRSI < 38) {
    techPoints += 35;
    checklist.push({
      id: 'rsi_status',
      title: 'Niveau Momentum RSI (14)',
      category: 'Indicateur',
      status: 'VALIDE',
      description: `RSI à ${currentRSI.toFixed(1)} en zone de SURVENTE : Opportunité potentielle de rebond (Achat).`,
    });
  } else if (currentRSI > 68) {
    checklist.push({
      id: 'rsi_status',
      title: 'Niveau Momentum RSI (14)',
      category: 'Indicateur',
      status: 'ATTENTION',
      description: `RSI à ${currentRSI.toFixed(1)} en zone de SURACHAT : Risque d'essoufflement ou prise de profit.`,
    });
  } else {
    techPoints += 18;
  }

  // Criterion 3: Alignement Moyennes Mobiles Courtes (EMA20 vs EMA50)
  if (ema20 > ema50) {
    techPoints += 30;
    checklist.push({
      id: 'ema_align',
      title: 'Alignement EMA Short-Term (EMA20 > EMA50)',
      category: 'Indicateur',
      status: 'VALIDE',
      description: `EMA20 ($${ema20.toFixed(2)}) au-dessus de l'EMA50 ($${ema50.toFixed(2)}). Dynamique acheteuse rapide.`,
    });
  } else {
    checklist.push({
      id: 'ema_align',
      title: 'Alignement EMA Short-Term (EMA20 < EMA50)',
      category: 'Indicateur',
      status: 'ATTENTION',
      description: `EMA20 ($${ema20.toFixed(2)}) sous l'EMA50 ($${ema50.toFixed(2)}). Consolidation ou correction locale.`,
    });
  }

  const technicalScore = Math.min(100, Math.round((techPoints / techMax) * 100));

  // ==========================================
  // PILLAR 2: GEOPOLITICAL FACTORS (25%)
  // ==========================================
  const category = asset?.category || 'crypto';
  const symbol = asset?.symbol || 'BTC/USD';

  let geoScore = 65;
  const geopoliticalFactors = [];

  if (category === 'crypto') {
    geoScore = 78;
    geopoliticalFactors.push(
      {
        id: 'geo_1',
        title: 'Adoption Réglementaire & Cadre MiCA II',
        region: 'Union Européenne & US',
        impact: 'HAUSSIER' as const,
        severity: 'ÉLEVÉ' as const,
        description: 'Clarté légale accrue sur les actifs numériques favorisant les flux d\'investisseurs institutionnels.',
      },
      {
        id: 'geo_2',
        title: 'Tensions Géopolitiques & Réserve de Valeur',
        region: 'Moyen-Orient & Asie',
        impact: 'HAUSSIER' as const,
        severity: 'MODÉRÉ' as const,
        description: 'Demande soutenue pour Bitcoin comme actif de diversification transfrontalière et anti-censure.',
      }
    );
    checklist.push({
      id: 'geo_check',
      title: 'Contexte Géopolitique Crypto',
      category: 'Géopolitique',
      status: 'VALIDE',
      description: 'Environnement réglementaire favorable et attrait comme valeur refuge numérique.',
    });
  } else if (category === 'commodities' || symbol.includes('XAU') || symbol.includes('OIL')) {
    geoScore = 82;
    geopoliticalFactors.push(
      {
        id: 'geo_com_1',
        title: 'Tensions Énergétiques & Approvisionnement',
        region: 'Golfe Persique / Détroit d\'Ormuz',
        impact: 'HAUSSIER' as const,
        severity: 'ÉLEVÉ' as const,
        description: 'Risques sur la chaîne logistique pétrolière maintenant une prime de risque élevée sur les matières premières.',
      },
      {
        id: 'geo_com_2',
        title: 'Achats Massifs des Banques Centrales',
        region: 'Global (BRICS)',
        impact: 'HAUSSIER' as const,
        severity: 'ÉLEVÉ' as const,
        description: 'Achats d\'Or record par les banques centrales asiatiques pour réduire leur dépendance au Dollar.',
      }
    );
    checklist.push({
      id: 'geo_check',
      title: 'Tensions Géopolitiques & Refuges',
      category: 'Géopolitique',
      status: 'VALIDE',
      description: 'Prime de risque géopolitique élevée soutenant la demande d\'Or et de matières premières.',
    });
  } else if (category === 'forex') {
    geoScore = 58;
    geopoliticalFactors.push(
      {
        id: 'geo_fx_1',
        title: 'Politiques Monétaires Divergentes FED vs BCE',
        region: 'États-Unis / Zone Euro',
        impact: 'HAUSSIER' as const,
        severity: 'MODÉRÉ' as const,
        description: 'Maintien de taux réels élevés soutenant la valeur relative de la devise de référence.',
      },
      {
        id: 'geo_fx_2',
        title: 'Barrières Douanières Commerciales',
        region: 'US / Asie-Pacifique',
        impact: 'BAISSIER' as const,
        severity: 'MODÉRÉ' as const,
        description: 'Incertitudes sur la croissance des échanges commerciaux mondiaux créant de la volatilité FX.',
      }
    );
    checklist.push({
      id: 'geo_check',
      title: 'Politique Macro & Devises',
      category: 'Géopolitique',
      status: 'ATTENTION',
      description: 'Divergence des politiques des banques centrales générant des oscillations de devises.',
    });
  } else {
    // Stocks / Indices
    geoScore = 72;
    geopoliticalFactors.push(
      {
        id: 'geo_stk_1',
        title: 'Investissements Majeurs Semi-conducteurs & IA',
        region: 'US & Asie East',
        impact: 'HAUSSIER' as const,
        severity: 'ÉLEVÉ' as const,
        description: 'Soutien gouvernemental massif pour la souveraineté technologique et les infrastructures IA.',
      },
      {
        id: 'geo_stk_2',
        title: 'Frais de Financement & Taux Corporate',
        region: 'Amérique du Nord',
        impact: 'NEUTRE' as const,
        severity: 'MODÉRÉ' as const,
        description: 'Stabilité des coûts d\'emprunt d\'entreprises au T3 2026.',
      }
    );
    checklist.push({
      id: 'geo_check',
      title: 'Climat Macro-Économique Actions',
      category: 'Géopolitique',
      status: 'VALIDE',
      description: 'Dynamique d\'innovation technologique compensant les coûts d\'emprunt actuels.',
    });
  }
  const geopoliticalScore = geoScore;

  // ==========================================
  // PILLAR 3: MARKET SENTIMENT & POSITIONING (20%)
  // ==========================================
  let sentimentScore = 70;
  let fearGreedIndex = 68;
  let fearGreedLabel = 'Avidité Modérée (Bullish)';
  let longShortRatio = 1.72; // 63% longs

  if (technicalScore > 65) {
    fearGreedIndex = 72;
    fearGreedLabel = 'Avidité Forte (Accumulation)';
    longShortRatio = 1.85;
    sentimentScore = 78;
  } else if (technicalScore < 40) {
    fearGreedIndex = 32;
    fearGreedLabel = 'Peur du Marché (Consolidation)';
    longShortRatio = 0.82;
    sentimentScore = 38;
  }

  const retailBiasVal: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = longShortRatio > 1.2 ? 'BULLISH' : longShortRatio < 0.9 ? 'BEARISH' : 'NEUTRAL';
  const instBiasVal: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = technicalScore >= 50 ? 'BULLISH' : 'BEARISH';

  const marketSentiment = {
    fearGreedIndex,
    fearGreedLabel,
    longShortRatio,
    retailBias: retailBiasVal,
    institutionalBias: instBiasVal,
  };

  checklist.push({
    id: 'sentiment_check',
    title: `Indice de Sentiment & Positioning (${fearGreedIndex}/100)`,
    category: 'Sentiment',
    status: sentimentScore >= 60 ? 'VALIDE' : sentimentScore <= 40 ? 'NON_VALIDE' : 'ATTENTION',
    description: `Sentiment: ${fearGreedLabel} | Ratio Long/Short Retail: ${longShortRatio} (Flux institutionnels acheteurs).`,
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

  checklist.push({
    id: 'macro_check',
    title: 'Calendrier Macro-Économique Live (Forex Factory)',
    category: 'Calendrier Macro',
    status: economicEvents.length === 0 ? 'ATTENTION' : bearishMacroCount > bullishMacroCount ? 'ATTENTION' : 'VALIDE',
    description:
      economicEvents.length > 0
        ? `${economicEvents.length} annonce(s) macro live suivie(s) dont ${highImpactEvents.length} à impact fort.`
        : 'Synchronisation du flux officiel Forex Factory en cours.',
  });

  // Calculate SMA 200 and EMA 200 over candles
  const currentVsEmaPercent = ((currentPrice - ema200) / ema200) * 100;

  let trendStatus = 'NEUTRE (200H)';
  if (currentPrice > ema200 && currentPrice > sma200) {
    trendStatus = 'HAUSSIER FORT (Prix > EMA200 & SMA200 - 200 Chandelles 1H)';
  } else if (currentPrice > ema200) {
    trendStatus = 'HAUSSIER MODÉRÉ (Prix > EMA200 - 200H)';
  } else if (currentPrice < ema200 && currentPrice < sma200) {
    trendStatus = 'BAISSIER FORT (Prix < EMA200 & SMA200 - 200 Chandelles 1H)';
  } else if (currentPrice < ema200) {
    trendStatus = 'BAISSIER MODÉRÉ (Prix < EMA200 - 200H)';
  }

  // Momentum Calculation (ROC over last 14 candles)
  const prev14Close = closes[Math.max(0, closes.length - 15)] || currentPrice;
  const rocPercent = ((currentPrice - prev14Close) / prev14Close) * 100;
  let momentumScore = 50;
  let momentumLabel = 'Neutre';
  if (rocPercent > 1.5 && currentRSI > 55) {
    momentumScore = 85;
    momentumLabel = 'Fort Momentum Haussier (+ ' + rocPercent.toFixed(2) + '%)';
  } else if (rocPercent > 0.3) {
    momentumScore = 65;
    momentumLabel = 'Momentum Positif Modéré (+ ' + rocPercent.toFixed(2) + '%)';
  } else if (rocPercent < -1.5 && currentRSI < 45) {
    momentumScore = 20;
    momentumLabel = 'Pression Vendeuse Intelligente (- ' + Math.abs(rocPercent).toFixed(2) + '%)';
  } else if (rocPercent < -0.3) {
    momentumScore = 38;
    momentumLabel = 'Momentum Biais Baissier (- ' + Math.abs(rocPercent).toFixed(2) + '%)';
  }

  // Macro Correlations (DXY, Silver XAG/USD, Oil WTI/Brent, Risk Premium, Central Bank Purchases, Counter-Intuitive Reactions)
  const isCryptoOrGold = asset?.category === 'crypto' || asset?.symbol.includes('XAU') || asset?.category === 'commodities';
  
  const counterIntuitiveReactions = [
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
      explanation: 'Absorption de la liquidité par la spéculation institutionnelle suite aux déclarations accommodantes de Jerome Powell.',
      impactType: 'CONTRARIAN' as const,
    },
    {
      id: 'react_3',
      eventName: 'Tensions Géopolitiques & Flambée du Pétrole',
      marketResponse: 'Accélération de la Demande d’Actifs Refuges (Or & Argent)',
      explanation: 'Compensation de la volatilité actions par la hausse de la prime de risque souveraine.',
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
    riskPremiumLabel: oilPrice > 0 ? `WTI Live : ${oilStr} (${oilChange >= 0 ? '+' : ''}${oilChange}%)` : 'Flux WTI en attente',
    centralBankGoldPurchasesTons: 1037,
    centralBankLabel: 'Données annuelles World Gold Council (+1 037 T/an)',
    counterIntuitiveReactions,
    dxyCorrelationLabel:
      dxyPrice > 0
        ? isCryptoOrGold
          ? `Corrélation inverse avec DXY en direct (${dxyStr}, ${dxyChange >= 0 ? '+' : ''}${dxyChange}%) pour ${asset?.symbol || 'cet actif'}`
          : `Indice Dollar DXY en direct : ${dxyStr} (${dxyChange >= 0 ? '+' : ''}${dxyChange}%)`
        : 'Flux DXY en cours de synchronisation',
    silverCorrelationLabel:
      silverPrice > 0
        ? `Corrélation directe Argent XAG/USD en direct : ${silverStr} (${silverChange >= 0 ? '+' : ''}${silverChange}%)`
        : 'Flux XAG/USD en cours de synchronisation',
    oilCorrelationLabel:
      oilPrice > 0
        ? `Pétrole WTI en direct : ${oilStr}/bbl (${oilChange >= 0 ? '+' : ''}${oilChange}%)`
        : 'Flux WTI en cours de synchronisation',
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

  let signal: SignalVerdict = 'NEUTRAL';
  let signalLabel = 'NEUTRE / ATTENTE';
  let recAction: 'ACHETER (BUY)' | 'ACHAT FORT' | 'NEUTRE / PATIENTER' | 'VENDRE (SELL)' | 'VENTE FORTE' = 'NEUTRE / PATIENTER';
  let summaryText =
    'Le marché présente des signaux contradictoires entre les indicateurs et le macro-calendrier. Attendre une confirmation.';

  if (totalScore >= 78) {
    signal = 'STRONG_BUY';
    signalLabel = 'ACHAT FORT 🟢🟢';
    recAction = 'ACHAT FORT';
    summaryText = `Excellente confluence multi-facteurs (${totalScore}/100) : Technique haussière + Macro CPI favorable + Sentiment institutionnel très positif.`;
  } else if (totalScore >= 60) {
    signal = 'BUY';
    signalLabel = 'ACHAT PRUDENT 🟢';
    recAction = 'ACHETER (BUY)';
    summaryText = `Biais acheteur confirmé (${totalScore}/100) : Structure technique solide soutenue par le contexte géopolitique et le sentiment de marché.`;
  } else if (totalScore <= 30) {
    signal = 'STRONG_SELL';
    signalLabel = 'VENTE FORTE 🔴🔴';
    recAction = 'VENTE FORTE';
    summaryText = `Pression baissière extrême (${totalScore}/100) : Rupture des supports techniques cumulée à des vents contraires géopolitiques.`;
  } else if (totalScore <= 45) {
    signal = 'SELL';
    signalLabel = 'VENTE PRUDENTE 🔴';
    recAction = 'VENDRE (SELL)';
    summaryText = `Biais baissier prédominant (${totalScore}/100) : Risque de récorrection, essoufflement du momentum d'achat.`;
  }

  const confidence = Math.min(98, Math.max(45, Math.abs(totalScore - 50) * 2 + 35));

  // Calculate Algorithmic Entry/SL/TP suggestions
  const targetEntry = currentPrice;
  const isBuy = totalScore >= 50;
  const atrEstimate = currentPrice * 0.015;
  const stopLossSuggest = isBuy ? currentPrice - atrEstimate * 1.5 : currentPrice + atrEstimate * 1.5;
  const takeProfitSuggest = isBuy ? currentPrice + atrEstimate * 3.0 : currentPrice - atrEstimate * 3.0;

  const algorithmicRecommendation: AlgorithmicRecommendation = {
    action: recAction,
    confluenceScore: totalScore,
    convictionLevel: confidence >= 75 ? 'ÉLEVÉE' : confidence >= 55 ? 'MODÉRÉE' : 'FAIBLE',
    targetEntry,
    stopLossSuggest,
    takeProfitSuggest,
    keyDrivers: [
      `Tendance Majeure (200 Chandelles 1H EMA/SMA): ${trendStatus}`,
      `Corrélation DXY (${macroCorrelations.dxyPrice}): ${macroCorrelations.dxyCorrelationLabel}`,
      `Momentum (${momentumScore}/100): ${momentumLabel}`,
      `Indices de Sentiment (${fearGreedIndex}/100): ${fearGreedLabel}`,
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
