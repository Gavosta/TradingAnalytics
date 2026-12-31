import { Capacitor, CapacitorHttp, registerPlugin, PluginListenerHandle } from '@capacitor/core';

export const GITHUB_REPO = 'Gavosta/TradingAnalytics';
const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LAST_CHECK_STORAGE_KEY = 'trading_app_last_update_check_v1';

interface ElectronAppInfo {
  isElectron: boolean;
  platform: string;
  version: string;
  isPackaged: boolean;
  port?: number;
}

interface ElectronUpdaterCheckResponse {
  ok: boolean;
  supported: boolean;
  currentVersion: string;
  latestVersion?: string | null;
  updateAvailable: boolean;
  downloaded?: boolean;
  releaseDate?: string | null;
  releaseNotes?: string | null;
  error?: string;
}

interface ElectronProgressEvent {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

export interface ElectronDesktopSettings {
  launchAtStartup: boolean;
  minimizeToTrayOnClose: boolean;
  isPackaged?: boolean;
}

interface ElectronDesktopBridge {
  isElectron: boolean;
  platform: string;
  getInfo: () => Promise<ElectronAppInfo>;
  getSettings?: () => Promise<ElectronDesktopSettings>;
  setSettings?: (partial: Partial<Pick<ElectronDesktopSettings, 'launchAtStartup' | 'minimizeToTrayOnClose'>>) => Promise<ElectronDesktopSettings>;
  checkForUpdates: () => Promise<ElectronUpdaterCheckResponse>;
  downloadUpdate: () => Promise<{ status: string }>;
  installUpdate: () => Promise<boolean>;
  openExternal: (url: string) => Promise<boolean>;
  onUpdateProgress: (cb: (event: ElectronProgressEvent) => void) => () => void;
  onUpdateDownloaded: (cb: (info: { version?: string; releaseName?: string }) => void) => () => void;
  onUpdateError: (cb: (info: { message?: string }) => void) => () => void;
}

declare global {
  interface Window {
    electronApp?: ElectronDesktopBridge;
  }
}

interface AppVersionInfo {
  versionName: string;
  versionCode: number;
  packageName?: string;
  canInstallPackages?: boolean;
}

interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

interface AppUpdaterNativePlugin {
  getAppVersion(): Promise<AppVersionInfo>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstallApk(options: {
    url: string;
    versionTag: string;
  }): Promise<{ status: 'permission_required' | 'installer_launched' }>;
  addListener(
    eventName: 'updateProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdaterNative = registerPlugin<AppUpdaterNativePlugin>('AppUpdater');

export interface UpdateCheckResult {
  currentVersion: string;
  currentBuild: number;
  latestVersion: string | null;
  latestTag: string | null;
  hasUpdate: boolean;
  apkUrl: string | null;
  apkSizeBytes: number | null;
  winExeUrl: string | null;
  winExeSizeBytes: number | null;
  windowsDownloaded?: boolean;
  pwaUpdateAvailable?: boolean;
  releaseUrl: string;
  releaseTitle: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
  isNativeAndroid: boolean;
  isElectronWindows: boolean;
  isElectronPackaged?: boolean;
  checkedAt: Date;
  error?: string;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isElectronWindows(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.electronApp?.isElectron) &&
    window.electronApp?.platform === 'win32'
  );
}

export function getGitHubReleasesUrl(): string {
  return GITHUB_RELEASES_URL;
}

export function parseVersionTuple(raw: string): number[] {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = cleaned
    .split('.')
    .map((n) => parseInt(n, 10))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0));
  return parts.length > 0 ? parts : [0];
}

export function compareVersions(a: string, b: string): number {
  const va = parseVersionTuple(a);
  const vb = parseVersionTuple(b);
  const len = Math.max(va.length, vb.length);
  for (let i = 0; i < len; i++) {
    const na = va[i] ?? 0;
    const nb = vb[i] ?? 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export async function getInstalledAppVersion(): Promise<AppVersionInfo> {
  if (isElectronWindows() && window.electronApp) {
    try {
      const info = await window.electronApp.getInfo();
      return {
        versionName: info.version || '1.0.0',
        versionCode: 0,
        canInstallPackages: true,
      };
    } catch {
      // Fallback below
    }
  }
  if (isNativeAndroid()) {
    try {
      return await AppUpdaterNative.getAppVersion();
    } catch {
      // Fallback if running in older APK without AppUpdater plugin
    }
  }
  return {
    versionName: '1.0.0',
    versionCode: 0,
    canInstallPackages: true,
  };
}

export async function checkForPwaUpdate(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  if (Capacitor.isNativePlatform() || isElectronWindows()) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return false;
    await registration.update();
    if (registration.waiting) return true;
    return await new Promise<boolean>((resolve) => {
      const installing = registration.installing;
      if (!installing) {
        resolve(false);
        return;
      }
      const timeout = window.setTimeout(() => resolve(Boolean(registration.waiting)), 2500);
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          window.clearTimeout(timeout);
          resolve(true);
        } else if (installing.state === 'redundant' || installing.state === 'activated') {
          window.clearTimeout(timeout);
          resolve(false);
        }
      });
    });
  } catch {
    return false;
  }
}

export async function applyPwaUpdate(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      window.location.reload();
      return true;
    }
    if (registration.waiting) {
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    await registration.update();
    window.setTimeout(() => window.location.reload(), 250);
    return true;
  } catch {
    window.location.reload();
    return true;
  }
}

export async function checkForGitHubUpdate(options?: {
  respectThrottle?: boolean;
}): Promise<UpdateCheckResult | null> {
  const nativeAndroid = isNativeAndroid();
  const electronWin = isElectronWindows();

  if (options?.respectThrottle) {
    try {
      const last = Number(localStorage.getItem(LAST_CHECK_STORAGE_KEY) || 0);
      if (last > 0 && Date.now() - last < 15 * 60_000) {
        return null;
      }
    } catch {
      // ignore storage errors
    }
  }

  const installed = await getInstalledAppVersion();
  let electronPackaged = false;
  let electronUpdaterResult: ElectronUpdaterCheckResponse | null = null;

  if (electronWin && window.electronApp) {
    try {
      const info = await window.electronApp.getInfo();
      electronPackaged = Boolean(info.isPackaged);
      if (electronPackaged) {
        electronUpdaterResult = await window.electronApp.checkForUpdates();
      }
    } catch {
      // Continue with GitHub REST API check
    }
  }

  const pwaUpdateAvailable = !nativeAndroid && !electronWin ? await checkForPwaUpdate() : false;

  try {
    let releaseJson: any = null;
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url: GITHUB_LATEST_RELEASE_API,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'TradingAnalytics-App-Updater',
        },
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`GitHub HTTP ${res.status}`);
      }
      releaseJson = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    } else {
      const res = await fetch(GITHUB_LATEST_RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(8000) : undefined,
      });
      if (!res.ok) {
        throw new Error(`GitHub HTTP ${res.status}`);
      }
      releaseJson = await res.json();
    }

    try {
      localStorage.setItem(LAST_CHECK_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }

    const latestTag = String(releaseJson?.tag_name || '').trim() || null;
    const latestVersion = latestTag
      ? latestTag.replace(/^v/i, '')
      : electronUpdaterResult?.latestVersion || null;
    const assets: any[] = Array.isArray(releaseJson?.assets) ? releaseJson.assets : [];
    const apkAsset =
      assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')) || null;
    const winExeAsset =
      assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe')) || null;

    const apkUrl =
      apkAsset && typeof apkAsset.browser_download_url === 'string'
        ? apkAsset.browser_download_url
        : null;
    const apkSizeBytes = apkAsset && Number.isFinite(Number(apkAsset.size)) ? Number(apkAsset.size) : null;

    const winExeUrl =
      winExeAsset && typeof winExeAsset.browser_download_url === 'string'
        ? winExeAsset.browser_download_url
        : null;
    const winExeSizeBytes =
      winExeAsset && Number.isFinite(Number(winExeAsset.size)) ? Number(winExeAsset.size) : null;

    const hasAndroidUpdate = Boolean(
      nativeAndroid && latestVersion && apkUrl && compareVersions(latestVersion, installed.versionName) > 0
    );
    const hasWindowsUpdate = Boolean(
      electronWin &&
        (electronUpdaterResult?.updateAvailable ||
          (latestVersion && winExeUrl && compareVersions(latestVersion, installed.versionName) > 0))
    );

    return {
      currentVersion: installed.versionName,
      currentBuild: installed.versionCode,
      latestVersion,
      latestTag: latestTag || (latestVersion ? `v${latestVersion}` : null),
      hasUpdate: hasAndroidUpdate || hasWindowsUpdate || pwaUpdateAvailable,
      apkUrl,
      apkSizeBytes,
      winExeUrl,
      winExeSizeBytes,
      windowsDownloaded: Boolean(electronUpdaterResult?.downloaded),
      pwaUpdateAvailable,
      releaseUrl:
        typeof releaseJson?.html_url === 'string' && releaseJson.html_url
          ? releaseJson.html_url
          : GITHUB_RELEASES_URL,
      releaseTitle: typeof releaseJson?.name === 'string' ? releaseJson.name : latestTag,
      releaseNotes:
        typeof releaseJson?.body === 'string'
          ? releaseJson.body
          : electronUpdaterResult?.releaseNotes || null,
      publishedAt:
        typeof releaseJson?.published_at === 'string'
          ? releaseJson.published_at
          : electronUpdaterResult?.releaseDate || null,
      isNativeAndroid: nativeAndroid,
      isElectronWindows: electronWin,
      isElectronPackaged: electronPackaged,
      checkedAt: new Date(),
    };
  } catch (err: any) {
    if (electronUpdaterResult?.ok && electronUpdaterResult.latestVersion) {
      return {
        currentVersion: installed.versionName,
        currentBuild: installed.versionCode,
        latestVersion: electronUpdaterResult.latestVersion,
        latestTag: `v${electronUpdaterResult.latestVersion}`,
        hasUpdate: Boolean(electronUpdaterResult.updateAvailable),
        apkUrl: null,
        apkSizeBytes: null,
        winExeUrl: null,
        winExeSizeBytes: null,
        windowsDownloaded: Boolean(electronUpdaterResult.downloaded),
        pwaUpdateAvailable: false,
        releaseUrl: GITHUB_RELEASES_URL,
        releaseTitle: `v${electronUpdaterResult.latestVersion}`,
        releaseNotes: electronUpdaterResult.releaseNotes || null,
        publishedAt: electronUpdaterResult.releaseDate || null,
        isNativeAndroid: false,
        isElectronWindows: true,
        isElectronPackaged: electronPackaged,
        checkedAt: new Date(),
      };
    }

    return {
      currentVersion: installed.versionName,
      currentBuild: installed.versionCode,
      latestVersion: null,
      latestTag: null,
      hasUpdate: pwaUpdateAvailable,
      apkUrl: null,
      apkSizeBytes: null,
      winExeUrl: null,
      winExeSizeBytes: null,
      pwaUpdateAvailable,
      releaseUrl: GITHUB_RELEASES_URL,
      releaseTitle: null,
      releaseNotes: null,
      publishedAt: null,
      isNativeAndroid: nativeAndroid,
      isElectronWindows: electronWin,
      isElectronPackaged: electronPackaged,
      checkedAt: new Date(),
      error: err?.message || 'Erreur lors de la vérification GitHub.',
    };
  }
}

export async function downloadAndInstallAndroidApk(
  url: string,
  versionTag: string,
  onProgress?: (event: DownloadProgressEvent) => void
): Promise<'permission_required' | 'installer_launched'> {
  if (!isNativeAndroid()) {
    throw new Error("L'installation directe est réservée à l'application Android.");
  }

  let listener: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      listener = await AppUpdaterNative.addListener('updateProgress', onProgress);
    }
    const result = await AppUpdaterNative.downloadAndInstallApk({ url, versionTag });
    return result.status;
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}

export async function downloadWindowsUpdate(
  onProgress?: (event: DownloadProgressEvent) => void
): Promise<'downloaded'> {
  if (!isElectronWindows() || !window.electronApp) {
    throw new Error("La mise à jour automatique est réservée à l'application Windows installée.");
  }

  const unsubProgress = window.electronApp.onUpdateProgress((evt) => {
    if (onProgress) {
      onProgress({
        percent: evt.percent,
        downloadedBytes: evt.transferred,
        totalBytes: evt.total,
      });
    }
  });

  try {
    await window.electronApp.downloadUpdate();
    return 'downloaded';
  } finally {
    unsubProgress();
  }
}

export async function installDownloadedWindowsUpdate(): Promise<boolean> {
  if (!isElectronWindows() || !window.electronApp) {
    return false;
  }
  return window.electronApp.installUpdate();
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (isNativeAndroid()) {
    await AppUpdaterNative.openInstallPermissionSettings();
  }
}

export async function getElectronDesktopSettings(): Promise<ElectronDesktopSettings | null> {
  if (!isElectronWindows() || !window.electronApp?.getSettings) {
    return null;
  }
  try {
    return await window.electronApp.getSettings();
  } catch {
    return null;
  }
}

export async function updateElectronDesktopSettings(
  partial: Partial<Pick<ElectronDesktopSettings, 'launchAtStartup' | 'minimizeToTrayOnClose'>>
): Promise<ElectronDesktopSettings | null> {
  if (!isElectronWindows() || !window.electronApp?.setSettings) {
    return null;
  }
  try {
    return await window.electronApp.setSettings(partial);
  } catch {
    return null;
  }
}
