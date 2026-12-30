import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  Monitor,
  RotateCw,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  applyPwaUpdate,
  downloadAndInstallAndroidApk,
  downloadWindowsUpdate,
  getGitHubReleasesUrl,
  installDownloadedWindowsUpdate,
  openInstallPermissionSettings,
  UpdateCheckResult,
} from '../services/appUpdaterService';

interface AppUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  updateInfo: UpdateCheckResult | null;
  isChecking: boolean;
  onCheckNow: () => void;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} Mo`;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  onClose,
  updateInfo,
  isChecking,
  onCheckNow,
}) => {
  const { language } = useLanguage();
  const isFr = language === 'fr';

  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [windowsReadyToInstall, setWindowsReadyToInstall] = useState(false);
  const [installMessage, setInstallMessage] = useState<{
    type: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);
  const [needsInstallPerm, setNeedsInstallPerm] = useState(false);

  useEffect(() => {
    setWindowsReadyToInstall(Boolean(updateInfo?.windowsDownloaded));
  }, [updateInfo?.windowsDownloaded, updateInfo?.latestTag]);

  if (!isOpen) return null;

  const isWin = Boolean(updateInfo?.isElectronWindows);
  const isAndroid = Boolean(updateInfo?.isNativeAndroid);
  const isPwaWeb = !isWin && !isAndroid;

  const handleDownloadAndInstallAndroid = async () => {
    if (!updateInfo?.apkUrl || !updateInfo?.latestTag) return;
    setIsDownloading(true);
    setDownloadPercent(0);
    setInstallMessage(null);
    setNeedsInstallPerm(false);

    try {
      const status = await downloadAndInstallAndroidApk(
        updateInfo.apkUrl,
        updateInfo.latestTag,
        (evt) => {
          setDownloadPercent(evt.percent);
        }
      );

      if (status === 'permission_required') {
        setNeedsInstallPerm(true);
        setInstallMessage({
          type: 'info',
          text: isFr
            ? "Autorisez l'installation d'applications inconnues pour TradingAnalytics, puis appuyez de nouveau sur « Télécharger & Installer »."
            : 'Allow installing unknown apps for TradingAnalytics, then tap "Download & Install" again.',
        });
      } else {
        setInstallMessage({
          type: 'success',
          text: isFr
            ? "Installateur Android ouvert. Validez « Mettre à jour » pour conserver vos données sans désinstaller l'application."
            : 'Android installer opened. Tap "Update" to keep your data without uninstalling.',
        });
      }
    } catch (err: any) {
      setInstallMessage({
        type: 'error',
        text:
          err?.message ||
          (isFr
            ? 'Échec du téléchargement de la mise à jour.'
            : 'Failed to download the update.'),
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadWindows = async () => {
    setIsDownloading(true);
    setDownloadPercent(0);
    setInstallMessage(null);

    try {
      await downloadWindowsUpdate((evt) => {
        setDownloadPercent(evt.percent);
      });
      setWindowsReadyToInstall(true);
      setInstallMessage({
        type: 'success',
        text: isFr
          ? "Mise à jour téléchargée. Cliquez sur « Installer & Redémarrer » : vos données et votre session Google Drive sont conservées sans désinstaller."
          : 'Update downloaded. Click "Install & Restart": your data and Google Drive session are preserved without uninstalling.',
      });
    } catch (err: any) {
      setInstallMessage({
        type: 'error',
        text:
          err?.message ||
          (isFr
            ? 'Échec du téléchargement de la mise à jour Windows.'
            : 'Failed to download the Windows update.'),
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleInstallWindows = async () => {
    setInstallMessage({
      type: 'info',
      text: isFr
        ? "Installation en cours et redémarrage automatique de TradingAnalytics..."
        : 'Installing update and restarting TradingAnalytics automatically...',
    });
    await installDownloadedWindowsUpdate();
  };

  const handleApplyPwa = async () => {
    setInstallMessage({
      type: 'info',
      text: isFr
        ? 'Application de la nouvelle version et rechargement...'
        : 'Applying new version and reloading...',
    });
    await applyPwaUpdate();
  };

  const releaseDateLabel = updateInfo?.publishedAt
    ? new Date(updateInfo.publishedAt).toLocaleDateString(isFr ? 'fr-FR' : 'en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : null;

  const cleanNotes = updateInfo?.releaseNotes
    ? updateInfo.releaseNotes.replace(/\*\*|`/g, '').trim()
    : null;

  const activeSizeBytes = isWin ? updateInfo?.winExeSizeBytes : updateInfo?.apkSizeBytes;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
              {isAndroid ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                {isWin
                  ? isFr
                    ? 'Mise à jour Windows'
                    : 'Windows Update'
                  : isAndroid
                  ? isFr
                    ? 'Mise à jour Android'
                    : 'Android Update'
                  : isFr
                  ? 'Mises à jour & Application Windows'
                  : 'Updates & Windows App'}
              </h2>
              <p className="text-[11px] text-slate-400">Gavosta/TradingAnalytics</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isFr ? 'Fermer' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Version summary */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-medium">
                {isFr ? 'Version installée' : 'Installed version'}
              </p>
              <p className="text-sm font-bold font-mono text-slate-100 mt-0.5">
                {isWin
                  ? `v${updateInfo?.currentVersion || '1.0.0'}`
                  : isAndroid
                  ? `v${updateInfo?.currentVersion || '1.0.0'}`
                  : 'Web / PWA'}
              </p>
              {isWin && (
                <p className="text-[10px] text-slate-500">
                  {updateInfo?.isElectronPackaged ? 'Windows Desktop' : isFr ? 'Mode dev' : 'Dev mode'}
                </p>
              )}
              {isAndroid && updateInfo && updateInfo.currentBuild > 0 && (
                <p className="text-[10px] text-slate-500 font-mono">
                  Build #{updateInfo.currentBuild}
                </p>
              )}
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <p className="text-[11px] text-slate-400 font-medium">
                {isFr ? 'Dernière sur GitHub' : 'Latest on GitHub'}
              </p>
              <p
                className={`text-sm font-bold font-mono mt-0.5 ${
                  updateInfo?.hasUpdate ? 'text-emerald-400' : 'text-slate-100'
                }`}
              >
                {isChecking
                  ? '...'
                  : updateInfo?.latestTag || (isFr ? 'Indisponible' : 'Unavailable')}
              </p>
              {releaseDateLabel && (
                <p className="text-[10px] text-slate-500">{releaseDateLabel}</p>
              )}
            </div>
          </div>

          {/* Status Banner */}
          {updateInfo?.error && !isChecking && !updateInfo?.pwaUpdateAvailable && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{updateInfo.error}</span>
            </div>
          )}

          {!updateInfo?.error && updateInfo?.hasUpdate && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs flex items-start gap-2">
              <Download className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              <div>
                <p className="font-semibold">
                  {updateInfo.pwaUpdateAvailable && isPwaWeb
                    ? isFr
                      ? 'Nouvelle version Web / PWA prête à appliquer !'
                      : 'New Web / PWA version ready to apply!'
                    : isFr
                    ? `Nouvelle version ${updateInfo.latestTag} disponible !`
                    : `New version ${updateInfo.latestTag} available!`}
                </p>
                <p className="text-[11px] text-emerald-200/80 mt-0.5">
                  {isFr
                    ? "La mise à jour s'installe par-dessus l'app actuelle sans désinstaller ni perdre vos données."
                    : 'Updates directly over the existing app without uninstalling or losing data.'}
                  {activeSizeBytes ? ` (${formatBytes(activeSizeBytes)})` : ''}
                </p>
              </div>
            </div>
          )}

          {!updateInfo?.error && updateInfo && !updateInfo.hasUpdate && !isChecking && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>
                {isWin
                  ? isFr
                    ? 'Votre application Windows est déjà à jour.'
                    : 'Your Windows app is already up to date.'
                  : isAndroid
                  ? isFr
                    ? 'Votre application Android est déjà à jour.'
                    : 'Your Android app is already up to date.'
                  : isFr
                  ? 'Votre version Web / PWA est à jour. Vous pouvez aussi télécharger l’installateur Windows (.exe) ou Android (.apk).'
                  : 'Your Web / PWA version is up to date. You can also download the Windows (.exe) or Android (.apk) installer.'}
              </span>
            </div>
          )}

          {/* Release notes */}
          {cleanNotes && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 max-h-28 overflow-y-auto">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                {isFr ? 'Notes de version' : 'Release notes'}
              </p>
              <p className="text-[11px] text-slate-300 whitespace-pre-line leading-relaxed">
                {cleanNotes}
              </p>
            </div>
          )}

          {/* Download Progress Bar */}
          {isDownloading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  {isWin
                    ? isFr
                      ? 'Téléchargement de la mise à jour Windows...'
                      : 'Downloading Windows update...'
                    : isFr
                    ? 'Téléchargement de l’APK...'
                    : 'Downloading APK...'}
                </span>
                <span className="font-mono">{downloadPercent}%</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-500 transition-all duration-150"
                  style={{ width: `${Math.max(4, downloadPercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* Install Feedback */}
          {installMessage && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                installMessage.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : installMessage.type === 'error'
                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-200'
              }`}
            >
              {installMessage.type === 'success' ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{installMessage.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            {/* Windows Electron in-place update */}
            {isWin && updateInfo?.isElectronPackaged && windowsReadyToInstall && (
              <button
                type="button"
                onClick={handleInstallWindows}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                <span>
                  {isFr ? 'Installer & Redémarrer' : 'Install & Restart'}
                </span>
              </button>
            )}

            {isWin &&
              updateInfo?.isElectronPackaged &&
              updateInfo.hasUpdate &&
              !windowsReadyToInstall && (
                <button
                  type="button"
                  onClick={handleDownloadWindows}
                  disabled={isDownloading}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {isDownloading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {isDownloading
                      ? `${downloadPercent}%`
                      : isFr
                      ? `Télécharger & Installer ${updateInfo.latestTag || ''}`
                      : `Download & Install ${updateInfo.latestTag || ''}`}
                  </span>
                </button>
              )}

            {/* Android APK in-place update */}
            {isAndroid && updateInfo?.apkUrl && updateInfo.hasUpdate && (
              <button
                type="button"
                onClick={handleDownloadAndInstallAndroid}
                disabled={isDownloading}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isDownloading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {isDownloading
                    ? `${downloadPercent}%`
                    : isFr
                    ? `Télécharger & Installer ${updateInfo.latestTag}`
                    : `Download & Install ${updateInfo.latestTag}`}
                </span>
              </button>
            )}

            {/* Web / PWA Service Worker reload */}
            {isPwaWeb && updateInfo?.pwaUpdateAvailable && (
              <button
                type="button"
                onClick={handleApplyPwa}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
                <span>
                  {isFr ? 'Recharger pour mettre à jour' : 'Reload to update'}
                </span>
              </button>
            )}

            {needsInstallPerm && (
              <button
                type="button"
                onClick={() => openInstallPermissionSettings()}
                className="w-full py-2 px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {isFr
                    ? "Ouvrir l'autorisation d'installation"
                    : 'Open install permission settings'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCheckNow}
                disabled={isChecking || isDownloading}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isFr ? 'Vérifier' : 'Check now'}</span>
              </button>

              {isWin ? (
                <a
                  href={updateInfo?.winExeUrl || updateInfo?.releaseUrl || getGitHubReleasesUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isFr ? 'Windows .exe' : 'Windows .exe'}</span>
                </a>
              ) : (
                <a
                  href={updateInfo?.apkUrl || updateInfo?.releaseUrl || getGitHubReleasesUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isFr ? 'GitHub APK' : 'GitHub APK'}</span>
                </a>
              )}
            </div>

            {isPwaWeb && (
              <a
                href={updateInfo?.winExeUrl || updateInfo?.releaseUrl || getGitHubReleasesUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>
                  {updateInfo?.winExeUrl
                    ? isFr
                      ? `Télécharger Windows (.exe)${
                          updateInfo.winExeSizeBytes
                            ? ` — ${formatBytes(updateInfo.winExeSizeBytes)}`
                            : ''
                        }`
                      : `Download Windows (.exe)${
                          updateInfo.winExeSizeBytes
                            ? ` — ${formatBytes(updateInfo.winExeSizeBytes)}`
                            : ''
                        }`
                    : isFr
                    ? 'Releases GitHub (Windows .exe)'
                    : 'GitHub Releases (Windows .exe)'}
                </span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
