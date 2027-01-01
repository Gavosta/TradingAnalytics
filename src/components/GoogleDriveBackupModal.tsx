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
  LogOut,
  Monitor,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  BACKUP_FILE_NAME,
  BACKUP_FOLDER_NAME,
  DriveBackupCounts,
  DriveBackupFileInfo,
  formatBytes,
} from '../services/googleDriveBackup';
import {
  ElectronDesktopSettings,
  getElectronDesktopSettings,
  isElectronWindows,
  updateElectronDesktopSettings,
} from '../services/appUpdaterService';
import { User } from '../services/firebase';
import { normalizeUserSavedData, UserSavedData } from '../services/userPersistence';

export type DriveSyncState = 'idle' | 'saving' | 'saved' | 'restoring' | 'error' | 'expired';

interface GoogleDriveBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  isConnected: boolean;
  autoBackupEnabled: boolean;
  onToggleAutoBackup: (enabled: boolean) => void;
  driveStatus: DriveSyncState;
  driveError: string | null;
  lastBackupAt: Date | null;
  fileInfo: DriveBackupFileInfo | null;
  currentCounts: DriveBackupCounts;
  onConnect: () => Promise<void>;
  onBackupNow: () => Promise<void>;
  onRestoreNow: () => Promise<void>;
  onDeleteBackup: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onExportJson?: () => void;
  onImportJson?: (data: UserSavedData) => Promise<void>;
}

type ConfirmAction = null | 'overwrite' | 'restore' | 'delete' | 'import';

export const GoogleDriveBackupModal: React.FC<GoogleDriveBackupModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  isConnected,
  autoBackupEnabled,
  onToggleAutoBackup,
  driveStatus,
  driveError,
  lastBackupAt,
  fileInfo,
  currentCounts,
  onConnect,
  onBackupNow,
  onRestoreNow,
  onDeleteBackup,
  onSignOut,
  onExportJson,
  onImportJson,
}) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingImportData, setPendingImportData] = useState<UserSavedData | null>(null);
  const [pendingImportName, setPendingImportName] = useState<string>('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const isWindowsApp = isElectronWindows();
  const [windowsSettings, setWindowsSettings] = useState<ElectronDesktopSettings>({
    launchAtStartup: false,
    minimizeToTrayOnClose: false,
  });

  React.useEffect(() => {
    if (!isOpen || !isWindowsApp) return;
    let cancelled = false;
    void getElectronDesktopSettings().then((loaded) => {
      if (!cancelled && loaded) {
        setWindowsSettings(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, isWindowsApp]);

  const handleToggleWindowsSetting = async (
    key: 'launchAtStartup' | 'minimizeToTrayOnClose'
  ) => {
    const nextValue = !windowsSettings[key];
    setWindowsSettings((prev) => ({ ...prev, [key]: nextValue }));
    const updated = await updateElectronDesktopSettings({ [key]: nextValue });
    if (updated) {
      setWindowsSettings(updated);
    }
  };

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const isBusy = driveStatus === 'saving' || driveStatus === 'restoring' || isConnecting;

  const handleConnectClick = async () => {
    setLocalSuccess(null);
    setIsConnecting(true);
    try {
      await onConnect();
      setLocalSuccess(
        isFr
          ? 'Google Drive reconnecté !'
          : 'Google Drive reconnected!'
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
          ? 'Base de données créée et enregistrée sur Google Drive !'
          : 'Database file created and saved to Google Drive!'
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
            ? 'Données mises à jour sur Google Drive !'
            : 'Data updated on Google Drive!'
        );
      } else if (action === 'restore') {
        await onRestoreNow();
        setLocalSuccess(
          isFr
            ? 'Données rechargées depuis Google Drive !'
            : 'Data reloaded from Google Drive!'
        );
      } else if (action === 'delete') {
        await onDeleteBackup();
        setLocalSuccess(
          isFr
            ? 'Fichier supprimé de Google Drive.'
            : 'File deleted from Google Drive.'
        );
      } else if (action === 'import' && pendingImportData && onImportJson) {
        await onImportJson(pendingImportData);
        setPendingImportData(null);
        setPendingImportName('');
        setLocalSuccess(
          isFr
            ? 'Sauvegarde JSON importée et restaurée avec succès !'
            : 'JSON backup imported and restored successfully!'
        );
      }
    } catch {
      // displayed via driveError
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalError(null);
    setLocalSuccess(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawData =
        parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object'
          ? parsed.data
          : parsed;
      if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
        throw new Error(
          isFr
            ? 'Format JSON invalide pour une sauvegarde TradingAnalytics.'
            : 'Invalid JSON format for a TradingAnalytics backup.'
        );
      }
      const normalized = normalizeUserSavedData(currentUser?.uid || 'gdrive', rawData as UserSavedData);
      setPendingImportData(normalized);
      setPendingImportName(file.name);
      setConfirmAction('import');
    } catch (err: any) {
      setLocalError(
        err?.message ||
          (isFr ? 'Impossible de lire ce fichier JSON.' : 'Unable to read this JSON file.')
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto overscroll-contain">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden relative max-h-[92dvh] overflow-y-auto overscroll-contain my-2 sm:my-4">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800 flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100">
                Google Drive
              </h3>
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
          {/* Connected Google User Card */}
          {currentUser && (
            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-emerald-400 flex items-center justify-center text-slate-950 font-black text-base shrink-0">
                {(currentUser.displayName || currentUser.email || 'G')[0].toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-slate-100 text-sm truncate">
                  {currentUser.displayName || (isFr ? 'Compte Google' : 'Google Account')}
                </div>
                <div className="text-xs text-slate-400 font-mono truncate">
                  {currentUser.email}
                </div>
              </div>
            </div>
          )}

          {/* Status messages */}
          {driveError &&
            (!isConnected ? (
              <button
                type="button"
                onClick={handleConnectClick}
                disabled={isBusy}
                className="w-full text-left p-3 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{driveError}</span>
              </button>
            ) : (
              <div className="p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{driveError}</span>
              </div>
            ))}

          {localError && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{localError}</span>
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
                        ? 'Recharger depuis Google Drive ?'
                        : 'Reload from Google Drive?'
                      : confirmAction === 'import'
                      ? isFr
                        ? `Importer '${pendingImportName || 'sauvegarde.json'}' ?`
                        : `Import '${pendingImportName || 'backup.json'}'?`
                      : isFr
                      ? `Supprimer '${BACKUP_FILE_NAME}' de Google Drive ?`
                      : `Delete '${BACKUP_FILE_NAME}' from Google Drive?`}
                  </p>
                  <p className="text-slate-300 leading-relaxed">
                    {confirmAction === 'overwrite'
                      ? isFr
                        ? `Le fichier existant sera mis à jour avec votre état actuel (${currentCounts.journalEntries} trades, ${currentCounts.photos} photos, ${currentCounts.portfolioStocks} positions, ${currentCounts.favorites} favoris).`
                        : `The existing file will be overwritten with your current state (${currentCounts.journalEntries} trades, ${currentCounts.photos} photos, ${currentCounts.portfolioStocks} holdings, ${currentCounts.favorites} favorites).`
                      : confirmAction === 'restore'
                      ? isFr
                        ? `Votre affichage actuel sera remplacé par le contenu du fichier Google Drive${
                            fileInfo?.modifiedTime
                              ? ` du ${new Date(fileInfo.modifiedTime).toLocaleString('fr-FR')}`
                              : ''
                          }.`
                        : `Your current view will be replaced with the Google Drive file${
                            fileInfo?.modifiedTime
                              ? ` from ${new Date(fileInfo.modifiedTime).toLocaleString('en-US')}`
                              : ''
                          }.`
                      : confirmAction === 'import'
                      ? isFr
                        ? `Vos données actuelles seront remplacées par ce fichier JSON (${pendingImportData?.journalEntries?.length || 0} trades, ${pendingImportData?.portfolioStocks?.length || 0} positions, ${pendingImportData?.newsTickers?.length || 0} favoris).`
                        : `Your current data will be replaced with this JSON file (${pendingImportData?.journalEntries?.length || 0} trades, ${pendingImportData?.portfolioStocks?.length || 0} holdings, ${pendingImportData?.newsTickers?.length || 0} favorites).`
                      : isFr
                      ? 'Cette action supprimera définitivement votre fichier de données sur Google Drive et réinitialisera votre session en cours.'
                      : 'This will permanently delete the data file from your Google Drive and clear the current session.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmAction(null);
                    setPendingImportData(null);
                    setPendingImportName('');
                  }}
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
                      ? 'Supprimer définitivement'
                      : 'Delete Permanently'
                    : confirmAction === 'restore'
                    ? isFr
                      ? 'Confirmer'
                      : 'Confirm'
                    : confirmAction === 'import'
                    ? isFr
                      ? 'Importer et restaurer'
                      : 'Import and Restore'
                    : isFr
                    ? 'Confirmer la mise à jour'
                    : 'Confirm Update'}
                </button>
              </div>
            </div>
          )}

          {/* Live Data Scope Summary */}
          <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-cyan-400 shrink-0" />
                {isFr ? 'Contenu synchronisé' : 'Synced Content'}
              </span>
              <span className="text-[10px] font-mono text-slate-400 truncate max-w-[180px]">
                {BACKUP_FOLDER_NAME}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.journalEntries}</span>
                <span className="text-slate-400 truncate">trades</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-200">
                <ImageIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="font-mono font-bold">{currentCounts.photos}</span>
                <span className="text-slate-400 truncate">photos</span>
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
          </div>

          {!isConnected ? (
            <button
              type="button"
              onClick={handleConnectClick}
              disabled={isBusy}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2.5 transition-all shadow-lg border border-slate-300 disabled:opacity-60"
            >
              {isConnecting ? (
                <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
              ) : (
                <HardDrive className="w-4 h-4 text-emerald-600" />
              )}
              <span>
                {isFr ? 'Reconnecter Google Drive' : 'Reconnect Google Drive'}
              </span>
            </button>
          ) : (
            <div className="space-y-3">
              {/* Auto-sync toggle */}
              <div className="flex items-center justify-between p-3 bg-slate-950 border border-slate-800 rounded-xl gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100">
                    {isFr ? 'Synchronisation automatique' : 'Automatic Sync'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isFr
                      ? 'Enregistre automatiquement chaque modification dans Google Drive'
                      : 'Automatically saves every change to Google Drive'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleAutoBackup(!autoBackupEnabled)}
                  className="shrink-0 hover:opacity-80 transition-opacity"
                  aria-label={isFr ? 'Basculer synchronisation automatique' : 'Toggle automatic sync'}
                >
                  {autoBackupEnabled ? (
                    <ToggleRight className="w-8 h-8 text-emerald-400" />
                  ) : (
                    <ToggleLeft className="w-8 h-8 text-slate-500" />
                  )}
                </button>
              </div>

              {/* File metadata */}
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    {isFr ? 'Dernière synchro Drive :' : 'Last Drive sync:'}
                  </span>
                  <span className="font-mono text-slate-200">
                    {lastBackupAt
                      ? lastBackupAt.toLocaleString(isFr ? 'fr-FR' : 'en-US')
                      : isFr
                      ? 'Pas encore enregistré'
                      : 'Not saved yet'}
                  </span>
                </div>
                {fileInfo && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
                    <span className="truncate">{fileInfo.name}</span>
                    <span className="shrink-0">{formatBytes(fileInfo.sizeBytes)}</span>
                  </div>
                )}
              </div>

              {/* Primary Save button */}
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
                      ? 'Enregistrement...'
                      : 'Saving...'
                    : isFr
                    ? 'Enregistrer maintenant sur Google Drive'
                    : 'Save Now to Google Drive'}
                </span>
              </button>

              {/* Reload & Delete actions */}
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
                  <span>{isFr ? 'Recharger Drive' : 'Reload Drive'}</span>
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
                  <span>{isFr ? 'Supprimer fichier' : 'Delete File'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Local JSON Backup Safety Net */}
          {(onExportJson || onImportJson) && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="text-[11px] font-medium text-slate-400">
                {isFr ? 'Sauvegarde locale de secours (.json)' : 'Local backup safety net (.json)'}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleFileSelected}
              />
              <div className="grid grid-cols-2 gap-2">
                {onExportJson && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      onExportJson();
                      setLocalSuccess(
                        isFr ? 'Sauvegarde JSON téléchargée.' : 'JSON backup downloaded.'
                      );
                    }}
                    disabled={isBusy}
                    className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isFr ? 'Exporter .json' : 'Export .json'}</span>
                  </button>
                )}
                {onImportJson && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      setLocalSuccess(null);
                      fileInputRef.current?.click();
                    }}
                    disabled={isBusy}
                    className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isFr ? 'Importer .json' : 'Import .json'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Windows Desktop Options (only shown inside Electron Windows app) */}
          {isWindowsApp && (
            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <Monitor className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isFr ? 'Application Windows' : 'Windows Application'}</span>
              </div>

              <button
                type="button"
                onClick={() => void handleToggleWindowsSetting('launchAtStartup')}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 transition-colors cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-200">
                    {isFr ? 'Lancer au démarrage de Windows' : 'Launch at Windows startup'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isFr
                      ? "Ouvre automatiquement l'application avec votre session"
                      : 'Automatically starts the app when you sign in'}
                  </div>
                </div>
                {windowsSettings.launchAtStartup ? (
                  <ToggleRight className="w-7 h-7 text-emerald-400 shrink-0" />
                ) : (
                  <ToggleLeft className="w-7 h-7 text-slate-500 shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleWindowsSetting('minimizeToTrayOnClose')}
                className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800/70 border border-slate-800 transition-colors cursor-pointer text-left"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-200">
                    {isFr
                      ? 'Réduire à la fermeture'
                      : 'Minimize to tray on close'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isFr
                      ? "Garde l'application active près de l'horloge (clic droit → Quitter pour fermer)"
                      : 'Keeps the app running in the system tray (right-click → Quit to exit)'}
                  </div>
                </div>
                {windowsSettings.minimizeToTrayOnClose ? (
                  <ToggleRight className="w-7 h-7 text-emerald-400 shrink-0" />
                ) : (
                  <ToggleLeft className="w-7 h-7 text-slate-500 shrink-0" />
                )}
              </button>
            </div>
          )}

          {/* Sign Out */}
          <button
            type="button"
            onClick={async () => {
              onClose();
              await onSignOut();
            }}
            disabled={isBusy}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            <LogOut className="w-4 h-4" />
            <span>
              {isFr
                ? 'Se déconnecter de Google Drive'
                : 'Sign out from Google Drive'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
