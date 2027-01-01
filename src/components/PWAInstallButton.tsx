import React, { useState } from 'react';
import { Download, Share, X, Smartphone } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useBodyScrollLock(isIOS && !isInstalled && !isInstallable && showIOSGuide);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white border border-cyan-400/40 text-xs font-bold transition-all shadow-md min-h-[36px]"
        title={language === 'fr' ? 'Installer l\'application sur cet appareil' : 'Install app on this device'}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{language === 'fr' ? 'Installer App' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900 border border-cyan-500/40 text-cyan-300 hover:bg-slate-800 text-[11px] font-bold transition-all min-h-[36px]"
          title={language === 'fr' ? 'Installer sur iPhone / iPad' : 'Install on iPhone / iPad'}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>iOS App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overscroll-contain">
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-100">
                  {language === 'fr' ? 'Installer sur iPhone / iPad' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-slate-300 list-decimal list-inside">
                <li>
                  {language === 'fr'
                    ? 'Appuyez sur le bouton Partager'
                    : 'Tap the Share button'}{' '}
                  <Share className="inline w-4 h-4 text-cyan-400 mx-0.5" />{' '}
                  {language === 'fr' ? 'dans Safari.' : 'in Safari.'}
                </li>
                <li>
                  {language === 'fr'
                    ? 'Faites défiler vers le bas et sélectionnez « Sur l’écran d’accueil ».'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-cyan-600 hover:bg-cyan-500 py-2.5 text-sm font-bold text-white transition-colors"
              >
                {language === 'fr' ? 'Compris' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { language } = useLanguage();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-3 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 backdrop-blur-md px-3 py-2 text-xs font-bold text-slate-950 shadow-xl border border-amber-300/60">
      <span className="h-2 w-2 rounded-full bg-slate-950 animate-pulse" />
      <span>
        {language === 'fr'
          ? 'Mode Hors Ligne — Données locales en cache'
          : 'Offline Mode — Cached local data active'}
      </span>
    </div>
  );
};
