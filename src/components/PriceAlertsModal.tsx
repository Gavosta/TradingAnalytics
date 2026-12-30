import React, { useState, useEffect } from 'react';
import { BellRing, X, Plus, Trash2, CheckCircle2, RotateCcw, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { Asset, PriceAlert } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface PriceAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  assets: Asset[];
  activeAsset: Asset;
  alerts: PriceAlert[];
  onAddAlert: (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => void;
  onDeleteAlert: (id: string) => void;
  onResetAlert: (id: string) => void;
  onClearTriggered: () => void;
}

export const PriceAlertsModal: React.FC<PriceAlertsModalProps> = ({
  isOpen,
  onClose,
  assets,
  activeAsset,
  alerts,
  onAddAlert,
  onDeleteAlert,
  onResetAlert,
  onClearTriggered,
}) => {
  const { language } = useLanguage();
  const isFr = language !== 'en';

  const [symbol, setSymbol] = useState<string>(activeAsset.symbol);
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [targetInput, setTargetInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const selectedAsset = assets.find((a) => a.symbol === symbol) || activeAsset;

  useEffect(() => {
    if (isOpen) {
      setSymbol(activeAsset.symbol);
      const decimals = activeAsset.decimals ?? 2;
      const suggested =
        condition === 'above'
          ? activeAsset.price * 1.01
          : activeAsset.price * 0.99;
      setTargetInput(suggested > 0 ? suggested.toFixed(decimals) : '');
      setErrorMsg('');
    }
  }, [isOpen, activeAsset.symbol]);

  if (!isOpen) return null;

  const handleConditionChange = (nextCond: 'above' | 'below') => {
    setCondition(nextCond);
    if (selectedAsset.price > 0) {
      const decimals = selectedAsset.decimals ?? 2;
      const suggested =
        nextCond === 'above'
          ? selectedAsset.price * 1.01
          : selectedAsset.price * 0.99;
      setTargetInput(suggested.toFixed(decimals));
    }
  };

  const handleSymbolChange = (nextSym: string) => {
    setSymbol(nextSym);
    const nextAsset = assets.find((a) => a.symbol === nextSym);
    if (nextAsset && nextAsset.price > 0) {
      const decimals = nextAsset.decimals ?? 2;
      const suggested =
        condition === 'above'
          ? nextAsset.price * 1.01
          : nextAsset.price * 0.99;
      setTargetInput(suggested.toFixed(decimals));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(targetInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErrorMsg(isFr ? 'Veuillez entrer un prix cible valide (> 0).' : 'Please enter a valid target price (> 0).');
      return;
    }
    setErrorMsg('');
    onAddAlert({
      symbol: selectedAsset.symbol,
      name: selectedAsset.name,
      condition,
      targetPrice: parsed,
    });
    const decimals = selectedAsset.decimals ?? 2;
    const nextSuggested = condition === 'above' ? parsed * 1.01 : parsed * 0.99;
    setTargetInput(nextSuggested.toFixed(decimals));
  };

  const activeAlerts = alerts.filter((a) => !a.triggered);
  const triggeredAlerts = alerts.filter((a) => a.triggered);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/15 border border-amber-500/35 rounded-lg text-amber-300">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-base">
                {isFr ? 'Alertes de Prix Cibles' : 'Target Price Alerts'}
              </h3>
              <p className="text-xs text-slate-400">
                {isFr
                  ? 'Notification automatique dès qu’un cours franchit votre seuil'
                  : 'Automatic alert when a live price crosses your target'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isFr ? 'Fermer' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {/* Add alert form */}
          <form onSubmit={handleSubmit} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase">
                  {isFr ? 'Actif' : 'Asset'}
                </label>
                <select
                  value={symbol}
                  onChange={(e) => handleSymbolChange(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  {assets.map((a) => (
                    <option key={a.symbol} value={a.symbol}>
                      {a.symbol} — {a.price.toFixed(a.decimals ?? 2)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 uppercase">
                  {isFr ? 'Condition' : 'Condition'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleConditionChange('above')}
                    className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      condition === 'above'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/45'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>{isFr ? 'Au-dessus' : 'Above'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConditionChange('below')}
                    className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      condition === 'below'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/45'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    <span>{isFr ? 'En-dessous' : 'Below'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label className="font-semibold text-slate-400 uppercase">
                    {isFr ? 'Prix cible' : 'Target price'}
                  </label>
                  <span className="font-mono text-slate-500">
                    {isFr ? 'Actuel :' : 'Live:'}{' '}
                    <strong className="text-slate-300">
                      {selectedAsset.price.toFixed(selectedAsset.decimals ?? 2)}
                    </strong>
                  </span>
                </div>
                <input
                  type="number"
                  step="any"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                  placeholder="0.00"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isFr ? 'Ajouter l’alerte' : 'Add alert'}</span>
              </button>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-400">{errorMsg}</p>
            )}
          </form>

          {/* Active alerts list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wide">
                {isFr ? `Alertes actives (${activeAlerts.length})` : `Active alerts (${activeAlerts.length})`}
              </h4>
            </div>
            {activeAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-950/60 border border-slate-800 rounded-xl p-4 text-center">
                {isFr
                  ? 'Aucune alerte active. Ajoutez un seuil ci-dessus pour être prévenu en temps réel.'
                  : 'No active alerts yet. Add a threshold above to get notified in real time.'}
              </p>
            ) : (
              <div className="space-y-2">
                {activeAlerts.map((alert) => {
                  const current = assets.find((a) => a.symbol === alert.symbol)?.price ?? 0;
                  const diffPct = current > 0 ? ((alert.targetPrice - current) / current) * 100 : 0;
                  return (
                    <div
                      key={alert.id}
                      className="flex items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-mono">
                          <span className="font-bold text-slate-100">{alert.symbol}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                              alert.condition === 'above'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                            }`}
                          >
                            {alert.condition === 'above' ? '≥' : '≤'} {alert.targetPrice}
                          </span>
                        </div>
                        {current > 0 && (
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {isFr ? 'Actuel' : 'Live'}: {current.toFixed(current < 10 ? 4 : 2)} ({diffPct >= 0 ? '+' : ''}
                            {diffPct.toFixed(2)}%)
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(alert.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-colors cursor-pointer"
                        title={isFr ? 'Supprimer' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Triggered alerts list */}
          {triggeredAlerts.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wide flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isFr
                      ? `Déclenchées (${triggeredAlerts.length})`
                      : `Triggered (${triggeredAlerts.length})`}
                  </span>
                </h4>
                <button
                  type="button"
                  onClick={onClearTriggered}
                  className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                >
                  {isFr ? 'Effacer' : 'Clear'}
                </button>
              </div>
              <div className="space-y-2">
                {triggeredAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-center justify-between gap-3 bg-emerald-500/5 border border-emerald-500/25 rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0 font-mono">
                      <div className="font-bold text-emerald-300">
                        {alert.symbol} {alert.condition === 'above' ? '≥' : '≤'} {alert.targetPrice}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {isFr ? 'Atteint à' : 'Hit at'} {alert.triggeredPrice ?? alert.targetPrice}
                        {alert.triggeredAt
                          ? ` · ${new Date(alert.triggeredAt).toLocaleTimeString(isFr ? 'fr-FR' : 'en-US')}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onResetAlert(alert.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-900 transition-colors cursor-pointer"
                        title={isFr ? 'Réactiver' : 'Reset'}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(alert.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900 transition-colors cursor-pointer"
                        title={isFr ? 'Supprimer' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
