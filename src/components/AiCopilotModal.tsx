import React, { useState, useEffect } from 'react';
import { Sparkles, X, RefreshCw, Copy, Check, ShieldAlert, BookOpen, TrendingUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Asset, Candle, TechnicalIndicatorsConfig, Timeframe, TradeScenario } from '../types';
import {
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
  calculateEMA,
  detectSupportResistance,
  calculateStochastic,
} from '../utils/technicalIndicators';
import { getApiUrl } from '../utils/apiConfig';

interface AiCopilotModalProps {
  isOpen: boolean;
  onClose: () => void;
  asset: Asset;
  candles: Candle[];
  timeframe: Timeframe;
  indicators: TechnicalIndicatorsConfig;
  onSaveScenario?: (scenario: TradeScenario) => void;
}

export const AiCopilotModal: React.FC<AiCopilotModalProps> = ({
  isOpen,
  onClose,
  asset,
  candles,
  timeframe,
  indicators,
  onSaveScenario,
}) => {
  const [loading, setLoading] = useState<boolean>(false);
  const [markdownReport, setMarkdownReport] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [userNotes, setUserNotes] = useState<string>('');

  const fetchAiAnalysis = async () => {
    if (candles.length === 0) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const closes = candles.map((c) => c.close);
      const rsiArr = calculateRSI(closes, indicators.rsi.period);
      const currentRsi = rsiArr[rsiArr.length - 1];

      const { macdLine, signalLine, histogram } = calculateMACD(closes);
      const currentMacd = macdLine[macdLine.length - 1];
      const currentSignal = signalLine[signalLine.length - 1];
      const currentHist = histogram[histogram.length - 1];

      const bollinger = calculateBollingerBands(closes);
      const currentUpper = bollinger.upper[bollinger.upper.length - 1];
      const currentMiddle = bollinger.middle[bollinger.middle.length - 1];
      const currentLower = bollinger.lower[bollinger.lower.length - 1];

      const ema20 = calculateEMA(closes, 20);
      const ema50 = calculateEMA(closes, 50);
      const ema200 = calculateEMA(closes, 200);

      const { supports, resistances } = detectSupportResistance(candles);
      const stoch = calculateStochastic(candles);

      const response = await fetch(getApiUrl('/api/market-ai-analysis'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetSymbol: asset.symbol,
          assetName: asset.name,
          timeframe,
          currentPrice: asset.price,
          priceChange24h: asset.change24h,
          rsi: {
            value: Number(currentRsi.toFixed(1)),
            status: currentRsi > 70 ? 'Surachat' : currentRsi < 30 ? 'Survente' : 'Neutre',
          },
          macd: {
            macdLine: Number(currentMacd.toFixed(4)),
            signalLine: Number(currentSignal.toFixed(4)),
            histogram: Number(currentHist.toFixed(4)),
            crossSignal: currentMacd > currentSignal ? 'Croisement Haussier' : 'Croisement Baissier',
          },
          bollinger: {
            upper: Number(currentUpper?.toFixed(asset.decimals)),
            middle: Number(currentMiddle?.toFixed(asset.decimals)),
            lower: Number(currentLower?.toFixed(asset.decimals)),
            position: asset.price >= currentUpper ? 'Bande Supérieure' : asset.price <= currentLower ? 'Bande Inférieure' : 'Intermédiaire',
          },
          ema20: Number(ema20[ema20.length - 1]?.toFixed(asset.decimals)),
          ema50: Number(ema50[ema50.length - 1]?.toFixed(asset.decimals)),
          ema200: Number(ema200[ema200.length - 1]?.toFixed(asset.decimals)),
          supportLevels: supports.map((s) => Number(s.toFixed(asset.decimals))),
          resistanceLevels: resistances.map((r) => Number(r.toFixed(asset.decimals))),
          stochastic: {
            k: Number((stoch.kLine[stoch.kLine.length - 1] || 50).toFixed(1)),
            d: Number((stoch.dLine[stoch.dLine.length - 1] || 50).toFixed(1)),
          },
          trend: asset.price > (ema200[ema200.length - 1] || 0) ? 'Tendance Haussière' : 'Tendance Baissière',
          userNotes,
        }),
      });

      if (!response.ok) {
        throw new Error(`Erreur serveur (${response.status}) lors de l'analyse.`);
      }

      const data = await response.json();
      setMarkdownReport(data.markdown);
    } catch (err: any) {
      console.warn('AI Analysis notice:', err);
      setErrorMsg(err.message || "Impossible de contacter l'assistant IA.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && !markdownReport && !loading) {
      fetchAiAnalysis();
    }
  }, [isOpen, asset.symbol, timeframe]);

  useEffect(() => {
    setMarkdownReport('');
    setErrorMsg(null);
  }, [asset.symbol, timeframe]);

  if (!isOpen) return null;

  const handleCopyReport = () => {
    navigator.clipboard.writeText(markdownReport);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-tr from-cyan-600 via-teal-500 to-emerald-500 rounded-xl text-white shadow-md shadow-cyan-500/20">
              <Sparkles className="w-5 h-5 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-slate-100 text-lg tracking-tight">
                  Analyste IA Gemini Copilot
                </h3>
                <span className="text-[10px] bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 font-mono px-1.5 py-0.5 rounded uppercase">
                  Gemini 2.5 Flash
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Diagnostic de marché en temps réel pour {asset.name} ({asset.symbol}) - UT {timeframe}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchAiAnalysis}
              disabled={loading}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 transition-colors"
              title="Rafraîchir l'analyse"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center space-y-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-full border-4 border-cyan-500/20 border-t-cyan-400 animate-spin" />
                <Sparkles className="w-6 h-6 text-cyan-300 absolute inset-0 m-auto animate-pulse" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-200">
                  Génération du Rapport d'Analyse...
                </h4>
                <p className="text-xs text-slate-400 max-w-sm mt-1">
                  Gemini croise le RSI, MACD, les bandes de Bollinger et les structures de prix pour formaliser un plan de trade optimal.
                </p>
              </div>
            </div>
          ) : errorMsg ? (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold mb-1">Erreur de Génération</div>
                <div>{errorMsg}</div>
                <button
                  onClick={fetchAiAnalysis}
                  className="mt-3 px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 rounded text-xs font-semibold"
                >
                  Réessayer
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-slate-950 p-6 rounded-xl border border-slate-850 text-slate-200 text-sm leading-relaxed font-sans">
              <div className="prose prose-invert max-w-none text-slate-200 text-sm space-y-4">
                <ReactMarkdown>{markdownReport}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!loading && markdownReport && (
          <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
            <button
              onClick={handleCopyReport}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copié dans le presse-papier !' : 'Copier le Rapport'}</span>
            </button>

            <button
              onClick={onClose}
              className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-lg shadow-md transition-all"
            >
              Compris / Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
