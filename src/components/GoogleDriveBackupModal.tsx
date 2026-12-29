import React, { useState } from 'react';
import {
  X,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Upload,
  Download,
  Trash2,
  ShieldCheck,
  Clock,
  Image as ImageIcon,
  BookOpen,
  Briefcase,
  Star,
  Layers,
  FolderOpen,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  BACKUP_FILE_NAME,
  BACKUP_FOLDER_NAME,
  DriveBackupCounts,
  DriveBackupFileInfo,
  formatBytes,
} from '../services/googleDriveBackup';

export type DriveSyncState = 'idle' | 'saving' | 'saved' | 'restoring' | 'error' | 'expired';

interface GoogleDriveBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  isConnected: boolean;
  autoBackupEnabled: boolean;
  onToggleAutoBackup: (enabled: boolean) => void;
  driveStatus: DriveSyncState;
  driveError: string | null;
  lastBackupAt: Date | null;
  lastBackupEmail?: string;
  fileInfo: DriveBackupFileInfo | null;
  currentCounts: DriveBackupCounts;
  onConnect: () => Promise<void>;
  onBackupNow: () => Promise<void>;
  onRestoreNow: () => Promise<void>;
  onDeleteBackup: () => Promise<void>;
  onDisconnect: () => void;
}

type ConfirmAction = null | 'overwrite' | 'restore' | 'delete';

export const GoogleDriveBackupModal: React.FC<GoogleDriveBackupModalProps> = ({
  isOpen,
  onClose,
  isConnected,
  autoBackupEnabled,
  onToggleAutoBackup,
  driveStatus,
  driveError,
  lastBackupAt,
  lastBackupEmail,
  fileInfo,
  currentCounts,
  onConnect,
  onBackupNow,
  onRestoreNow,
  onDeleteBackup,
  onDisconnect,
}) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const isBusy = driveStatus === 'saving' || driveStatus === 'restoring' || isConnecting;

  const handleConnectClick = async () => {
    setLocalSuccess(null);
    setIsConnecting(true);
    try {
      await onConnect();
      setLocalSuccess(
        isFr
          ? 'Google Drive connecté ! La sauvegarde automatique est prête.'
          : 'Google Drive connected! Auto-backup is ready.'
      );
    } catch {
      // error is displayed via driveError
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSaveClick = async () => {
    setLocalSuccess(null);
    if (fileInfo) {
      setConfirmAction('overwrite');
      return;
    }
    try {
      await onBackupNow();
      setLocalSuccess(
        isFr
          ? 'Sauvegarde complète enregistrée sur Google Drive !'
          : 'Full backup saved to Google Drive!'
      );
    } catch {
      // displayed via driveError
    }
  };

  const handleConfirmProceed = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    setLocalSuccess(null);
    if (!action) return;

    try {
      if (action === 'overwrite') {
        await onBackupNow();
        setLocalSuccess(
          isFr
            ? 'Sauvegarde Google Drive mise à jour avec succès !'
            : 'Google Drive backup updated successfully!'
        );
      } else if (action === 'restore') {
        await onRestoreNow();
        setLocalSuccess(
          isFr
            ? 'Toutes vos données ont été restaurées depuis Google Drive !'
            : 'All your data has been restored from Google Drive!'
        );
      } else if (action === 'delete') {
        await onDeleteBackup();
        setLocalSuccess(
          isFr
            ? 'Fichier de sauvegarde supprimé de Google Drive.'
            : 'Backup file deleted from Google Drive.'
        );
      }
    } catch {
      // displayed via driveError
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden relative max-h-[92dvh] overflow-y-auto my-2 sm:my-4">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100 flex flex-wrap items-center gap-1.5">
                <span>{isFr ? 'Sauvegarde Google Drive' : 'Google Drive Backup'}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded uppercase border ${
                    isConnected
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                      : driveStatus === 'expired'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {isConnected
                    ? isFr
                      ? 'Connecté'
                      : 'Connected'
                    : driveStatus === 'expired'
                    ? isFr
                      ? 'Expiré'
                      : 'Expired'
                    : isFr
                    ? 'Inactif'
                    : 'Disconnected'}
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                {isFr
                  ? 'Sauvegarde automatique & manuelle dans votre Drive personnel'
                  : 'Automatic & manual backup to your personal Google Drive'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4">
          {/* Status messages */}
          {driveError && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{driveError}</span>
            </div>
          )}

          {localSuccess && (
            <div className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl text-emerald-200 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{localSuccess}</span>
            </div>
          )}

          {/* Confirmation Overlay inside modal */}
          {confirmAction && (
            <div className="p-4 bg-slate-950 border border-amber-500/50 rounded-xl space-y-3 shadow-lg">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-amber-200 text-sm">
                    {confirmAction === 'overwrite'
                      ? isFr
                        ? `Mettre à jour '${BACKUP_FILE_NAME}' sur Google Drive ?`
                        : `Update '${BACKUP_FILE_NAME}' on Google Drive?`
                      : confirmAction === 'restore'
                      ? isFr
                        ? 'Restaurer et remplacer les données locales ?'
                        : 'Restore and replace local data?'
                      : isFr
                      ? `Supprimer '${BACKUP_FILE_NAME}' de Google Drive ?`
                      : `Delete '${BACKUP_FILE_NAME}' from Google Drive?`}
                  </p>
                  <p className="text-slate-300 leading-relaxed">
                    {confirmAction === 'overwrite'
                      ? isFr
                        ? `La sauvegarde existante sera remplacée par vos données actuelles (${currentCounts.journalEntries} trades, ${currentCounts.photos} photos, ${currentCounts.portfolioStocks} positions, ${currentCounts.favorites} favoris et toutes vos préférences/suppressions).`
                        : `The existing backup will be overwritten with your current data (${currentCounts.journalEntries} trades, ${currentCounts.photos} photos, ${currentCounts.portfolioStocks} positions, ${currentCounts.favorites} favorites, and all preferences/deletions).`
                      : confirmAction === 'restore'
                      ? isFr
                        ? `Vos données actuelles seront remplacées par le contenu du fichier Google Drive${
                            fileInfo?.modifiedTime
                              ? ` du ${new Date(fileInfo.modifiedTime).toLocaleString('fr-FR')}`
                              : ''
                          }.`
                        : `Your current local data will be replaced with the Google Drive backup${
                            fileInfo?.modifiedTime
                              ? ` from ${new Date(fileInfo.modifiedTime).toLocaleString('en-US')}`
                              : ''
                          }.`
                      : isFr
                      ? 'Cette action supprimera définitivement votre fichier de sauvegarde sur Google Drive. Vos données locales dans l’application ne seront pas effacées.'
                      : 'This will permanently delete the backup file from your Google Drive. Your local app data will remain intact.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                >
                  {isFr ? 'Annuler' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmProceed}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    confirmAction === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : confirmAction === 'restore'
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {confirmAction === 'delete'
                    ? isFr
                      ? 'Supprimer'
                      : 'Delete'
                    : confirmAction === 'restore'
                    ? isFr
                      ? 'Confirmer la restauration'
                      : 'Confirm Restore'
                    : isFr
                    ? 'Confirmer la sauvegarde'
                    : 'Confirm Backup'}
                </button>
              </div>
            </div>
          )}

          {/* Live Data Scope Summary */}
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-cyan-400" />
                {isFr ? 'Contenu inclus dans la sauvegarde' : 'Included in Backup'}
              </span>
              <span className="text-[10px] font-mono text-slate-400 truncate max-w-[180px]">
                {BACKUP_FOLDER_NAME}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.journalEntries}</span>
                <span className="text-slate-400 truncate">{isFr ? 'trades' : 'trades'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <ImageIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.photos}</span>
                <span className="text-slate-400 truncate">{isFr ? 'photos' : 'photos'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <Briefcase className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.portfolioStocks}</span>
                <span className="text-slate-400 truncate">{isFr ? 'titres' : 'holdings'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <Star className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.favorites}</span>
                <span className="text-slate-400 truncate">{isFr ? 'favoris' : 'favorites'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <Layers className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.customAssets}</span>
                <span className="text-slate-400 truncate">{isFr ? 'actifs' : 'assets'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{isFr ? 'Préférences' : 'Settings'}</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              {isFr
                ? 'Inclut tous les ajouts, modifications, suppressions, photos du journal, préférences, sélections, filtres, favoris et check-list fiscale.'
                : 'Includes all additions, edits, deletions, journal photos, preferences, selections, filters, favorites, and tax checklist.'}
            </p>
          </div>

          {!isConnected ? (
            /* Not connected state with Official-Style Sign in with Google button */
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 text-center">
              <p className="text-xs text-slate-300 leading-relaxed">
                {driveStatus === 'expired'
                  ? isFr
                    ? 'Votre session Google Drive doit être reconnectée pour reprendre la sauvegarde automatique.'
                    : 'Please reconnect Google Drive to resume automatic backups.'
                  : isFr
                  ? 'Connectez votre compte Google pour sauvegarder automatiquement toutes vos données dans un dossier privé de votre Google Drive (uniquement les fichiers créés par cette application).'
                  : 'Connect your Google account to automatically back up all your data to a dedicated folder in your Google Drive (app-created files only).'}
              </p>

              <button
                type="button"
                onClick={handleConnectClick}
                disabled={isBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 transition-all shadow-lg border border-slate-300 disabled:opacity-60"
              >
                {isConnecting ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
                ) : (
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-4 h-4 shrink-0"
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
                  </svg>
                )}
                <span>
                  {isFr
                    ? 'Sign in with Google — Activer Google Drive'
                    : 'Sign in with Google — Enable Drive Backup'}
                </span>
              </button>

              {lastBackupAt && (
                <p className="text-[11px] text-slate-400 font-mono">
                  {isFr ? 'Dernière sauvegarde connue :' : 'Last known backup:'}{' '}
                  {lastBackupAt.toLocaleString(isFr ? 'fr-FR' : 'en-US')}
                </p>
              )}
            </div>
          ) : (
            /* Connected state */
            <div className="space-y-3">
              {/* Auto-backup toggle */}
              <div className="flex items-center justify-between p-3 bg-slate-950 border border-slate-800 rounded-xl gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">
                    {isFr ? 'Sauvegarde automatique' : 'Automatic Backup'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isFr
                      ? 'Enregistre automatiquement après chaque ajout, modification, suppression ou photo'
                      : 'Saves automatically after every add, edit, deletion, or photo'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoBackup(!autoBackupEnabled)}
                  className="shrink-0 text-emerald-400 hover:opacity-80 transition-opacity"
                  aria-label={isFr ? 'Basculer sauvegarde automatique' : 'Toggle automatic backup'}
                >
                  {autoBackupEnabled ? (
                    <ToggleRight className="w-8 h-8 text-emerald-400" />
                  ) : (
                    <ToggleLeft className="w-8 h-8 text-slate-500" />
                  )}
                </button>
              </div>

              {/* Last backup file metadata */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    {isFr ? 'Dernière sauvegarde :' : 'Last backup:'}
                  </span>
                  <span className="font-mono text-slate-200">
                    {lastBackupAt
                      ? lastBackupAt.toLocaleString(isFr ? 'fr-FR' : 'en-US')
                      : isFr
                      ? 'Aucune encore'
                      : 'None yet'}
                  </span>
                </div>
                {fileInfo && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                    <span className="truncate">{fileInfo.name}</span>
                    <span className="shrink-0">{formatBytes(fileInfo.sizeBytes)}</span>
                  </div>
                )}
                {lastBackupEmail && (
                  <div className="text-[11px] text-slate-500 font-mono truncate">{lastBackupEmail}</div>
                )}
              </div>

              {/* Primary Save / Backup Now button */}
              <button
                type="button"
                onClick={handleSaveClick}
                disabled={isBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md disabled:opacity-60"
              >
                {driveStatus === 'saving' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {driveStatus === 'saving'
                    ? isFr
                      ? 'Sauvegarde en cours...'
                      : 'Saving backup...'
                    : isFr
                    ? 'Sauvegarder maintenant sur Google Drive'
                    : 'Save Now to Google Drive'}
                </span>
              </button>

              {/* Restore & Delete actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLocalSuccess(null);
                    setConfirmAction('restore');
                  }}
                  disabled={isBusy || !fileInfo}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                >
                  {driveStatus === 'restoring' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isFr ? 'Restaurer' : 'Restore'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLocalSuccess(null);
                    setConfirmAction('delete');
                  }}
                  disabled={isBusy || !fileInfo}
                  className="py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Supprimer sauvegarde' : 'Delete Backup'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onDisconnect}
                disabled={isBusy}
                className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-200 transition-colors"
              >
                {isFr ? 'Déconnecter Google Drive de cette session' : 'Disconnect Google Drive from this session'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
