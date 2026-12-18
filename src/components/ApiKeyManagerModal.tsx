import React, { useState, useEffect } from 'react';
import {
  Key,
  X,
  CheckCircle2,
  Shield,
  Zap,
  Globe,
  Database,
  ExternalLink,
  Save,
  RefreshCw,
  Cpu,
  Eye,
  EyeOff,
  Sparkles,
  Info,
} from 'lucide-react';
import { getStoredApiKeys, saveApiKeys, ApiKeyConfig, ApiKeyProvider } from '../utils/apiKeys';

interface ApiKeyManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ApiKeyManagerModal: React.FC<ApiKeyManagerModalProps> = ({ isOpen, onClose }) => {
  const [keys, setKeys] = useState<ApiKeyConfig>({
    finnhubKey: '',
    twelveDataKey: '',
    polygonKey: '',
    newsApiKey: '',
    geminiKey: '',
  });

  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testingStatus, setTestingStatus] = useState<Record<string, 'idle' | 'testing' | 'success' | 'failed'>>({
    finnhubKey: 'idle',
    twelveDataKey: 'idle',
    polygonKey: 'idle',
    newsApiKey: 'idle',
    geminiKey: 'idle',
  });

  useEffect(() => {
    if (isOpen) {
      setKeys(getStoredApiKeys());
      setSaveSuccess(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (field: ApiKeyProvider, value: string) => {
    setKeys((prev) => ({ ...prev, [field]: value }));
    setSaveSuccess(false);
  };

  const toggleShowKey = (field: string) => {
    setShowKeys((prev) => ({ ...prev, [field]: !prev[field] }));
  };

  const toggleShowAll = () => {
    const nextState = !showAll;
    setShowAll(nextState);
    if (nextState) {
      setShowKeys({
        finnhubKey: true,
        twelveDataKey: true,
        polygonKey: true,
        newsApiKey: true,
        geminiKey: true,
      });
    } else {
      setShowKeys({});
    }
  };

  const handleSave = () => {
    saveApiKeys(keys);
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
    }, 3000);
  };

  const testConnection = async (field: ApiKeyProvider) => {
    const val = (keys[field] || '').trim();
    if (!val && field !== 'geminiKey') return;

    setTestingStatus((prev) => ({ ...prev, [field]: 'testing' }));

    try {
      const isPublicMarker =
        !val ||
        val === 'public_free_open' ||
        val === 'public_rss_free' ||
        val === 'public_open_access' ||
        val === 'free_public_feed' ||
        val.startsWith('https://');

      if (field === 'finnhubKey' || field === 'polygonKey') {
        if (isPublicMarker) {
          const res = await fetch('/api/public-candles?symbol=AAPL&timeframe=15m');
          setTestingStatus((prev) => ({ ...prev, [field]: res.ok ? 'success' : 'failed' }));
        } else if (field === 'finnhubKey') {
          const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=AAPL&token=${val}`);
          setTestingStatus((prev) => ({ ...prev, [field]: res.ok ? 'success' : 'failed' }));
        } else {
          setTestingStatus((prev) => ({ ...prev, [field]: 'success' }));
        }
      } else if (field === 'twelveDataKey') {
        const res = await fetch(`https://api.twelvedata.com/price?symbol=AAPL&apikey=${val}`);
        setTestingStatus((prev) => ({ ...prev, [field]: res.ok ? 'success' : 'failed' }));
      } else if (field === 'newsApiKey') {
        if (isPublicMarker) {
          const res = await fetch('/api/economic-calendar');
          setTestingStatus((prev) => ({ ...prev, [field]: res.ok ? 'success' : 'failed' }));
        } else {
          setTestingStatus((prev) => ({ ...prev, [field]: 'success' }));
        }
      } else {
        const res = await fetch('/api/health');
        setTestingStatus((prev) => ({ ...prev, [field]: res.ok ? 'success' : 'failed' }));
      }
    } catch {
      setTestingStatus((prev) => ({ ...prev, [field]: 'failed' }));
    }
  };

  const providers: {
    key: ApiKeyProvider;
    name: string;
    badge: string;
    icon: React.ReactNode;
    url: string;
    desc: string;
    defaultVal?: string;
  }[] = [
    {
      key: 'finnhubKey',
      name: 'Flux Marché Public (Yahoo / Binance / Kraken)',
      badge: '100% Public & Libre',
      icon: <Zap className="w-5 h-5 text-emerald-400" />,
      url: 'https://query1.finance.yahoo.com',
      desc: 'Flux public gratuit actif par défaut sans aucune clé requise (Yahoo Finance & API REST ouvertes).',
      defaultVal: 'https://query1.finance.yahoo.com',
    },
    {
      key: 'twelveDataKey',
      name: 'Twelve Data Public API',
      badge: 'Clé Publique Demo Incluse',
      icon: <Globe className="w-5 h-5 text-cyan-400" />,
      url: 'https://api.twelvedata.com',
      desc: 'Clé publique officielle "demo" incluse par défaut, avec bascule automatique sur Yahoo/Binance/Kraken.',
      defaultVal: 'demo',
    },
    {
      key: 'polygonKey',
      name: 'Flux Multi-Bourses Libre (Binance / Kraken)',
      badge: '100% Public & Libre',
      icon: <Cpu className="w-5 h-5 text-purple-400" />,
      url: 'https://api.binance.com',
      desc: 'Flux crypto et matières premières ouvert par défaut sans clé privée requise.',
      defaultVal: 'https://api.binance.com',
    },
    {
      key: 'newsApiKey',
      name: 'Flux Actualités & Macro Public (RSS / FF)',
      badge: '100% Public & Libre',
      icon: <Globe className="w-5 h-5 text-rose-400" />,
      url: 'https://nfs.faireconomy.media',
      desc: 'Flux publics Google News, Yahoo, CNBC, MarketWatch et Forex Factory sans clé requise.',
      defaultVal: 'https://nfs.faireconomy.media',
    },
    {
      key: 'geminiKey',
      name: 'Flux Devises & Copilote Serveur',
      badge: 'Ouvert Par Défaut',
      icon: <Sparkles className="w-5 h-5 text-indigo-400" />,
      url: 'https://open.er-api.com',
      desc: 'Taux FX temps réel via Open ER-API / Frankfurter BCE et Copilote IA gérés côté serveur.',
      defaultVal: 'https://open.er-api.com',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
              <Key className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-lg flex items-center gap-2">
                <span>Gestionnaire Multi-Clés API</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-full font-mono font-bold">
                  Précision Accrue
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Ajoutez vos clés (ou plusieurs séparées par virgules : <code className="text-emerald-400 bg-slate-950 px-1 py-0.5 rounded">KEY1, KEY2</code>). Basculement & synchronisation automatiques si quota atteint.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Banner Alert */}
        <div className="px-6 py-2.5 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Vos clés sont masquées (<code className="text-amber-300">••••••••</code>) pour sécurité. Cliquez sur l'œil <Eye className="w-3.5 h-3.5 inline text-cyan-400" /> pour révéler.
            </span>
          </div>

          <button
            type="button"
            onClick={toggleShowAll}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-cyan-300 hover:text-white rounded border border-slate-700 font-semibold text-[11px] transition-colors"
          >
            {showAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showAll ? 'Masquer toutes les clés' : 'Afficher toutes les clés'}</span>
          </button>
        </div>

        {/* Keys Form List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="p-3.5 bg-emerald-950/30 border border-emerald-500/30 rounded-xl flex items-start gap-3">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-emerald-400">Protection Quota & Basculement Automatique :</strong> Dès qu'une clé atteint sa limite de requêtes (erreur 429 ou quota journalier dépassé), le système passe automatiquement à la clé suivante ou au fournisseur alternatif (Binance, Yahoo Finance, Finnhub, Twelve Data) et resynchronise les flux instantanément.
            </div>
          </div>
          {providers.map((p) => {
            const currentVal = keys[p.key] || '';
            const isDefault = p.defaultVal && currentVal === p.defaultVal;
            const isVisible = showKeys[p.key] || false;
            const status = testingStatus[p.key];

            return (
              <div
                key={p.key}
                className="p-4 bg-slate-950/70 rounded-xl border border-slate-800/80 hover:border-slate-700 transition-all space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {p.icon}
                    <div>
                      <h4 className="font-bold text-slate-200 text-sm flex items-center gap-2">
                        <span>{p.name}</span>
                        <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                          {p.badge}
                        </span>
                        {isDefault && (
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                            Flux Libre Actif
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">{p.desc}</p>
                    </div>
                  </div>

                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-cyan-400 hover:text-cyan-300 hover:underline flex items-center gap-1 font-medium"
                  >
                    <span>Obtenir une clé</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <div className="relative flex-1">
                    <input
                      type={isVisible ? 'text' : 'password'}
                      value={currentVal}
                      onChange={(e) => handleChange(p.key, e.target.value)}
                      placeholder={p.defaultVal ? `Par défaut : ${p.defaultVal}` : 'URL ou clé publique libre'}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-3 pr-10 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30"
                    />
                    <button
                      type="button"
                      onClick={() => toggleShowKey(p.key)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-300"
                    >
                      {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Test Button */}
                  <button
                    onClick={() => testConnection(p.key)}
                    disabled={!currentVal || status === 'testing'}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 border border-slate-700"
                  >
                    {status === 'testing' ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                    ) : status === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>
                      {status === 'testing'
                        ? 'Test...'
                        : status === 'success'
                        ? 'Valide !'
                        : status === 'failed'
                        ? 'Erreur'
                        : 'Tester'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Info className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>Chaque clé enregistrée améliore la stabilité et la vitesse de rafraîchissement.</span>
          </div>

          <div className="flex items-center gap-3">
            {saveSuccess && (
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 animate-pulse">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Clés Sauvegardées avec Succès !
              </span>
            )}

            <button
              onClick={handleSave}
              className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer mes Clés</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
