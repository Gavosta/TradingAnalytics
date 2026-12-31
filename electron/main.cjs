const { app, BrowserWindow, ipcMain, shell, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');

const PREFERRED_PORTS = [43120, 43121, 43122, 43123, 43124, 43125];
const ALLOWED_OAUTH_HOSTS = [
  'accounts.google.com',
  'apis.google.com',
  'firebaseapp.com',
  'googleapis.com',
  'googleusercontent.com',
];

let mainWindow = null;
let tray = null;
let isQuitting = false;
let serverStarted = false;
let activePort = 43120;
let autoUpdater = null;
let downloadedUpdateInfo = null;
let updateCheckPromise = null;
let desktopSettings = {
  launchAtStartup: false,
  minimizeToTrayOnClose: false,
};

function getDesktopSettingsPath() {
  return path.join(app.getPath('userData'), 'desktop-settings.json');
}

function loadDesktopSettings() {
  try {
    const filePath = getDesktopSettingsPath();
    if (!fs.existsSync(filePath)) return desktopSettings;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    desktopSettings = {
      launchAtStartup: Boolean(raw?.launchAtStartup),
      minimizeToTrayOnClose: Boolean(raw?.minimizeToTrayOnClose),
    };
  } catch (err) {
    console.warn('Could not load desktop-settings.json:', err?.message || err);
  }
  return desktopSettings;
}

function saveDesktopSettings() {
  try {
    const filePath = getDesktopSettingsPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(desktopSettings, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not save desktop-settings.json:', err?.message || err);
  }
}

function applyLaunchAtStartupSetting(enabled) {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return;
  if (!app.isPackaged) return;
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
    });
  } catch (err) {
    console.warn('setLoginItemSettings failed:', err?.message || err);
  }
}

function restoreMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Ouvrir TradingAnalytics',
      click: () => restoreMainWindow(),
    },
    { type: 'separator' },
    {
      label: 'Lancer au démarrage de Windows',
      type: 'checkbox',
      checked: desktopSettings.launchAtStartup,
      click: (item) => {
        desktopSettings.launchAtStartup = Boolean(item.checked);
        saveDesktopSettings();
        applyLaunchAtStartupSetting(desktopSettings.launchAtStartup);
        updateTrayMenu();
      },
    },
    {
      label: 'Réduire dans la zone de notification à la fermeture',
      type: 'checkbox',
      checked: desktopSettings.minimizeToTrayOnClose,
      click: (item) => {
        desktopSettings.minimizeToTrayOnClose = Boolean(item.checked);
        saveDesktopSettings();
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Quitter',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function resolveAppIconPath() {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(__dirname, 'build', 'icon.ico'),
          path.join(__dirname, 'web', 'favicon.ico'),
          path.join(__dirname, 'build', 'icon.png'),
          path.join(__dirname, 'web', 'pwa-512x512.png'),
        ]
      : [
          path.join(__dirname, 'build', 'icon.png'),
          path.join(__dirname, 'web', 'pwa-512x512.png'),
          path.join(__dirname, 'build', 'icon.ico'),
          path.join(__dirname, 'web', 'favicon.ico'),
        ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        return { iconPath: candidate, image: img };
      }
    }
  }
  return { iconPath: undefined, image: nativeImage.createEmpty() };
}

function ensureTray() {
  if (tray) {
    updateTrayMenu();
    return true;
  }
  try {
    const { iconPath, image: rawIcon } = resolveAppIconPath();
    if (rawIcon.isEmpty()) {
      console.warn('Could not locate a valid tray icon file.');
      return false;
    }
    const trayIcon =
      iconPath && iconPath.toLowerCase().endsWith('.ico')
        ? rawIcon
        : rawIcon.resize({ width: 16, height: 16 });
    tray = new Tray(trayIcon);
    tray.setToolTip('TradingAnalytics');
    tray.on('click', () => restoreMainWindow());
    tray.on('double-click', () => restoreMainWindow());
    updateTrayMenu();
    return true;
  } catch (err) {
    console.warn('Could not create system tray:', err?.message || err);
    tray = null;
    return false;
  }
}

function destroyTray() {
  if (tray) {
    try {
      tray.destroy();
    } catch {
      // ignore
    }
    tray = null;
  }
}

function updateDesktopSettings(partial) {
  if (partial && typeof partial === 'object') {
    if (typeof partial.launchAtStartup === 'boolean') {
      desktopSettings.launchAtStartup = partial.launchAtStartup;
      applyLaunchAtStartupSetting(desktopSettings.launchAtStartup);
    }
    if (typeof partial.minimizeToTrayOnClose === 'boolean') {
      desktopSettings.minimizeToTrayOnClose = partial.minimizeToTrayOnClose;
      if (desktopSettings.minimizeToTrayOnClose) {
        ensureTray();
      } else {
        destroyTray();
      }
    }
    saveDesktopSettings();
  }
  return {
    ...desktopSettings,
    isPackaged: app.isPackaged,
  };
}

// Single-instance lock so updates and relaunches stay clean
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    restoreMainWindow();
  });
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = net
      .createServer()
      .once('error', () => resolve(false))
      .once('listening', () => tester.close(() => resolve(true)))
      .listen(port, '127.0.0.1');
  });
}

async function pickStablePort() {
  const primaryPort = PREFERRED_PORTS[0];
  // Wait up to ~5s for the primary port after an update relaunch so the Chromium origin
  // (http://localhost:43120) — and therefore Firebase Auth, localStorage & IndexedDB — never changes.
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await isPortAvailable(primaryPort)) return primaryPort;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  for (const port of PREFERRED_PORTS.slice(1)) {
    if (await isPortAvailable(port)) return port;
  }
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 43120;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

function waitForServerReady(port, timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const probe = () => {
      const req = http.get(
        { host: '127.0.0.1', port, path: '/', timeout: 2000 },
        (res) => {
          res.resume();
          resolve();
        }
      );
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error('Le serveur local TradingAnalytics n’a pas démarré à temps.'));
        } else {
          setTimeout(probe, 180);
        }
      });
      req.on('timeout', () => {
        req.destroy();
      });
    };
    probe();
  });
}

async function startEmbeddedServer() {
  if (serverStarted) return activePort;

  activePort = await pickStablePort();
  process.env.NODE_ENV = 'production';
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(activePort);
  process.env.DIST_PATH = path.join(__dirname, 'web');

  // Ensure Electron uses userData directory for any writable paths
  try {
    process.chdir(app.getPath('userData'));
  } catch {
    // ignore
  }

  require(path.join(__dirname, 'server', 'server.cjs'));
  serverStarted = true;
  await waitForServerReady(activePort);
  return activePort;
}

function isAllowedOAuthUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_OAUTH_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  try {
    const updaterPkg = require('electron-updater');
    autoUpdater = updaterPkg.autoUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;

    autoUpdater.on('download-progress', (progress) => {
      sendToRenderer('updater:progress', {
        percent: Math.min(100, Math.max(0, Math.round(Number(progress?.percent) || 0))),
        transferred: Number(progress?.transferred) || 0,
        total: Number(progress?.total) || 0,
        bytesPerSecond: Number(progress?.bytesPerSecond) || 0,
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      downloadedUpdateInfo = info || { version: '' };
      sendToRenderer('updater:downloaded', {
        version: info?.version || '',
        releaseName: info?.releaseName || '',
      });
    });

    autoUpdater.on('error', (err) => {
      sendToRenderer('updater:error', {
        message: err?.message || 'Erreur lors de la mise à jour Windows.',
      });
    });
  } catch (err) {
    console.warn('electron-updater unavailable:', err?.message || err);
  }
}

function normalizeReleaseNotes(notes) {
  if (!notes) return null;
  if (typeof notes === 'string') return notes.replace(/<[^>]+>/g, '').trim();
  if (Array.isArray(notes)) {
    return notes
      .map((entry) => (entry && typeof entry.note === 'string' ? entry.note.replace(/<[^>]+>/g, '').trim() : ''))
      .filter(Boolean)
      .join('\n');
  }
  return null;
}

function registerIpcHandlers() {
  ipcMain.handle('desktop:getInfo', () => ({
    isElectron: true,
    platform: process.platform,
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    port: activePort,
  }));

  ipcMain.handle('desktop:getSettings', () => ({
    ...desktopSettings,
    isPackaged: app.isPackaged,
  }));

  ipcMain.handle('desktop:setSettings', (_event, partial) => {
    return updateDesktopSettings(partial);
  });

  ipcMain.handle('app:openExternal', async (_event, rawUrl) => {
    if (typeof rawUrl === 'string' && isSafeExternalUrl(rawUrl)) {
      await shell.openExternal(rawUrl);
      return true;
    }
    return false;
  });

  ipcMain.handle('updater:check', async () => {
    const currentVersion = app.getVersion();
    if (!app.isPackaged || !autoUpdater) {
      return {
        ok: true,
        supported: false,
        currentVersion,
        updateAvailable: false,
        downloaded: false,
      };
    }

    try {
      if (!updateCheckPromise) {
        updateCheckPromise = autoUpdater.checkForUpdates().finally(() => {
          updateCheckPromise = null;
        });
      }
      const result = await updateCheckPromise;
      const latestVersion = result?.updateInfo?.version || null;
      const isNewer = Boolean(result?.isUpdateAvailable && latestVersion);
      return {
        ok: true,
        supported: true,
        currentVersion,
        latestVersion,
        updateAvailable: isNewer,
        downloaded: Boolean(downloadedUpdateInfo && downloadedUpdateInfo.version === latestVersion),
        releaseDate: result?.updateInfo?.releaseDate || null,
        releaseNotes: normalizeReleaseNotes(result?.updateInfo?.releaseNotes),
      };
    } catch (err) {
      return {
        ok: false,
        supported: true,
        currentVersion,
        updateAvailable: false,
        downloaded: false,
        error: err?.message || 'Impossible de vérifier les mises à jour GitHub.',
      };
    }
  });

  ipcMain.handle('updater:download', async () => {
    if (!app.isPackaged || !autoUpdater) {
      throw new Error("La mise à jour automatique est disponible uniquement dans l'application Windows installée.");
    }
    await autoUpdater.downloadUpdate();
    return { status: 'downloaded' };
  });

  ipcMain.handle('updater:install', () => {
    if (!app.isPackaged || !autoUpdater) {
      return false;
    }
    // Installs silently over the current version without uninstalling or deleting user data
    isQuitting = true;
    setImmediate(() => {
      autoUpdater.quitAndInstall(false, true);
    });
    return true;
  });
}

async function createMainWindow(port) {
  const { iconPath, image: appIconImage } = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#030712',
    title: 'TradingAnalytics',
    autoHideMenuBar: true,
    icon: !appIconImage.isEmpty() ? appIconImage : iconPath,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  if (process.platform === 'win32' && !appIconImage.isEmpty()) {
    mainWindow.setIcon(appIconImage);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  // Handle Google / Firebase OAuth popups in-app with persistent session, external links in browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedOAuthUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          backgroundColor: '#0f172a',
          icon: !appIconImage.isEmpty() ? appIconImage : iconPath,
          parent: mainWindow,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && desktopSettings.minimizeToTrayOnClose) {
      event.preventDefault();
      if (ensureTray()) {
        mainWindow.hide();
      } else {
        mainWindow.minimize();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`http://localhost:${port}`);
}

app.on('before-quit', () => {
  isQuitting = true;
});

app.whenReady().then(async () => {
  app.setAppUserModelId('com.tradinganalytics.wealthhub');
  loadDesktopSettings();
  applyLaunchAtStartupSetting(desktopSettings.launchAtStartup);
  if (desktopSettings.minimizeToTrayOnClose) {
    ensureTray();
  }
  registerIpcHandlers();
  setupAutoUpdater();

  try {
    const port = await startEmbeddedServer();
    await createMainWindow(port);
  } catch (err) {
    console.error('Failed to start TradingAnalytics desktop:', err);
    app.quit();
  }

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow(activePort);
    } else {
      restoreMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && (!desktopSettings.minimizeToTrayOnClose || isQuitting)) {
    app.quit();
  }
});
