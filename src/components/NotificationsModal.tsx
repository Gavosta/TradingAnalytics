import React, { useState } from 'react';
import { Bell, Calendar, Newspaper, Send, Star, X, AlertCircle, CheckCircle2, Target, Plus, Trash2, RotateCcw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { NEWS_NOTIF_SOURCES, type NotificationPrefs } from '../services/notificationsService';
import type { PriceAlertCondition, PriceAlertRule } from '../utils/priceAlerts';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: NotificationPrefs;
  permissionStatus: 'granted' | 'denied' | 'prompt';
  selectedImpacts: ('FORT' | 'MOYEN' | 'FAIBLE')[];
  selectedCurrencies: string[];
  favoriteSymbols: string[];
  scheduledMacroCount: number;
  exactAlarmStatus?: 'granted' | 'denied' | 'unsupported';
  onRequestExactAlarm?: () => Promise<void>;
  onToggleMaster: () => Promise<void>;
  onUpdatePrefs: (patch: Partial<NotificationPrefs>) => void;
  onSendTest: () => Promise<boolean>;
  priceAlerts?: PriceAlertRule[];
  availableAlertSymbols?: Array<{ symbol: string; price: number }>;
  activeAssetSymbol?: string;
  onAddPriceAlert?: (symbol: string, condition: PriceAlertCondition, targetPrice: number) => void;
  onDeletePriceAlert?: (id: string) => void;
  onResetPriceAlert?: (id: string) => void;
  onMarkAllAlertsRead?: () => void;
}

const LEAD_OPTIONS: Array<5 | 15 | 30 | 60> = [5, 15, 30, 60];

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  prefs,
  permissionStatus,
  selectedImpacts,
  selectedCurrencies,
  favoriteSymbols,
  scheduledMacroCount,
  exactAlarmStatus = 'unsupported',
  onRequestExactAlarm,
  onToggleMaster,
  onUpdatePrefs,
  onSendTest,
  priceAlerts = [],
  availableAlertSymbols = [],
  activeAssetSymbol,
  onAddPriceAlert,
  onDeletePriceAlert,
  onResetPriceAlert,
  onMarkAllAlertsRead,
}) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';
  const [testState, setTestState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [alertSymbol, setAlertSymbol] = useState<string>('');
  const [alertCondition, setAlertCondition] = useState<PriceAlertCondition>('ABOVE');
  const [alertTargetInput, setAlertTargetInput] = useState<string>('');

  if (!isOpen) return null;

  const triggeredAlerts = priceAlerts.filter((a) => a.triggered);
  const unreadTriggeredCount = triggeredAlerts.filter((a) => a.read === false).length;

  const effectiveAlertSymbol =
    alertSymbol || activeAssetSymbol || favoriteSymbols[0] || availableAlertSymbols[0]?.symbol || 'BTC/USD';

  const handleAddAlert = () => {
    if (!onAddPriceAlert) return;
    const parsed = parseFloat(alertTargetInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || !effectiveAlertSymbol) return;
    onAddPriceAlert(effectiveAlertSymbol, alertCondition, parsed);
    setAlertTargetInput('');
  };

  const handleTest = async () => {
    setTestState('sending');
    const ok = await onSendTest();
    setTestState(ok ? 'sent' : 'error');
    setTimeout(() => setTestState('idle'), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800 bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                {isFr ? 'Notifications Android & Web' : 'Android & Web Notifications'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isFr
                  ? 'Calendrier macro, Actualités favoris & Alertes de prix'
                  : 'Macro calendar, Favorite news & Price alerts'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
            aria-label={isFr ? 'Fermer' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Triggered Price Alert Notifications Feed */}
          {triggeredAlerts.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                  <Target className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    {isFr ? 'Alertes de prix déclenchées' : 'Triggered price alerts'}
                    {unreadTriggeredCount > 0 ? ` (${unreadTriggeredCount})` : ''}
                  </span>
                </div>
                {unreadTriggeredCount > 0 && onMarkAllAlertsRead && (
                  <button
                    type="button"
                    onClick={onMarkAllAlertsRead}
                    className="text-[10px] font-semibold text-amber-300 hover:text-amber-100 transition-colors cursor-pointer"
                  >
                    {isFr ? 'Marquer lu' : 'Mark read'}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                {triggeredAlerts.map((alert) => (
                  <div
                    key={`notif-${alert.id}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-amber-500/25 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-slate-100 truncate">
                        <strong>{alert.symbol}</strong>{' '}
                        {alert.condition === 'ABOVE' ? '≥' : '≤'} {alert.targetPrice}
                        {alert.triggeredPrice ? (
                          <span className="text-emerald-400 ml-1.5">
                            ({alert.triggeredPrice})
                          </span>
                        ) : null}
                      </div>
                      {alert.triggeredAt && (
                        <div className="text-[10px] text-slate-400">
                          {new Date(alert.triggeredAt).toLocaleString(isFr ? 'fr-FR' : 'en-US', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onResetPriceAlert && (
                        <button
                          type="button"
                          onClick={() => onResetPriceAlert(alert.id)}
                          title={isFr ? 'Réarmer' : 'Reset'}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                      {onDeletePriceAlert && (
                        <button
                          type="button"
                          onClick={() => onDeletePriceAlert(alert.id)}
                          title={isFr ? 'Supprimer' : 'Delete'}
                          className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Master Toggle */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
            <div>
              <div className="text-xs font-bold text-slate-100">
                {isFr ? 'Activer les notifications' : 'Enable notifications'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {permissionStatus === 'denied'
                  ? isFr
                    ? 'Autorisation refusée — activez-la dans les paramètres du téléphone.'
                    : 'Permission denied — enable it in device settings.'
                  : prefs.enabled
                  ? isFr
                    ? 'Alertes actives sur cet appareil'
                    : 'Alerts active on this device'
                  : isFr
                  ? 'Désactivées'
                  : 'Disabled'}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMaster}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                prefs.enabled ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
              aria-pressed={prefs.enabled}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  prefs.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {permissionStatus === 'denied' && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {isFr
                  ? 'Sur Android : Paramètres → Applications → TradingAnalytics → Notifications → Autoriser.'
                  : 'On Android: Settings → Apps → TradingAnalytics → Notifications → Allow.'}
              </span>
            </div>
          )}

          {exactAlarmStatus === 'denied' && prefs.enabled && prefs.macroEnabled && onRequestExactAlarm && (
            <div className="flex flex-col gap-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px]">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  {isFr
                    ? "Activez les alarmes exactes pour que les annonces macro sonnent à l'heure précise même application fermée."
                    : 'Enable exact alarms so macro alerts fire on time even when the app is closed.'}
                </span>
              </div>
              <button
                type="button"
                onClick={onRequestExactAlarm}
                className="self-end px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-100 font-semibold text-[11px] transition-colors"
              >
                {isFr ? 'Activer alarmes exactes' : 'Enable exact alarms'}
              </button>
            </div>
          )}

          <div className="text-[11px] text-slate-400 px-1 leading-relaxed">
            {isFr
              ? 'Les alertes s’affichent en arrière-plan même app fermée, et restent silencieuses quand l’app est ouverte (pas de pop-up). Sur Samsung, réglez la batterie sur « Non restreinte » pour un délai minimal.'
              : 'Alerts fire in the background even when closed, and stay silent with no pop-ups while the app is open. On Samsung, set battery usage to Unrestricted for fastest delivery.'}
          </div>

          {/* Macro Alerts */}
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{isFr ? 'Annonces Macro sélectionnées' : 'Selected Macro Events'}</span>
              </div>
              <input
                type="checkbox"
                checked={prefs.macroEnabled}
                onChange={(e) => onUpdatePrefs({ macroEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </div>

            <div className="text-[11px] text-slate-400 space-y-1">
              <div>
                {isFr ? 'Impacts suivis :' : 'Tracked impacts:'}{' '}
                <strong className="text-slate-200">
                  {selectedImpacts.length > 0 ? selectedImpacts.join(', ') : isFr ? 'Aucun' : 'None'}
                </strong>
              </div>
              <div>
                {isFr ? 'Devises :' : 'Currencies:'}{' '}
                <strong className="text-slate-200">
                  {selectedCurrencies.includes('ALL') || selectedCurrencies.length === 0
                    ? isFr
                      ? 'Toutes'
                      : 'All'
                    : selectedCurrencies.join(', ')}
                </strong>
              </div>
              <div>
                {isFr ? 'Alertes programmées :' : 'Scheduled alerts:'}{' '}
                <strong className="text-emerald-400 font-mono">{scheduledMacroCount}</strong>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-400">
                {isFr ? 'Prévenir avant :' : 'Alert before:'}
              </span>
              <div className="flex items-center gap-1">
                {LEAD_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdatePrefs({ macroLeadMinutes: m })}
                    className={`px-2 py-1 rounded-md text-[11px] font-mono font-bold border transition-colors ${
                      prefs.macroLeadMinutes === m
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* News Alerts */}
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                <Newspaper className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>
                  {isFr
                    ? "Actualités (favoris de l'onglet Actualités)"
                    : 'News (from News watchlist)'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.newsEnabled}
                onChange={(e) => onUpdatePrefs({ newsEnabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-400">
                {(prefs.newsSources?.length || 0) === 0
                  ? isFr
                    ? 'Notifications strictement limitées à ces tickers favoris :'
                    : 'Notifications strictly limited to these favorite tickers:'
                  : isFr
                  ? 'Tickers favoris surveillés :'
                  : 'Monitored favorite tickers:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {favoriteSymbols.length === 0 ? (
                  <span className="text-[11px] text-slate-500">
                    {isFr
                      ? "Aucun ticker favori dans l'onglet Actualités."
                      : 'No favorite tickers in the News tab.'}
                  </span>
                ) : (
                  favoriteSymbols.map((sym) => (
                    <span
                      key={sym}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono font-semibold text-slate-200"
                    >
                      <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                      {sym}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-300">
                  {isFr
                    ? 'Sources précises (optionnel)'
                    : 'Specific sources (optional)'}
                </span>
                {(prefs.newsSources?.length || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdatePrefs({ newsSources: [] })}
                    className="text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    {isFr ? 'Favoris uniquement' : 'Favorites only'}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                {isFr
                  ? 'Laissez vide pour ne recevoir que vos tickers favoris. Activez des sources précises pour recevoir aussi toutes leurs actus.'
                  : 'Leave empty to receive only your favorite tickers. Enable specific sources to also receive their news.'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {NEWS_NOTIF_SOURCES.map((source) => {
                  const selectedSources = prefs.newsSources || [];
                  const isActive = selectedSources.includes(source.id);
                  return (
                    <button
                      key={source.id}
                      type="button"
                      onClick={() => {
                        const next = isActive
                          ? selectedSources.filter((id) => id !== source.id)
                          : [...selectedSources, source.id];
                        onUpdatePrefs({ newsSources: next });
                      }}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                          : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      {source.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Price Alerts */}
          {onAddPriceAlert && (
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
                  <Target className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isFr ? 'Alertes de prix (seuils)' : 'Price threshold alerts'}</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {priceAlerts.filter((a) => !a.triggered).length} {isFr ? 'actives' : 'active'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={effectiveAlertSymbol}
                  onChange={(e) => setAlertSymbol(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  {Array.from(
                    new Set([
                      ...(activeAssetSymbol ? [activeAssetSymbol] : []),
                      ...favoriteSymbols,
                      ...availableAlertSymbols.map((a) => a.symbol),
                    ])
                  )
                    .slice(0, 60)
                    .map((sym) => (
                      <option key={sym} value={sym}>
                        {sym}
                      </option>
                    ))}
                </select>
                <select
                  value={alertCondition}
                  onChange={(e) => setAlertCondition(e.target.value as PriceAlertCondition)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-100 focus:outline-none focus:border-cyan-500"
                >
                  <option value="ABOVE">{isFr ? '≥ Au-dessus' : '≥ Above'}</option>
                  <option value="BELOW">{isFr ? '≤ En-dessous' : '≤ Below'}</option>
                </select>
                <input
                  type="text"
                  inputMode="decimal"
                  value={alertTargetInput}
                  onChange={(e) => setAlertTargetInput(e.target.value)}
                  placeholder={isFr ? 'Prix cible' : 'Target price'}
                  className="flex-1 min-w-[80px] bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={handleAddAlert}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isFr ? 'Ajouter' : 'Add'}</span>
                </button>
              </div>

              {priceAlerts.length > 0 && (
                <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                  {priceAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] ${
                        alert.triggered
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-200'
                      }`}
                    >
                      <div className="font-mono truncate">
                        <strong>{alert.symbol}</strong>{' '}
                        {alert.condition === 'ABOVE' ? '≥' : '≤'} {alert.targetPrice}
                        {alert.triggered ? (
                          <span className="ml-1.5 text-[10px] text-emerald-400">
                            ({isFr ? 'déclenchée' : 'triggered'})
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {alert.triggered && onResetPriceAlert && (
                          <button
                            type="button"
                            onClick={() => onResetPriceAlert(alert.id)}
                            title={isFr ? 'Réarmer' : 'Reset'}
                            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-cyan-300"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                        {onDeletePriceAlert && (
                          <button
                            type="button"
                            onClick={() => onDeletePriceAlert(alert.id)}
                            title={isFr ? 'Supprimer' : 'Delete'}
                            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Test button */}
          <button
            type="button"
            onClick={handleTest}
            disabled={testState === 'sending'}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors disabled:opacity-60"
          >
            {testState === 'sent' ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isFr ? 'Notification de test envoyée' : 'Test notification sent'}</span>
              </>
            ) : testState === 'error' ? (
              <>
                <AlertCircle className="w-4 h-4" />
                <span>{isFr ? 'Autorisation requise' : 'Permission required'}</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>{isFr ? 'Envoyer une notification de test' : 'Send test notification'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
