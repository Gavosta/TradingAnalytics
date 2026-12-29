import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  User,
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  updateProfile,
  signOut,
} from '../services/firebase';
import {
  X,
  Lock,
  Mail,
  User as UserIcon,
  LogIn,
  UserPlus,
  LogOut,
  ShieldCheck,
  Cloud,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Zap,
  KeyRound,
  HelpCircle,
  Send,
  RefreshCw,
  HardDrive,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  lastSyncedAt?: Date | null;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'local' | 'error';
  syncError?: string | null;
  onSyncNow?: () => Promise<void>;
  onBeforeSignOut?: () => Promise<void>;
  onOpenDriveBackup?: () => void;
  driveConnected?: boolean;
  driveLastBackupAt?: Date | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  lastSyncedAt,
  syncStatus = 'idle',
  syncError = null,
  onSyncNow,
  onBeforeSignOut,
  onOpenDriveBackup,
  driveConnected = false,
  driveLastBackupAt,
}) => {
  const { language } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  // Password Change state
  const [newPassword, setNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [passwordUpdateSuccess, setPasswordUpdateSuccess] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  if (!isOpen) return null;

  const isFirebaseAuthenticated = Boolean(
    currentUser && auth.currentUser && auth.currentUser.uid === currentUser.uid
  );

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      // Clear any leftover guest marker so cloud session takes precedence cleanly
      try {
        localStorage.removeItem('trading_guest_user_id');
        localStorage.removeItem('trading_user_email');
        localStorage.removeItem('trading_user_name');
      } catch {
        // ignore
      }
      setSuccessMsg(
        language === 'fr'
          ? 'Connexion Google réussie ! Synchronisation Firestore active.'
          : 'Google Sign-In successful! Firestore sync is active.'
      );
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      console.error('Google Sign-In error:', err);
      let msg =
        language === 'fr'
          ? 'Impossible de se connecter avec Google.'
          : 'Unable to sign in with Google.';
      if (err?.code === 'auth/popup-closed-by-user') {
        msg =
          language === 'fr'
            ? 'Fenêtre Google fermée avant la fin de la connexion.'
            : 'Google sign-in popup was closed.';
      } else if (err?.code === 'auth/popup-blocked') {
        msg =
          language === 'fr'
            ? 'Popup bloqué par le navigateur. Veuillez autoriser les popups pour ce site.'
            : 'Popup blocked by browser. Please allow popups for this site.';
      } else if (err?.code === 'auth/unauthorized-domain') {
        msg =
          language === 'fr'
            ? 'Domaine non autorisé dans Firebase Auth. Vérifiez la console Firebase.'
            : 'Unauthorized domain in Firebase Auth.';
      }
      setErrorMsg(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!email.trim()) {
      setErrorMsg('Veuillez saisir votre adresse e-mail.');
      return;
    }

    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMsg(
        `E-mail de réinitialisation envoyé à ${email.trim()} ! Vérifiez votre boîte de réception (et vos spams).`
      );
    } catch (err: any) {
      console.warn('Firebase sendPasswordResetEmail notice:', err);
      if (err?.code === 'auth/invalid-email') {
        setErrorMsg('Adresse e-mail invalide.');
      } else if (err?.code === 'auth/user-not-found') {
        setErrorMsg('Aucun compte trouvé avec cette adresse e-mail.');
      } else {
        setErrorMsg("Impossible d'envoyer l'e-mail de réinitialisation. Essayez la connexion Google.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setErrorMsg('');
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
    } catch (err: any) {
      console.warn('Email verification send error:', err);
      setErrorMsg("Impossible d'envoyer l'e-mail de vérification pour le moment.");
    }
  };

  const handleChangeAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordUpdateSuccess(null);
    setErrorMsg('');

    if (!newPassword.trim() || newPassword.length < 6) {
      setErrorMsg('Le nouveau mot de passe doit contenir au moins 6 caractères.');
      return;
    }

    if (!auth.currentUser) {
      setErrorMsg('Changement de mot de passe réservé aux comptes Firebase authentifiés.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await updatePassword(auth.currentUser, newPassword.trim());
      setPasswordUpdateSuccess('Votre mot de passe a été mis à jour avec succès !');
      setNewPassword('');
    } catch (err: any) {
      console.warn('Update password error:', err);
      if (err?.code === 'auth/requires-recent-login') {
        setErrorMsg('Veuillez vous déconnecter puis vous reconnecter avant de modifier votre mot de passe.');
      } else {
        setErrorMsg('Erreur lors de la mise à jour du mot de passe.');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'forgot') {
      return handleForgotPassword(e);
    }

    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        try {
          localStorage.removeItem('trading_guest_user_id');
          localStorage.removeItem('trading_user_email');
          localStorage.removeItem('trading_user_name');
        } catch {
          // ignore
        }
        setSuccessMsg('Connexion réussie ! Vos données Firestore ont été chargées.');
        setTimeout(() => {
          onClose();
        }, 1000);
      } else {
        if (!displayName.trim()) {
          setErrorMsg('Veuillez entrer votre nom complet ou pseudo.');
          setLoading(false);
          return;
        }
        const userCred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (userCred.user) {
          await updateProfile(userCred.user, { displayName: displayName.trim() });
          try {
            await sendEmailVerification(userCred.user);
          } catch {
            // non-blocking
          }
        }
        try {
          localStorage.removeItem('trading_guest_user_id');
          localStorage.removeItem('trading_user_email');
          localStorage.removeItem('trading_user_name');
        } catch {
          // ignore
        }
        setSuccessMsg('Compte créé avec succès ! Synchronisation Firestore activée.');
        setTimeout(() => {
          onClose();
        }, 1000);
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      let msg = "Une erreur est survenue lors de l'authentification.";
      if (
        err.code === 'auth/user-not-found' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/invalid-credential'
      ) {
        msg = 'Identifiants incorrects. Veuillez vérifier votre e-mail et mot de passe.';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'Cet e-mail est déjà associé à un compte. Veuillez vous connecter.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Le mot de passe doit contenir au moins 6 caractères.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Adresse e-mail invalide.';
      } else if (err.code === 'auth/operation-not-allowed') {
        msg =
          "La connexion par e-mail/mot de passe n'est pas activée dans Firebase Console. Utilisez le bouton Google ci-dessous.";
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleActivateGuestCloud = () => {
    let guestId = localStorage.getItem('trading_guest_user_id');
    if (!guestId) {
      guestId = 'guest_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem('trading_guest_user_id', guestId);
    }
    setSuccessMsg('Session Locale Activée ! Sauvegarde navigateur en cours...');
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

  const handleSignOut = async () => {
    setLoading(true);
    try {
      if (onBeforeSignOut) {
        try {
          await Promise.race([
            onBeforeSignOut(),
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        } catch (saveErr) {
          console.warn('Pre-signout save notice:', saveErr);
        }
      }

      try {
        [
          'trading_guest_user_id',
          'trading_user_email',
          'trading_user_name',
          'trading_journal_entries_v2',
          'trading_journal_entries_permanent_backup',
          'stock_portfolio_v2',
          'stock_portfolio_permanent_backup',
          'trading_app_custom_assets_v1',
          'trading_app_shortcut_symbols',
          'trading_app_active_asset_symbol',
          'trading_app_tax_checklist',
        ].forEach((key) => localStorage.removeItem(key));
      } catch (lsErr) {
        console.warn('LocalStorage clear error:', lsErr);
      }

      try {
        await signOut(auth);
      } catch (authErr) {
        console.warn('Firebase signOut notice:', authErr);
      }

      window.location.href = window.location.pathname;
    } catch (err) {
      console.error('Sign out error:', err);
      window.location.reload();
    } finally {
      setLoading(false);
    }
  };

  const isPasswordProvider = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-slate-750 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden relative animate-in fade-in zoom-in duration-200 max-h-[92dvh] overflow-y-auto my-2 sm:my-4">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100 flex flex-wrap items-center gap-1.5">
                <span>Compte & Base de Données</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded uppercase border ${
                    isFirebaseAuthenticated
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {isFirebaseAuthenticated ? 'Cloud Live' : currentUser ? 'Session Locale' : 'Cloud Ready'}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Sauvegarde automatique et synchronisation en temps réel
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          {currentUser ? (
            <div className="space-y-4">
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center text-slate-950 font-black text-lg shadow-lg shrink-0">
                    {(currentUser.displayName || currentUser.email || 'U')[0].toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-100 text-sm truncate">
                      {currentUser.displayName || 'Utilisateur TradingAnalytics'}
                    </h4>
                    <p className="text-xs text-slate-400 font-mono truncate">{currentUser.email}</p>
                    <div
                      className={`flex items-center gap-1.5 text-[11px] mt-1 ${
                        isFirebaseAuthenticated ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isFirebaseAuthenticated
                          ? 'Compte Firebase Firestore actif'
                          : 'Session locale navigateur uniquement (connectez Google pour le Cloud)'}
                      </span>
                    </div>
                  </div>
                </div>

                {isFirebaseAuthenticated && isPasswordProvider && currentUser.emailVerified === false && (
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>E-mail non vérifié</span>
                    <button
                      type="button"
                      onClick={handleSendVerificationEmail}
                      disabled={verificationSent}
                      className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-[11px] transition-colors disabled:opacity-50"
                    >
                      {verificationSent ? 'Lien envoyé' : 'Vérifier'}
                    </button>
                  </div>
                )}

                {syncError && (
                  <div className="p-2.5 bg-rose-500/15 border border-rose-500/40 rounded-lg text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{syncError}</span>
                  </div>
                )}

                {lastSyncedAt && (
                  <div className="pt-2 border-t border-slate-850 flex flex-wrap items-center justify-between gap-1 text-xs font-mono text-slate-400">
                    <span className="flex items-center gap-1 text-cyan-400">
                      <Cloud className="w-3.5 h-3.5" />
                      {syncStatus === 'syncing'
                        ? 'Synchronisation...'
                        : isFirebaseAuthenticated
                        ? 'Dernière synchro Firestore :'
                        : 'Dernière sauvegarde locale :'}
                    </span>
                    <span className="text-slate-200">
                      {lastSyncedAt.toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                )}
              </div>

              {onSyncNow && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md"
                >
                  <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  <span>Forcer la synchronisation complète maintenant</span>
                </button>
              )}

              {onOpenDriveBackup && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDriveBackup();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-between gap-2 transition-all"
                >
                  <span className="flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Sauvegarde Google Drive (Auto & Manuelle)</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {driveConnected
                      ? driveLastBackupAt
                        ? driveLastBackupAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                        : 'Actif'
                      : 'Configurer'}
                  </span>
                </button>
              )}

              {!isFirebaseAuthenticated && (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md"
                >
                  {googleLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-cyan-600" />
                  )}
                  <span>Passer au Cloud Firestore avec Google</span>
                </button>
              )}

              {/* Password Change Form for Email/Password Firebase Accounts */}
              {isFirebaseAuthenticated && isPasswordProvider && (
                <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                    <KeyRound className="w-4 h-4 text-cyan-400" />
                    <span>Changer le Mot de passe</span>
                  </div>

                  {passwordUpdateSuccess && (
                    <div className="p-2.5 bg-emerald-500/15 border border-emerald-500/30 rounded-lg text-emerald-300 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{passwordUpdateSuccess}</span>
                    </div>
                  )}

                  <form onSubmit={handleChangeAccountPassword} className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Nouveau mot de passe :</label>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 6 caractères"
                        className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isUpdatingPassword}
                      className="w-full py-2 px-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      {isUpdatingPassword ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="w-3.5 h-3.5" />
                      )}
                      <span>Mettre à jour le mot de passe</span>
                    </button>
                  </form>
                </div>
              )}

              <div className="p-3 bg-cyan-950/30 border border-cyan-800/40 rounded-xl text-xs text-cyan-200 space-y-1">
                <div className="font-semibold flex items-center gap-1.5 text-cyan-300">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>Sauvegarde Automatique Firestore</span>
                </div>
                <p className="text-slate-300">
                  Votre journal de trading, portefeuille d'actions, raccourcis d'actifs, préférences macro/fiscales et suppression d'entrées sont synchronisés en temps réel.
                </p>
              </div>

              <button
                onClick={handleSignOut}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md"
              >
                <LogOut className="w-4 h-4" />
                <span>Se déconnecter</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Primary Google Sign-In */}
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-xs flex items-center justify-center gap-2.5 transition-all shadow-lg"
              >
                {googleLoading ? (
                  <span className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>Continuer avec Google (Sync Cloud Instantané)</span>
              </button>

              <div className="relative flex py-0.5 items-center">
                <div className="flex-grow border-t border-slate-800"></div>
                <span className="shrink-0 mx-2 text-[10px] uppercase font-bold text-slate-500 font-mono">
                  Ou par E-mail
                </span>
                <div className="flex-grow border-t border-slate-800"></div>
              </div>

              {/* Tabs */}
              <div className="flex flex-wrap xs:flex-nowrap p-1 bg-slate-950 rounded-xl border border-slate-800 gap-1">
                <button
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-slate-800 text-cyan-300 shadow-md border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Se Connecter</span>
                </button>
                <button
                  onClick={() => {
                    setMode('register');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-slate-800 text-emerald-300 shadow-md border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>Créer un Compte</span>
                </button>
                <button
                  onClick={() => {
                    setMode('forgot');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`flex-1 py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    mode === 'forgot'
                      ? 'bg-slate-800 text-amber-300 shadow-md border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Oublié</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs flex items-start gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  <span>{successMsg}</span>
                </div>
              )}

              {mode === 'forgot' ? (
                <div className="space-y-3">
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-200 text-xs leading-relaxed flex items-start gap-2">
                    <HelpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Saisissez votre e-mail pour recevoir un lien sécurisé de réinitialisation de mot de passe Firebase.
                    </span>
                  </div>

                  <form onSubmit={handleForgotPassword} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Votre adresse e-mail :
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="votre.email@exemple.com"
                          className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 flex items-center justify-center gap-2 shadow-lg transition-all"
                    >
                      {loading ? (
                        <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Envoyer le courriel de réinitialisation</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  {mode === 'register' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Nom complet / Pseudo :
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Ex: Trader Pro 7"
                          className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Adresse E-mail :
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="votre.email@exemple.com"
                        className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-300">
                        Mot de passe :
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setErrorMsg('');
                            setSuccessMsg('');
                          }}
                          className="text-[11px] text-amber-400 hover:underline font-semibold"
                        >
                          Mot de passe oublié ?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg text-slate-950 ${
                      mode === 'login'
                        ? 'bg-gradient-to-r from-cyan-400 to-teal-400 hover:from-cyan-300 hover:to-teal-300'
                        : 'bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300'
                    }`}
                  >
                    {loading ? (
                      <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                    ) : mode === 'login' ? (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>Connexion au Compte</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>Créer mon Compte & Activer le Cloud</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={handleActivateGuestCloud}
                className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 text-slate-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Mode Hors-Ligne / Session Locale Navigateur</span>
              </button>

              <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 text-center space-y-1">
                <p>
                  🔒 <strong className="text-slate-300">Firebase Firestore :</strong> vos données sont chiffrées, validées et synchronisées sur tous vos appareils dès que vous êtes connecté.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
