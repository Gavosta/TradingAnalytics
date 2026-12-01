import React, { useState } from 'react';
import { TradeScenario } from '../types';
import { BookOpen, Trash2, ArrowUpRight, ArrowDownRight, Target, Sparkles, Plus, Clock, Globe } from 'lucide-react';
import { TIMEZONE_OPTIONS } from '../utils/timezone';

interface TradeScenariosJournalProps {
  scenarios: TradeScenario[];
  onDeleteScenario: (id: string) => void;
  onOpenRiskCalc: () => void;
  utcOffsetHours?: number;
  onChangeUtcOffsetHours?: (offset: number) => void;
}

export const TradeScenariosJournal: React.FC<TradeScenariosJournalProps> = ({
  scenarios,
  onDeleteScenario,
  onOpenRiskCalc,
  utcOffsetHours: externalOffset,
  onChangeUtcOffsetHours,
}) => {
  const defaultOffset = -new Date().getTimezoneOffset() / 60;
  const [internalOffset, setInternalOffset] = useState<number>(defaultOffset);

  const utcOffsetHours = externalOffset !== undefined ? externalOffset : internalOffset;
  const setUtcOffsetHours = (newOffset: number) => {
    if (onChangeUtcOffsetHours) {
      onChangeUtcOffsetHours(newOffset);
    } else {
      setInternalOffset(newOffset);
    }
  };
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-2xl space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-gradient-to-tr from-cyan-600 to-blue-600 rounded-lg text-white shadow-md">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-100 text-base">
              Journal des Scénarios de Trading & Projections
            </h3>
            <p className="text-xs text-slate-400">
              Historique de vos plans de trade enregistrés avec ratio Risque/Rendement
            </p>
          </div>
        </div>

        <button
          onClick={onOpenRiskCalc}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-semibold transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Créer un Plan de Trade</span>
        </button>
      </div>

      {scenarios.length === 0 ? (
        <div className="py-12 bg-slate-950/60 border border-slate-850 rounded-xl text-center space-y-3">
          <BookOpen className="w-10 h-10 text-slate-600 mx-auto stroke-1" />
          <div>
            <h4 className="text-sm font-bold text-slate-300">Aucun scénario sauvegardé pour l'instant</h4>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Utilisez le Calculateur de Risque ou l'Analyste IA Gemini pour enregistrer vos opportunités d'achat ou de vente.
            </p>
          </div>
          <button
            onClick={onOpenRiskCalc}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-750 text-emerald-400 border border-slate-700 rounded-lg text-xs font-semibold transition-colors"
          >
            Nouveau Plan de Trade
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scenarios.map((s) => {
            const isBuy = s.direction === 'BUY';

            return (
              <div
                key={s.id}
                className="bg-slate-950 p-4 rounded-xl border border-slate-850 hover:border-slate-750 transition-all space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="font-bold text-slate-100 text-sm flex items-center gap-2">
                        <span>{s.assetSymbol}</span>
                        <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">
                          UT {s.timeframe}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                        {s.createdAt}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-bold font-mono inline-flex items-center gap-1 ${
                          isBuy
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                        }`}
                      >
                        {isBuy ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                        <span>{s.direction}</span>
                      </span>

                      <button
                        onClick={() => onDeleteScenario(s.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-900 transition-colors"
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Pricing grid */}
                  <div className="grid grid-cols-3 gap-2 bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 text-xs font-mono my-2">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Prix Entrée</span>
                      <span className="font-bold text-slate-100">${s.entryPrice}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-rose-400 block">Stop Loss</span>
                      <span className="font-bold text-rose-400">${s.stopLoss}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-400 block">Take Profit</span>
                      <span className="font-bold text-emerald-400">${s.takeProfit2}</span>
                    </div>
                  </div>

                  {/* Notes */}
                  {s.notes && (
                    <p className="text-xs text-slate-300 bg-slate-900/40 p-2 rounded border border-slate-850/60 leading-relaxed italic">
                      "{s.notes}"
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-850 flex items-center justify-between text-xs text-slate-400 font-mono">
                  <span>Ratio R/R estimé :</span>
                  <span className="font-bold text-emerald-400">1 : {s.riskRewardRatio}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
