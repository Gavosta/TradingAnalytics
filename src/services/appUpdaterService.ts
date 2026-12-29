import { Capacitor, CapacitorHttp, registerPlugin, PluginListenerHandle } from '@capacitor/core';

export const GITHUB_REPO = 'Gavosta/TradingAnalytics';
const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const GITHUB_RELEASES_URL = `https://github.com/${GITHUB_REPO}/releases`;
const LAST_CHECK_STORAGE_KEY = 'trading_app_last_update_check_v1';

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
  releaseUrl: string;
  releaseTitle: string | null;
  releaseNotes: string | null;
  publishedAt: string | null;
  isNativeAndroid: boolean;
  checkedAt: Date;
  error?: string;
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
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

export async function checkForGitHubUpdate(options?: {
  respectThrottle?: boolean;
}): Promise<UpdateCheckResult | null> {
  const nativeAndroid = isNativeAndroid();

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
    const latestVersion = latestTag ? latestTag.replace(/^v/i, '') : null;
    const assets: any[] = Array.isArray(releaseJson?.assets) ? releaseJson.assets : [];
    const apkAsset =
      assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')) || null;

    const apkUrl =
      apkAsset && typeof apkAsset.browser_download_url === 'string'
        ? apkAsset.browser_download_url
        : null;
    const apkSizeBytes = apkAsset && Number.isFinite(Number(apkAsset.size)) ? Number(apkAsset.size) : null;

    const hasUpdate = Boolean(
      nativeAndroid &&
        latestVersion &&
        apkUrl &&
        compareVersions(latestVersion, installed.versionName) > 0
    );

    return {
      currentVersion: installed.versionName,
      currentBuild: installed.versionCode,
      latestVersion,
      latestTag,
      hasUpdate,
      apkUrl,
      apkSizeBytes,
      releaseUrl:
        typeof releaseJson?.html_url === 'string' && releaseJson.html_url
          ? releaseJson.html_url
          : GITHUB_RELEASES_URL,
      releaseTitle: typeof releaseJson?.name === 'string' ? releaseJson.name : latestTag,
      releaseNotes: typeof releaseJson?.body === 'string' ? releaseJson.body : null,
      publishedAt: typeof releaseJson?.published_at === 'string' ? releaseJson.published_at : null,
      isNativeAndroid: nativeAndroid,
      checkedAt: new Date(),
    };
  } catch (err: any) {
    return {
      currentVersion: installed.versionName,
      currentBuild: installed.versionCode,
      latestVersion: null,
      latestTag: null,
      hasUpdate: false,
      apkUrl: null,
      apkSizeBytes: null,
      releaseUrl: GITHUB_RELEASES_URL,
      releaseTitle: null,
      releaseNotes: null,
      publishedAt: null,
      isNativeAndroid: nativeAndroid,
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

export async function openInstallPermissionSettings(): Promise<void> {
  if (isNativeAndroid()) {
    await AppUpdaterNative.openInstallPermissionSettings();
  }
}
