import React from 'react';
import { Sliders } from 'lucide-react';
import { TechnicalIndicatorsConfig, Asset, Candle } from '../types';
import {
  calculateRSI,
  calculateEMA,
  detectSupportResistance,
  calculateStochastic,
} from '../utils/technicalIndicators';

interface TechnicalIndicatorPanelProps {
  indicators: TechnicalIndicatorsConfig;
  onChangeIndicators: (updated: TechnicalIndicatorsConfig) => void;
  candles: Candle[];
  asset: Asset;
}

export const TechnicalIndicatorPanel: React.FC<TechnicalIndicatorPanelProps> = ({
  indicators,
  onChangeIndicators,
  candles,
  asset,
}) => {
  const closes = candles.map((c) => c.close);
  const currentPrice = asset.price;

  // Compute live values for gauge badges
  const rsiValues = calculateRSI(closes, indicators.rsi.period);
  const currentRsi = rsiValues[rsiValues.length - 1] || 50;

  const ema20 = calculateEMA(closes, 20);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);

  const currEma20 = ema20[ema20.length - 1] || currentPrice;
  const currEma50 = ema50[ema50.length - 1] || currentPrice;
  const currEma200 = ema200[ema200.length - 1] || currentPrice;

  const { kLine, dLine } = calculateStochastic(candles, indicators.stochastic.kPeriod, indicators.stochastic.dPeriod);
  const currStochK = kLine[kLine.length - 1] || 50;
  const currStochD = dLine[dLine.length - 1] || 50;

  const { supports, resistances } = detectSupportResistance(candles);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-2xl space-y-6">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <h3 className="font-bold text-slate-100 text-base">
            Configuration & Analyse des Indicateurs Techniques
          </h3>
        </div>
        <span className="text-xs text-slate-400">
          Indicateurs Clés Actifs sur {asset.symbol}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* 1. RSI Indicator Box */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-200 text-sm">
              <input
                type="checkbox"
                checked={indicators.rsi.enabled}
                onChange={(e) =>
                  onChangeIndicators({
                    ...indicators,
                    rsi: { ...indicators.rsi, enabled: e.target.checked },
                  })
                }
                className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
              <span>RSI (Relative Strength Index)</span>
            </label>
            <span
              className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                currentRsi > 70
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                  : currentRsi < 30
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
              }`}
            >
              RSI : {currentRsi.toFixed(1)}
            </span>
          </div>

          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Période :</span>
              <input
                type="number"
                value={indicators.rsi.period}
                onChange={(e) =>
                  onChangeIndicators({
                    ...indicators,
                    rsi: { ...indicators.rsi, period: Number(e.target.value) || 14 },
                  })
                }
                className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 font-mono text-right text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between text-slate-400 text-[11px]">
              <span>Seuil Surachat / Survente :</span>
              <span className="font-mono text-slate-200">70 / 30</span>
            </div>
          </div>
        </div>

        {/* 2. EMA Moving Averages Box */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-200 text-sm">
              <input
                type="checkbox"
                checked={indicators.ema.enabled}
                onChange={(e) =>
                  onChangeIndicators({
                    ...indicators,
                    ema: { ...indicators.ema, enabled: e.target.checked },
                  })
                }
                className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Moyennes Mobiles (EMA)</span>
            </label>
            <span className="text-[11px] font-mono text-orange-400 bg-orange-500/15 border border-orange-500/30 px-2 py-0.5 rounded font-bold">
              Tendances
            </span>
          </div>

          <div className="space-y-1.5 text-xs font-mono">
            <div className="flex justify-between text-cyan-400">
              <span>EMA 20 (Court Terme) :</span>
              <span className="font-bold">${currEma20.toFixed(asset.decimals)}</span>
            </div>
            <div className="flex justify-between text-orange-400">
              <span>EMA 50 (Moyen Terme) :</span>
              <span className="font-bold">${currEma50.toFixed(asset.decimals)}</span>
            </div>
            <div className="flex justify-between text-purple-400">
              <span>EMA 200 (Long Terme) :</span>
              <span className="font-bold">${currEma200.toFixed(asset.decimals)}</span>
            </div>
          </div>
        </div>

        {/* 3. Support & Resistance Pivot Levels */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-200 text-sm">
              <input
                type="checkbox"
                checked={indicators.supportResistance.enabled}
                onChange={(e) =>
                  onChangeIndicators({
                    ...indicators,
                    supportResistance: {
                      ...indicators.supportResistance,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Supports / Résistances</span>
            </label>
            <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded font-bold">
              Pivots Auto
            </span>
          </div>

          <div className="space-y-1.5 text-xs font-mono">
            <div className="flex justify-between text-rose-400">
              <span>Résistances Clés :</span>
              <span>{resistances.map((r) => `$${r.toFixed(asset.decimals)}`).join(' | ') || 'Aucune'}</span>
            </div>
            <div className="flex justify-between text-emerald-400">
              <span>Supports Clés :</span>
              <span>{supports.map((s) => `$${s.toFixed(asset.decimals)}`).join(' | ') || 'Aucun'}</span>
            </div>
          </div>
        </div>

        {/* 4. Stochastic Oscillator */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-850 space-y-3">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-200 text-sm">
              <input
                type="checkbox"
                checked={indicators.stochastic.enabled}
                onChange={(e) =>
                  onChangeIndicators({
                    ...indicators,
                    stochastic: { ...indicators.stochastic, enabled: e.target.checked },
                  })
                }
                className="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500"
              />
              <span>Oscillateur Stochastique</span>
            </label>
            <span className="text-[11px] font-mono text-teal-400 bg-teal-500/15 border border-teal-500/30 px-2 py-0.5 rounded font-bold">
              %K / %D
            </span>
          </div>

          <div className="flex justify-between text-xs font-mono text-slate-300">
            <div>%K (14) : <span className="font-bold text-teal-300">{currStochK.toFixed(1)}</span></div>
            <div>%D (3) : <span className="font-bold text-teal-400">{currStochD.toFixed(1)}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
};
