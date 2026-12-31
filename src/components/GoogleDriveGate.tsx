import React, { useState } from 'react';
import {
  TrendingUp,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BACKUP_FILE_NAME,
  BACKUP_FOLDER_NAME,
  RememberedGoogleAccount,
} from '../services/googleDriveBackup';

interface GoogleDriveGateProps {
  onSignIn: () => void;
  onSwitchAccount?: () => void;
  onContinueLocal?: () => void;
  rememberedAccount?: RememberedGoogleAccount | null;
  isSigningIn: boolean;
  notice?: string | null;
}

export const GoogleDriveLoadingScreen: React.FC<{ message?: string }> = ({ message }) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';
  return (
    <div className="min-h-screen min-h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-col items-center gap-4 text-center max-w-sm">
        <div className="p-3 bg-cyan-600 rounded-xl text-slate-50">
          <TrendingUp className="w-7 h-7 stroke-[2.25]" />
        </div>
        <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-200">
          <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
          <span>
            {message ||
              (isFr
                ? 'Connexion à votre Google Drive...'
                : 'Connecting to your Google Drive...')}
          </span>
        </div>
        <p className="text-xs text-slate-500 font-mono">
          {BACKUP_FOLDER_NAME} / {BACKUP_FILE_NAME}
        </p>
      </div>
    </div>
  );
};

export const GoogleDriveGate: React.FC<GoogleDriveGateProps> = ({
  onSignIn,
  onSwitchAccount,
  onContinueLocal,
  rememberedAccount,
  isSigningIn,
  notice,
}) => {
  const { language, setLanguage } = useLanguage();
  const isFr = language === 'fr';
  const [copiedDomain, setCopiedDomain] = useState(false);

  const isUnauthorizedDomain = Boolean(
    notice &&
      (notice.includes('Firebase Auth') ||
        notice.toLowerCase().includes('unauthorized domain') ||
        notice.toLowerCase().includes('domaine non autorisé'))
  );
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleCopyDomain = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // clipboard API may be blocked in restricted iframes
    }
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-slate-950 text-slate-100 font-sans flex flex-col items-center justify-center p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] relative overflow-hidden">
      {/* Top right language toggle */}
      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-10">
        <button
          type="button"
          onClick={() => setLanguage(isFr ? 'en' : 'fr')}
          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
        >
          {isFr ? 'EN' : 'FR'}
        </button>
      </div>

      <div className="w-full max-w-sm bg-slate-900 rounded-2xl p-6 sm:p-8 shadow-xl border border-slate-800 space-y-6 relative z-10">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="p-3 bg-cyan-600 rounded-xl text-slate-50">
            <TrendingUp className="w-7 h-7 stroke-[2.25]" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-100">
            Trading Analytics
          </h1>
        </div>

        {/* Auth Error / Notice */}
        {notice && (
          <div className="p-3 bg-amber-500/15 border border-amber-500/40 rounded-xl text-amber-200 text-xs space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span className="break-words min-w-0">{notice}</span>
            </div>
            {isUnauthorizedDomain && currentHost && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={handleCopyDomain}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-semibold text-[11px] transition-colors cursor-pointer"
                >
                  {copiedDomain ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      <span>{isFr ? 'Domaine copié' : 'Domain copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>{isFr ? 'Copier le domaine' : 'Copy domain'}</span>
                    </>
                  )}
                </button>
                <a
                  href={firebaseAuthSettingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-[11px] transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{isFr ? 'Ouvrir Firebase Console' : 'Open Firebase Console'}</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Remembered Google Account Badge (no password ever stored) */}
        {rememberedAccount?.email && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800">
            {rememberedAccount.photoURL ? (
              <img
                src={rememberedAccount.photoURL}
                alt=""
                className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-700"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-cyan-600/20 border border-cyan-500/40 text-cyan-300 font-bold text-sm flex items-center justify-center shrink-0">
                {(rememberedAccount.displayName || rememberedAccount.email).charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-100 truncate">
                {rememberedAccount.displayName || rememberedAccount.email.split('@')[0]}
              </div>
              <div className="text-[11px] text-slate-400 truncate font-mono">
                {rememberedAccount.email}
              </div>
            </div>
          </div>
        )}

        {/* Official-Style Sign in with Google Button */}
        <button
          type="button"
          onClick={onSignIn}
          disabled={isSigningIn}
          className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.99] text-[#1f1f1f] font-semibold text-sm flex items-center justify-center gap-3 transition-all shadow-lg border border-[#dadce0] disabled:opacity-70 cursor-pointer"
        >
          {isSigningIn ? (
            <RefreshCw className="w-5 h-5 animate-spin text-slate-700 shrink-0" />
          ) : (
            <svg
              version="1.1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 48 48"
              className="w-5 h-5 shrink-0"
              aria-hidden="true"
            >
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
              <path fill="none" d="M0 0h48v48H0z" />
            </svg>
          )}
          <span>
            {isSigningIn
              ? isFr
                ? 'Connexion en cours...'
                : 'Signing in...'
              : rememberedAccount?.email
              ? isFr
                ? 'Reconnexion rapide'
                : 'Quick reconnect'
              : 'Sign in with Google'}
          </span>
        </button>

        {rememberedAccount?.email && onSwitchAccount && (
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={isSigningIn}
            className="w-full py-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
          >
            {isFr ? 'Utiliser un autre compte Google' : 'Use another Google account'}
          </button>
        )}

        {onContinueLocal && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onContinueLocal}
              disabled={isSigningIn}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 hover:border-slate-600 text-slate-200 font-semibold text-xs transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isFr ? 'Continuer en local (hors ligne)' : 'Continue locally (offline)'}
            </button>
            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              {isFr
                ? 'Vos favoris, portefeuille et journal restent en cache local et seront synchronisés dès que vous connecterez Google Drive.'
                : 'Your favorites, portfolio and journal are cached locally and will sync automatically when you connect Google Drive.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
