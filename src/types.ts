export type AssetCategory = 'crypto' | 'forex' | 'stocks' | 'commodities' | 'indices';

export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D';

export interface Candle {
  time: number; // Unix timestamp in seconds or ISO
  timeStr: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Asset {
  symbol: string;
  name: string;
  category: AssetCategory;
  price: number;
  change24h: number;
  change24hAmount: number;
  high24h: number;
  low24h: number;
  volume24h: string;
  decimals: number;
}

export interface TechnicalIndicatorsConfig {
  rsi: { enabled: boolean; period: number; overbought: number; oversold: number };
  ema: { enabled: boolean; showEma20: boolean; showEma50: boolean; showEma200: boolean };
  stochastic: { enabled: boolean; kPeriod: number; dPeriod: number };
  supportResistance: { enabled: boolean };
  volume: { enabled: boolean };
}

export type DrawingToolType =
  | 'cursor'
  | 'eraser'
  | 'trendline'
  | 'horizontal'
  | 'rectangle'
  | 'pencil'
  | 'text'
  | 'measure_pips';

export interface ChartPoint {
  candleIndex: number;
  price: number;
}

export interface ChartDrawing {
  id: string;
  type: DrawingToolType;
  points: ChartPoint[];
  color: string;
  lineWidth: number;
  text?: string;
  freehandPoints?: ChartPoint[];
}

export interface RSIResult {
  value: number;
  status: 'SURVENTE' | 'SURACHAT' | 'NEUTRE';
}

export interface MACDResult {
  macdLine: number;
  signalLine: number;
  histogram: number;
  crossSignal: 'CROISEMENT_HAUSSIER' | 'CROISEMENT_BAISSIER' | 'NEUTRE';
}

export interface BollingerResult {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  position: 'AU_DESSUS' | 'AU_DESSOUS' | 'ENTRE_BANDES';
}

export interface EMAResult {
  ema20: number;
  ema50: number;
  ema200: number;
  alignment: 'HAUSSIÈRE_ALIGNÉE' | 'BAISSIÈRE_ALIGNÉE' | 'CONSOLIDATION';
}

export interface DecisionChecklistItem {
  id: string;
  title: string;
  category: 'Tendance' | 'Indicateur' | 'Risque' | 'Niveau Clef' | 'Géopolitique' | 'Sentiment' | 'Calendrier Macro';
  status: 'VALIDE' | 'ATTENTION' | 'NON_VALIDE';
  description: string;
}

export type SignalVerdict = 'STRONG_BUY' | 'BUY' | 'NEUTRAL' | 'SELL' | 'STRONG_SELL';

export interface GeopoliticalFactor {
  id: string;
  title: string;
  region: string;
  impact: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE';
  severity: 'ÉLEVÉ' | 'MODÉRÉ' | 'FAIBLE';
  description: string;
  url?: string;
}

export interface FearGreedLiveData {
  value: number; // 0 to 100
  classification: string;
  updatedAt?: string;
  source: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  name: string;
  condition: 'above' | 'below';
  targetPrice: number;
  createdAt: string;
  triggered: boolean;
  triggeredAt?: string;
  triggeredPrice?: number;
}

export interface MarketSentimentData {
  fearGreedIndex: number; // 0 to 100
  fearGreedLabel: string;
  fearGreedSource?: 'live' | 'estimated';
  fearGreedSourceName?: string;
  longShortRatio: number; // e.g. 1.75
  retailBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  institutionalBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
}

export interface EconomicCalendarEvent {
  id: string;
  date: string;
  time: string;
  rawDate?: string;
  rawTimeUtc?: string;
  country: string;
  event: string;
  impact: 'FORT' | 'MOYEN' | 'FAIBLE';
  forecast: string;
  actual: string;
  previous: string;
  bias: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE';
}

export interface CounterIntuitiveReaction {
  id: string;
  eventName: string;
  marketResponse: string;
  explanation: string;
  impactType: 'SQUEEZE' | 'CONTRARIAN' | 'NEWS_DIVERGENT';
}

export interface MacroCorrelationsData {
  dxyPrice: number;
  dxyChange: number;
  silverPrice: number;
  silverChange: number;
  oilPrice: number;
  oilChange: number;
  riskPremiumScore: number;
  riskPremiumLabel: string;
  centralBankGoldPurchasesTons: number;
  centralBankLabel: string;
  counterIntuitiveReactions: CounterIntuitiveReaction[];
  dxyCorrelationLabel: string;
  silverCorrelationLabel: string;
  oilCorrelationLabel: string;
}

export interface MovingAverages200HData {
  ema200: number;
  sma200: number;
  trendStatus: string;
  currentVsEmaPercent: number;
}

export interface Momentum1HData {
  score: number;
  rsi14: number;
  rocPercent: number;
  momentumLabel: string;
}

export interface AlgorithmicRecommendation {
  action: 'ACHETER (BUY)' | 'ACHAT FORT' | 'NEUTRE / PATIENTER' | 'VENDRE (SELL)' | 'VENTE FORTE';
  confluenceScore: number;
  convictionLevel: 'ÉLEVÉE' | 'MODÉRÉE' | 'FAIBLE';
  targetEntry: number;
  stopLossSuggest: number;
  takeProfitSuggest: number;
  atr14?: number;
  atrIsEstimated?: boolean;
  riskRewardRatio?: number;
  keyDrivers: string[];
}

export interface MarketDecisionScore {
  totalScore: number; // 0 to 100
  technicalScore: number; // 0 to 100
  geopoliticalScore: number; // 0 to 100
  sentimentScore: number; // 0 to 100
  macroCalendarScore: number; // 0 to 100
  signal: SignalVerdict;
  signalLabel: string;
  confidence: number;
  summaryText: string;
  checklist: DecisionChecklistItem[];
  geopoliticalFactors: GeopoliticalFactor[];
  marketSentiment: MarketSentimentData;
  economicEvents: EconomicCalendarEvent[];
  macroCorrelations: MacroCorrelationsData;
  movingAverages200H: MovingAverages200HData;
  momentum1h: Momentum1HData;
  algorithmicRecommendation: AlgorithmicRecommendation;
}

export interface TradeScenario {
  id: string;
  title: string;
  assetSymbol: string;
  assetName: string;
  timeframe: Timeframe;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskRewardRatio: number;
  notes: string;
  createdAt: string;
  aiAnalysisMarkdown?: string;
}

export interface TradingJournalEntry {
  id: string;
  date: string; // YYYY-MM-DD
  symbol: string;
  type: 'BUY' | 'SELL';
  lotSize: number;
  pips: number; // + or - pips
  entryPrice: number;
  exitPrice: number;
  pnl: number; // + or - $
  status: 'WIN' | 'LOSS' | 'OPEN' | 'BREAKEVEN';
  strategy?: string;
  notes?: string;
  screenshots: string[]; // Base64 or image URLs of chart screenshots
  createdAt: string;
}

export interface StockPortfolioItem {
  id: string;
  symbol: string;
  name: string;
  assetType?: 'ACTION' | 'CRYPTO' | 'INDICE' | 'ETF' | 'FOREX';
  currency?: 'USD' | 'EUR' | 'CAD' | 'GBP' | 'JPY' | 'CHF';
  shares: number;
  avgCostBasis: number;
  currentPrice: number;
  sector: string; // Domaine (Technologie, Crypto & DeFi, Macro & Indice, Immobilier, Finance, etc.)
  country: string; // Pays (États-Unis, France, Monde, etc.)
  countryFlag?: string;
  annualDividendPerShare: number; // $ par an par action
  dividendFrequency: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  paymentMonths: number[]; // 1-12
  nextPaymentDate: string; // YYYY-MM-DD
  nextExDividendDate?: string; // YYYY-MM-DD
}

export interface DividendCalendarEvent {
  id: string;
  symbol: string;
  name: string;
  paymentDate: string;
  exDate?: string;
  estimatedPayoutTotal: number;
  payoutPerShare: number;
  shares: number;
  frequency: string;
  status: 'CONFIRMED' | 'ESTIMATED';
}

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  time_published: string;
  authors: string[];
  summary: string;
  banner_image: string | null;
  source: string;
  lang?: 'fr' | 'en';
  overall_sentiment_score: number;
  overall_sentiment_label: 'Bullish' | 'Somewhat-Bullish' | 'Neutral' | 'Somewhat-Bearish' | 'Bearish';
  ticker_sentiment: Array<{
    ticker: string;
    relevance_score: string;
    ticker_sentiment_score: string;
    ticker_sentiment_label: string;
  }>;
}

