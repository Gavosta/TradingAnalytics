import {
  auth,
  driveGoogleProvider,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from './firebase';
import { UserSavedData } from './userPersistence';

export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
const BACKUP_FOLDER_NAME = 'TradingAnalytics Backups';
const BACKUP_FILE_NAME = 'tradinganalytics-backup.json';

const PREFS_KEY = 'trading_app_gdrive_prefs_v1';

// In-memory OAuth access token cache ONLY (never stored in localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveFileId: string | null = null;
let cachedFolderId: string | null = null;
let isAuthorizingDrive = false;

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

export interface DriveLocalPreferences {
  autoBackupEnabled: boolean;
  lastBackupAt?: string;
  lastBackupEmail?: string;
  lastFileId?: string;
  lastCounts?: DriveBackupCounts;
}

export class DriveAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'DriveAuthError';
    this.status = status;
  }
}

export function loadDrivePreferences(): DriveLocalPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        autoBackupEnabled: parsed.autoBackupEnabled !== false,
        lastBackupAt: typeof parsed.lastBackupAt === 'string' ? parsed.lastBackupAt : undefined,
        lastBackupEmail: typeof parsed.lastBackupEmail === 'string' ? parsed.lastBackupEmail : undefined,
        lastFileId: typeof parsed.lastFileId === 'string' ? parsed.lastFileId : undefined,
        lastCounts: parsed.lastCounts,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { autoBackupEnabled: true };
}

export function saveDrivePreferences(prefs: DriveLocalPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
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

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function isDriveConnected(): boolean {
  return Boolean(cachedDriveAccessToken);
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveFileId = null;
  cachedFolderId = null;
}

/**
 * Listen to Firebase Auth state changes and clear the in-memory Drive token when signed out.
 */
export function initDriveAuthListener(onCleared?: () => void): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user && !isAuthorizingDrive) {
      clearDriveAccessToken();
      if (onCleared) onCleared();
    }
  });
}

/**
 * Trigger Google Sign-In popup requesting Google Drive `drive.file` access.
 * Must be called from a direct user click/interaction.
 */
export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  try {
    isAuthorizingDrive = true;
    const result = await signInWithPopup(auth, driveGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Impossible de récupérer le jeton d’accès Google Drive.');
    }
    cachedDriveAccessToken = credential.accessToken;
    cachedDriveFileId = null;
    cachedFolderId = null;

    const currentPrefs = loadDrivePreferences();
    saveDrivePreferences({
      ...currentPrefs,
      autoBackupEnabled: currentPrefs.autoBackupEnabled !== false,
      lastBackupEmail: result.user.email || currentPrefs.lastBackupEmail,
    });

    return { user: result.user, accessToken: cachedDriveAccessToken };
  } finally {
    isAuthorizingDrive = false;
  }
}

async function driveFetch(url: string, options: RequestInit = {}): Promise<Response> {
  if (!cachedDriveAccessToken) {
    throw new DriveAuthError('Session Google Drive non connectée. Veuillez vous connecter.', 401);
  }
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${cachedDriveAccessToken}`);
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) {
      clearDriveAccessToken();
      throw new DriveAuthError(
        'Votre session Google Drive a expiré. Veuillez vous reconnecter avec Google.',
        401
      );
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
    throw new Error(`Impossible de créer le dossier de sauvegarde Google Drive (${createRes.status}).`);
  }
  const created = await createRes.json();
  cachedFolderId = created.id;
  return cachedFolderId!;
}

export async function getDriveBackupInfo(): Promise<DriveBackupFileInfo | null> {
  if (!cachedDriveAccessToken) return null;

  const q = encodeURIComponent(
    `name = '${BACKUP_FILE_NAME}' and trashed = false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc&pageSize=5&spaces=drive`
  );
  if (!res.ok) {
    throw new Error(`Erreur Google Drive (${res.status}) lors de la lecture du statut.`);
  }
  const json = await res.json();
  if (Array.isArray(json?.files) && json.files.length > 0) {
    const file = json.files[0];
    cachedDriveFileId = file.id;
    return {
      fileId: file.id,
      name: file.name,
      modifiedTime: file.modifiedTime,
      sizeBytes: file.size ? Number(file.size) : undefined,
    };
  }
  cachedDriveFileId = null;
  return null;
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
 * Save/update the complete app snapshot (journal, trades, deletions, photos, portfolio,
 * favorites, custom assets, preferences, selections, filters, tax checklists) to Google Drive.
 */
export async function backupToGoogleDrive(
  data: UserSavedData,
  userEmail?: string | null
): Promise<{ fileInfo: DriveBackupFileInfo; payload: DriveBackupPayload }> {
  const backedUpAt = new Date().toISOString();
  const counts = computeBackupCounts(data);

  const payload: DriveBackupPayload = {
    version: 1,
    app: 'TradingAnalytics',
    backedUpAt,
    userEmail: userEmail || auth.currentUser?.email || null,
    counts,
    data,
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
        description: `TradingAnalytics auto-backup (${backedUpAt})`,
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
        description: `TradingAnalytics backup (${backedUpAt})`,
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

  const currentPrefs = loadDrivePreferences();
  saveDrivePreferences({
    ...currentPrefs,
    lastBackupAt: backedUpAt,
    lastBackupEmail: payload.userEmail || currentPrefs.lastBackupEmail,
    lastFileId: fileInfo.fileId,
    lastCounts: counts,
  });

  return { fileInfo, payload };
}

/**
 * Download and parse the saved backup snapshot from Google Drive.
 */
export async function restoreFromGoogleDrive(): Promise<DriveBackupPayload> {
  const existing = await getDriveBackupInfo();
  if (!existing) {
    throw new Error('Aucune sauvegarde TradingAnalytics trouvée dans votre Google Drive.');
  }

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.fileId)}?alt=media`
  );
  if (!res.ok) {
    throw new Error(`Impossible de télécharger la sauvegarde Google Drive (${res.status}).`);
  }

  const parsed = await res.json();
  if (!parsed || typeof parsed !== 'object' || !parsed.data) {
    throw new Error('Le fichier de sauvegarde Google Drive est invalide ou corrompu.');
  }

  return parsed as DriveBackupPayload;
}

/**
 * Permanently delete the backup file from Google Drive (must only be called after explicit user confirmation).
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
  const currentPrefs = loadDrivePreferences();
  saveDrivePreferences({
    ...currentPrefs,
    lastBackupAt: undefined,
    lastFileId: undefined,
    lastCounts: undefined,
  });
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export { BACKUP_FILE_NAME, BACKUP_FOLDER_NAME };
