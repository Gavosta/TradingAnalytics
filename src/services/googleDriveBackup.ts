import { Capacitor, registerPlugin } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import {
  auth,
  driveGoogleProvider,
  driveReconnectProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  User,
  WEB_OAUTH_CLIENT_ID,
} from './firebase';
import { normalizeUserSavedData, UserSavedData } from './userPersistence';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
const BACKUP_FOLDER_NAME = 'TradingAnalytics Backups';
const BACKUP_FILE_NAME = 'tradinganalytics-backup.json';
const WEB_TOKEN_STORAGE_KEY = 'trading_app_gdrive_web_token_v1';
const REMEMBERED_ACCOUNT_KEY = 'trading_app_remembered_google_account_v1';
const WEB_TOKEN_TTL_MS = 55 * 60 * 1000; // Google access tokens live ~60 min

export interface RememberedGoogleAccount {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
}

export function saveRememberedGoogleAccount(user: Pick<User, 'uid' | 'email' | 'displayName' | 'photoURL'>): void {
  if (!user?.email) return;
  try {
    const record: RememberedGoogleAccount = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || null,
      photoURL: user.photoURL || null,
    };
    localStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export function loadRememberedGoogleAccount(): RememberedGoogleAccount | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedGoogleAccount>;
    if (typeof parsed.email === 'string' && parsed.email.includes('@') && typeof parsed.uid === 'string') {
      return {
        uid: parsed.uid,
        email: parsed.email,
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : null,
        photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearRememberedGoogleAccount(): void {
  try {
    localStorage.removeItem(REMEMBERED_ACCOUNT_KEY);
  } catch {
    // ignore storage errors
  }
}

interface GoogleDriveAuthPluginInterface {
  silentAuthorize(options: { scopes: string[] }): Promise<{
    accessToken: string | null;
    needsInteractive: boolean;
    error?: string;
  }>;
}

const NativeGoogleDriveAuth = registerPlugin<GoogleDriveAuthPluginInterface>('GoogleDriveAuth');

interface PersistedWebToken {
  uid: string;
  token: string;
  expiresAt: number;
}

// Active in-memory OAuth access token cache
let cachedDriveAccessToken: string | null = null;
let cachedDriveFileId: string | null = null;
let cachedFolderId: string | null = null;
let isAuthorizingDrive = false;
let isNativeSocialLoginInitialized = false;
let silentRefreshInFlight: Promise<string | null> | null = null;

function saveWebToken(uid: string, token: string): void {
  if (Capacitor.isNativePlatform()) return;
  try {
    const payload: PersistedWebToken = {
      uid,
      token,
      expiresAt: Date.now() + WEB_TOKEN_TTL_MS,
    };
    localStorage.setItem(WEB_TOKEN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

function loadValidWebToken(uid: string): string | null {
  if (Capacitor.isNativePlatform() || !uid) return null;
  try {
    const raw = localStorage.getItem(WEB_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWebToken>;
    if (
      parsed.uid === uid &&
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now() + 30_000
    ) {
      return parsed.token;
    }
    localStorage.removeItem(WEB_TOKEN_STORAGE_KEY);
  } catch {
    // ignore parse/storage errors
  }
  return null;
}

function clearWebToken(): void {
  try {
    localStorage.removeItem(WEB_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function ensureNativeSocialLoginInitialized(): Promise<void> {
  if (isNativeSocialLoginInitialized) return;
  await SocialLogin.initialize({
    google: {
      webClientId: WEB_OAUTH_CLIENT_ID,
      mode: 'online',
    },
  });
  isNativeSocialLoginInitialized = true;
}

export interface DriveBackupCounts {
  journalEntries: number;
  photos: number;
  portfolioStocks: number;
  favorites: number;
  customAssets: number;
}

export interface DriveBackupPayload {
  version: number;
  app: string;
  backedUpAt: string;
  userEmail?: string | null;
  counts: DriveBackupCounts;
  data: UserSavedData;
}

export interface DriveBackupFileInfo {
  fileId: string;
  name: string;
  modifiedTime?: string;
  sizeBytes?: number;
}

export class DriveAuthError extends Error {
  status: number;
  reason?: string;
  constructor(message: string, status = 401, reason?: string) {
    super(message);
    this.name = 'DriveAuthError';
    this.status = status;
    this.reason = reason;
  }
}

async function parseDriveApiError(res: Response): Promise<{ reason: string; message: string }> {
  try {
    const json = await res.json();
    const err = json?.error;
    const reason = String(
      err?.errors?.[0]?.reason ||
        err?.details?.[0]?.reason ||
        err?.status ||
        ''
    );
    const message = String(err?.message || '');
    return { reason, message };
  } catch {
    return { reason: '', message: '' };
  }
}

export function computeBackupCounts(data: UserSavedData): DriveBackupCounts {
  const journalEntries = Array.isArray(data.journalEntries) ? data.journalEntries : [];
  const photos = journalEntries.reduce(
    (sum, entry) => sum + (Array.isArray(entry?.screenshots) ? entry.screenshots.length : 0),
    0
  );
  return {
    journalEntries: journalEntries.length,
    photos,
    portfolioStocks: Array.isArray(data.portfolioStocks) ? data.portfolioStocks.length : 0,
    favorites: Array.isArray(data.shortcutSymbols) ? data.shortcutSymbols.length : 0,
    customAssets: Array.isArray(data.customAssets) ? data.customAssets.length : 0,
  };
}

export function hasMeaningfulWorkspaceData(
  data?: UserSavedData | null,
  defaultShortcuts?: string[]
): boolean {
  if (!data) return false;
  if (Array.isArray(data.journalEntries) && data.journalEntries.length > 0) return true;
  if (Array.isArray(data.portfolioStocks) && data.portfolioStocks.length > 0) return true;
  if (Array.isArray(data.customAssets) && data.customAssets.length > 0) return true;
  if (data.taxChecklist && Object.values(data.taxChecklist).some(Boolean)) return true;
  if (Array.isArray(data.shortcutSymbols) && defaultShortcuts && defaultShortcuts.length > 0) {
    const a = data.shortcutSymbols;
    if (a.length !== defaultShortcuts.length || a.some((s, i) => s !== defaultShortcuts[i])) {
      return true;
    }
  }
  return false;
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function isDriveConnected(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function clearDriveAccessToken(options?: { keepWebCache?: boolean }): void {
  cachedDriveAccessToken = null;
  cachedDriveFileId = null;
  cachedFolderId = null;
  if (!options?.keepWebCache) {
    clearWebToken();
  }
}

/**
 * Attempt to obtain a fresh Google Drive access token silently without any UI prompt.
 * - On Android (Capacitor): asks Google Play Services AuthorizationClient directly (survives restarts & expirations).
 * - On Web/PWA: restores the intra-hour cached token belonging to the same Firebase uid.
 */
export async function silentRefreshDriveToken(user?: User | null): Promise<string | null> {
  if (silentRefreshInFlight) return silentRefreshInFlight;

  const targetUser = user || auth.currentUser;
  if (!targetUser) return null;

  silentRefreshInFlight = (async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        for (let attempt = 0; attempt < 2; attempt++) {
          const res = await NativeGoogleDriveAuth.silentAuthorize({
            scopes: [...GOOGLE_DRIVE_SCOPES],
          });
          if (res?.accessToken) {
            cachedDriveAccessToken = res.accessToken;
            return res.accessToken;
          }
          // If Play Services explicitly requires interactive consent, stop retrying
          if (res?.needsInteractive) {
            return null;
          }
          // Transient cold-start failure right after an APK update: retry once briefly
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 900));
          }
        }
        return null;
      }

      const webToken = loadValidWebToken(targetUser.uid);
      if (webToken) {
        cachedDriveAccessToken = webToken;
        return webToken;
      }
      return null;
    } catch (err) {
      console.warn('Silent Google Drive token refresh failed:', err);
      return null;
    } finally {
      silentRefreshInFlight = null;
    }
  })();

  return silentRefreshInFlight;
}

/**
 * Persistent Firebase Auth listener: keeps the user signed in whenever Firebase restores
 * their Google account across app launches, and attempts silent Drive token restoration.
 * Only invokes onSignedOut when the user is genuinely signed out (never just because a
 * short-lived Drive access token isn't in memory yet).
 */
export function initPersistentDriveAuth(
  onUserSession: (user: User, accessToken: string | null) => void,
  onSignedOut: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      saveRememberedGoogleAccount(user);
      if (isAuthorizingDrive) return;
      if (cachedDriveAccessToken) {
        onUserSession(user, cachedDriveAccessToken);
        return;
      }
      void silentRefreshDriveToken(user).then((token) => {
        if (auth.currentUser?.uid !== user.uid) return;
        onUserSession(user, token);
      });
    } else {
      clearDriveAccessToken();
      onSignedOut();
    }
  });
}

/**
 * Legacy helper kept for compatibility.
 */
export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return initPersistentDriveAuth(
    (user, token) => {
      if (token) {
        if (onAuthSuccess) onAuthSuccess(user, token);
      } else if (onAuthFailure) {
        onAuthFailure();
      }
    },
    () => {
      if (onAuthFailure) onAuthFailure();
    }
  );
}

/**
 * Trigger Google Sign-In requesting Google Drive `drive.file` access.
 * Uses native Android/iOS Credential Manager inside Capacitor APKs and popup on Web/PWA.
 * Must be called from a direct user click/interaction.
 */
export async function connectGoogleDrive(options?: {
  forceConsent?: boolean;
  loginHint?: string | null;
  switchAccount?: boolean;
}): Promise<{ user: User; accessToken: string }> {
  try {
    isAuthorizingDrive = true;
    const remembered = options?.switchAccount ? null : loadRememberedGoogleAccount();
    const effectiveLoginHint = options?.switchAccount ? null : options?.loginHint || remembered?.email || null;

    if (Capacitor.isNativePlatform()) {
      await ensureNativeSocialLoginInitialized();
      const loginResponse = await SocialLogin.login({
        provider: 'google',
        options: {
          // Do NOT include 'email' or 'profile' on Android (already included by plugin)
          scopes: [...GOOGLE_DRIVE_SCOPES],
          filterByAuthorizedAccounts: Boolean(effectiveLoginHint) && !options?.switchAccount,
        },
      });

      const res = loginResponse.result;
      if (res.responseType !== 'online') {
        throw new Error('Réponse Google inattendue (mode hors ligne).');
      }

      const idToken = res.idToken;
      const accessToken = res.accessToken?.token;
      if (!accessToken) {
        throw new Error('Impossible de récupérer le jeton d’accès Google Drive sur mobile.');
      }

      const firebaseCredential = GoogleAuthProvider.credential(idToken || null, accessToken);
      const userCredential = await signInWithCredential(auth, firebaseCredential);

      cachedDriveAccessToken = accessToken;
      cachedDriveFileId = null;
      cachedFolderId = null;
      saveRememberedGoogleAccount(userCredential.user);

      return { user: userCredential.user, accessToken: cachedDriveAccessToken };
    }

    const provider = new GoogleAuthProvider();
    GOOGLE_DRIVE_SCOPES.forEach((scope) => provider.addScope(scope));
    const customParams: Record<string, string> = {
      include_granted_scopes: 'true',
    };
    if (options?.switchAccount) {
      customParams.prompt = 'select_account';
    } else if (options?.forceConsent) {
      customParams.prompt = effectiveLoginHint ? 'consent' : 'select_account consent';
    }
    if (effectiveLoginHint) {
      customParams.login_hint = effectiveLoginHint;
    }
    provider.setCustomParameters(customParams);

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Impossible de récupérer le jeton d’accès Google Drive.');
    }
    cachedDriveAccessToken = credential.accessToken;
    cachedDriveFileId = null;
    cachedFolderId = null;
    saveWebToken(result.user.uid, credential.accessToken);
    saveRememberedGoogleAccount(result.user);

    return { user: result.user, accessToken: cachedDriveAccessToken };
  } finally {
    isAuthorizingDrive = false;
  }
}

/**
 * Sign out and wipe all in-memory Google Drive tokens and cached file IDs.
 */
export async function signOutGoogleDrive(): Promise<void> {
  clearDriveAccessToken();
  try {
    if (Capacitor.isNativePlatform() && isNativeSocialLoginInitialized) {
      await SocialLogin.logout({ provider: 'google' }).catch(() => {});
    }
    await signOut(auth);
  } catch (err) {
    console.warn('Google Drive sign-out notice:', err);
  }
}

async function driveFetch(
  url: string,
  options: RequestInit = {},
  allowSilentRetry: boolean = true
): Promise<Response> {
  if (!cachedDriveAccessToken && allowSilentRetry) {
    await silentRefreshDriveToken(auth.currentUser);
  }
  if (!cachedDriveAccessToken) {
    throw new DriveAuthError('Session Google Drive non connectée. Veuillez vous connecter.', 401);
  }
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${cachedDriveAccessToken}`);
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    const { reason, message } = await parseDriveApiError(res);
    clearDriveAccessToken();
    if (allowSilentRetry) {
      const refreshedToken = await silentRefreshDriveToken(auth.currentUser);
      if (refreshedToken) {
        return driveFetch(url, options, false);
      }
    }
    const lower = `${reason} ${message}`.toLowerCase();
    if (lower.includes('scope') || lower.includes('permission')) {
      throw new DriveAuthError(
        "Autorisation Google Drive manquante : reconnectez-vous et cochez la case d'accès Google Drive.",
        401,
        'scope_missing'
      );
    }
    throw new DriveAuthError(
      message
        ? `Session Google Drive refusée (${message}). Veuillez vous reconnecter.`
        : 'Votre session Google Drive a expiré. Veuillez vous reconnecter avec Google.',
      401,
      reason || 'expired'
    );
  }
  if (res.status === 403) {
    const { reason, message } = await parseDriveApiError(res);
    const lower = `${reason} ${message}`.toLowerCase();
    if (lower.includes('accessnotconfigured') || lower.includes('has not been used') || lower.includes('disabled')) {
      throw new Error(
        "L'API Google Drive n'est pas activée sur ce projet Google Cloud. Activez « Google Drive API » dans la console Google Cloud."
      );
    }
    if (lower.includes('scope') || lower.includes('insufficient')) {
      clearDriveAccessToken();
      throw new DriveAuthError(
        "Autorisation Google Drive insuffisante : reconnectez-vous et cochez l'accès Google Drive.",
        403,
        'scope_missing'
      );
    }
    if (message) {
      throw new Error(`Accès Google Drive refusé (403) : ${message}`);
    }
  }
  return res;
}

async function findOrCreateBackupFolder(): Promise<string> {
  if (cachedFolderId) return cachedFolderId;

  const q = encodeURIComponent(
    `name = '${BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5&spaces=drive`
  );
  if (!searchRes.ok) {
    throw new Error(`Erreur Google Drive (${searchRes.status}) lors de la recherche du dossier.`);
  }
  const searchJson = await searchRes.json();
  if (Array.isArray(searchJson?.files) && searchJson.files.length > 0) {
    cachedFolderId = searchJson.files[0].id;
    return cachedFolderId!;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Impossible de créer le dossier Google Drive (${createRes.status}).`);
  }
  const created = await createRes.json();
  cachedFolderId = created.id;
  return cachedFolderId!;
}

async function listDriveBackupFiles(): Promise<DriveBackupFileInfo[]> {
  if (!cachedDriveAccessToken) return [];

  const q = encodeURIComponent(
    `name = '${BACKUP_FILE_NAME}' and trashed = false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc&pageSize=10&spaces=drive`
  );
  if (!res.ok) {
    throw new Error(`Erreur Google Drive (${res.status}) lors de la lecture du statut.`);
  }
  const json = await res.json();
  if (!Array.isArray(json?.files) || json.files.length === 0) {
    return [];
  }
  return json.files.map((file: any) => ({
    fileId: file.id,
    name: file.name,
    modifiedTime: file.modifiedTime,
    sizeBytes: file.size ? Number(file.size) : undefined,
  }));
}

export async function getDriveBackupInfo(): Promise<DriveBackupFileInfo | null> {
  const files = await listDriveBackupFiles();
  if (files.length === 0) {
    cachedDriveFileId = null;
    return null;
  }
  if (cachedDriveFileId) {
    const match = files.find((f) => f.fileId === cachedDriveFileId);
    if (match) return match;
  }
  cachedDriveFileId = files[0].fileId;
  return files[0];
}

function buildMultipartBody(
  metadata: Record<string, any>,
  jsonContent: string
): { body: string; boundary: string } {
  const boundary = '-------TradingAnalyticsDriveBoundary' + Math.random().toString(36).slice(2);
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const body =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    jsonContent +
    closeDelimiter;

  return { body, boundary };
}

/**
 * Load the application's primary data file from Google Drive.
 * If multiple backup files with the same name exist (e.g. a fresh install created a newer empty shell),
 * automatically prefers the newest valid backup containing real user data (journal/portfolio/favorites).
 * Returns { payload: null, fileInfo: null } for first-time users with no existing file.
 */
export async function loadFromGoogleDrive(defaultShortcuts?: string[]): Promise<{
  payload: DriveBackupPayload | null;
  fileInfo: DriveBackupFileInfo | null;
}> {
  const files = await listDriveBackupFiles();
  if (files.length === 0) {
    cachedDriveFileId = null;
    return { payload: null, fileInfo: null };
  }

  const userId = auth.currentUser?.uid || 'gdrive';
  let firstValid: { payload: DriveBackupPayload; fileInfo: DriveBackupFileInfo } | null = null;

  for (const candidate of files) {
    const res = await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(candidate.fileId)}?alt=media`
    );
    if (res.status === 404) {
      continue;
    }
    if (!res.ok) {
      if (files.length === 1) {
        throw new Error(`Impossible de charger les données depuis Google Drive (${res.status}).`);
      }
      continue;
    }

    let parsed: any;
    try {
      parsed = await res.json();
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.data) {
      continue;
    }

    const payload: DriveBackupPayload = {
      ...(parsed as DriveBackupPayload),
      data: normalizeUserSavedData(userId, parsed.data),
    };

    if (!firstValid) {
      firstValid = { payload, fileInfo: candidate };
    }

    // Return immediately if this candidate has real user data
    if (hasMeaningfulWorkspaceData(payload.data, defaultShortcuts)) {
      cachedDriveFileId = candidate.fileId;
      return { payload, fileInfo: candidate };
    }
  }

  if (firstValid) {
    cachedDriveFileId = firstValid.fileInfo.fileId;
    return firstValid;
  }

  cachedDriveFileId = null;
  return { payload: null, fileInfo: null };
}

/**
 * Save/update the complete application database JSON (journal, trades, deletions, full-res photos,
 * portfolio, favorites, custom assets, preferences, selections, filters, tax checklists) in Google Drive.
 */
export async function backupToGoogleDrive(
  data: UserSavedData,
  userEmail?: string | null
): Promise<{ fileInfo: DriveBackupFileInfo; payload: DriveBackupPayload }> {
  const backedUpAt = new Date().toISOString();
  const userId = data.userId || auth.currentUser?.uid || 'gdrive';
  const normalizedData = normalizeUserSavedData(userId, {
    ...data,
    userId,
    updatedAt: backedUpAt,
    createdAt: data.createdAt || backedUpAt,
  });
  const counts = computeBackupCounts(normalizedData);

  const payload: DriveBackupPayload = {
    version: 2,
    app: 'TradingAnalytics',
    backedUpAt,
    userEmail: userEmail || auth.currentUser?.email || null,
    counts,
    data: normalizedData,
  };

  const jsonContent = JSON.stringify(payload);
  let targetFileId = cachedDriveFileId;

  if (!targetFileId) {
    const existing = await getDriveBackupInfo();
    targetFileId = existing?.fileId || null;
  }

  let response: Response;
  if (targetFileId) {
    const { body, boundary } = buildMultipartBody(
      {
        name: BACKUP_FILE_NAME,
        mimeType: 'application/json',
        description: `TradingAnalytics Google Drive Database (${backedUpAt})`,
      },
      jsonContent
    );
    response = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        targetFileId
      )}?uploadType=multipart&fields=id,name,modifiedTime,size`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': `multipart/related; boundary="${boundary}"` },
        body,
      }
    );

    // If the file was deleted externally in Drive, recreate it cleanly
    if (response.status === 404) {
      cachedDriveFileId = null;
      targetFileId = null;
    }
  }

  if (!targetFileId) {
    const folderId = await findOrCreateBackupFolder();
    const { body, boundary } = buildMultipartBody(
      {
        name: BACKUP_FILE_NAME,
        mimeType: 'application/json',
        parents: [folderId],
        description: `TradingAnalytics Google Drive Database (${backedUpAt})`,
      },
      jsonContent
    );
    response = await driveFetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary="${boundary}"` },
        body,
      }
    );
  }

  if (!response!.ok) {
    const errText = await response!.text().catch(() => '');
    throw new Error(
      `Échec de sauvegarde Google Drive (${response!.status})${errText ? ` : ${errText.slice(0, 120)}` : ''}`
    );
  }

  const savedFile = await response!.json();
  cachedDriveFileId = savedFile.id;

  const fileInfo: DriveBackupFileInfo = {
    fileId: savedFile.id,
    name: savedFile.name || BACKUP_FILE_NAME,
    modifiedTime: savedFile.modifiedTime || backedUpAt,
    sizeBytes: savedFile.size ? Number(savedFile.size) : jsonContent.length,
  };

  return { fileInfo, payload };
}

/**
 * Download and parse the saved database snapshot from Google Drive.
 */
export async function restoreFromGoogleDrive(): Promise<DriveBackupPayload> {
  const { payload } = await loadFromGoogleDrive();
  if (!payload) {
    throw new Error('Aucun fichier de données TradingAnalytics trouvé dans votre Google Drive.');
  }
  return payload;
}

/**
 * Permanently delete the data file from Google Drive (must only be called after explicit user confirmation).
 */
export async function deleteDriveBackupFile(fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 204 && res.status !== 404) {
    throw new Error(`Impossible de supprimer le fichier Google Drive (${res.status}).`);
  }
  cachedDriveFileId = null;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export { BACKUP_FILE_NAME, BACKUP_FOLDER_NAME };
