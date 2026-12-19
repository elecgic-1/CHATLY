const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  ipcMain,
  nativeImage,
  session,
  shell,
} = require('electron');
const fs = require('fs');
const path = require('path');

const APP_TITLE = 'Chatly';
const APP_ICON_PATH = path.join(__dirname, 'build', 'icon.png');
const TRAY_ICON_PATH = path.join(__dirname, 'build', 'tray.png');
const DEFAULT_CONFIG_PATH = path.join(__dirname, 'config.json');

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);
const ALLOWED_PERMISSION_SET = new Set([
  'media',
  'mediaKeySystem',
  'display-capture',
  'notifications',
  'clipboard-sanitized-write',
  'fullscreen',
]);
const OAUTH_HOST_SUFFIXES = [
  'accounts.google.com',
  'firebaseapp.com',
  'web.app',
  'googleapis.com',
];

let mainWindow = null;
let tray = null;
let isQuitting = false;
let unreadCount = 0;

function getUserSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function getWindowStatePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function readJsonFile(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8');
  } catch {
    // ignore persistence errors on read-only environments
  }
}

function normalizeAppUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let candidate = raw.trim();
  if (!candidate) return '';
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    // Keep clean origin + optional path without trailing slash
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function getConfiguredAppUrl() {
  const envUrl = normalizeAppUrl(process.env.CHATLY_APP_URL);
  if (envUrl) return envUrl;

  const userSettings = readJsonFile(getUserSettingsPath(), {});
  const savedUrl = normalizeAppUrl(userSettings.appUrl);
  if (savedUrl) return savedUrl;

  const bundledConfig = readJsonFile(DEFAULT_CONFIG_PATH, {});
  return normalizeAppUrl(bundledConfig.appUrl);
}

function saveConfiguredAppUrl(url) {
  const normalized = normalizeAppUrl(url);
  if (!normalized) {
    throw new Error('Vui lòng nhập địa chỉ https:// hợp lệ (ví dụ: https://chatly.onrender.com).');
  }
  const current = readJsonFile(getUserSettingsPath(), {});
  writeJsonFile(getUserSettingsPath(), { ...current, appUrl: normalized });
  return normalized;
}

function isTrustedAppOrigin(targetUrl) {
  const configured = getConfiguredAppUrl();
  if (!configured || !targetUrl) return false;
  try {
    return new URL(targetUrl).origin === new URL(configured).origin;
  } catch {
    return false;
  }
}

function isOAuthPopupUrl(targetUrl) {
  try {
    const host = new URL(targetUrl).hostname.toLowerCase();
    return OAUTH_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function safeOpenExternal(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      shell.openExternal(parsed.href);
    }
  } catch {
    // ignore malformed URLs
  }
}

function loadWindowState() {
  const defaults = { width: 1280, height: 820, isMaximized: false };
  const state = readJsonFile(getWindowStatePath(), defaults);
  return {
    width: Number.isFinite(state.width) && state.width >= 800 ? state.width : defaults.width,
    height: Number.isFinite(state.height) && state.height >= 560 ? state.height : defaults.height,
    x: Number.isFinite(state.x) ? state.x : undefined,
    y: Number.isFinite(state.y) ? state.y : undefined,
    isMaximized: Boolean(state.isMaximized),
  };
}

function persistWindowState(win) {
  if (!win || win.isDestroyed()) return;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  writeJsonFile(getWindowStatePath(), { ...bounds, isMaximized });
}

function getAutoStartEnabled() {
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
}

function setAutoStartEnabled(enabled) {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  } catch {
    // unsupported on some Linux desktop environments
  }
  updateTrayMenu();
  return getAutoStartEnabled();
}

function loadLocalPage(fileName, query) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const filePath = path.join(__dirname, fileName);
  mainWindow.loadFile(filePath, query ? { query } : undefined);
}

function loadTargetApp() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const appUrl = getConfiguredAppUrl();
  if (!appUrl) {
    loadLocalPage('setup.html');
    return;
  }
  mainWindow.loadURL(appUrl).catch(() => {
    loadLocalPage('offline.html', { url: appUrl });
  });
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
  mainWindow.flashFrame(false);
}

function updateUnreadIndicator(count) {
  unreadCount = Math.max(0, Math.floor(Number(count) || 0));
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setBadge(unreadCount > 0 ? String(unreadCount) : '');
  }
  if (tray) {
    tray.setToolTip(
      unreadCount > 0 ? `${APP_TITLE} (${unreadCount} tin chưa đọc)` : APP_TITLE
    );
  }
  if (mainWindow && !mainWindow.isDestroyed() && unreadCount > 0 && !mainWindow.isFocused()) {
    mainWindow.flashFrame(true);
  }
}

function updateTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Mở Chatly',
      click: () => showAndFocusWindow(),
    },
    {
      label: 'Tải lại',
      click: () => {
        showAndFocusWindow();
        loadTargetApp();
      },
    },
    { type: 'separator' },
    {
      label: 'Khởi động cùng máy tính',
      type: 'checkbox',
      checked: getAutoStartEnabled(),
      click: (item) => setAutoStartEnabled(item.checked),
    },
    {
      label: 'Đổi địa chỉ máy chủ...',
      click: () => {
        showAndFocusWindow();
        loadLocalPage('setup.html');
      },
    },
    { type: 'separator' },
    {
      label: 'Thoát hoàn toàn',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  if (tray) return;
  const iconFile = fs.existsSync(TRAY_ICON_PATH) ? TRAY_ICON_PATH : APP_ICON_PATH;
  const icon = fs.existsSync(iconFile)
    ? nativeImage.createFromPath(iconFile)
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip(APP_TITLE);
  tray.on('click', () => showAndFocusWindow());
  tray.on('double-click', () => showAndFocusWindow());
  updateTrayMenu();
}

function setupPermissions() {
  const defaultSession = session.defaultSession;

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestUrl = details?.requestingUrl || webContents.getURL();
    if (ALLOWED_PERMISSION_SET.has(permission) && isTrustedAppOrigin(requestUrl)) {
      callback(true);
      return;
    }
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    if (
      ALLOWED_PERMISSION_SET.has(permission) &&
      (isTrustedAppOrigin(requestingOrigin) || isTrustedAppOrigin(webContents?.getURL()))
    ) {
      return true;
    }
    return false;
  });
}

function setupIpc() {
  ipcMain.handle('chatly:get-app-url', () => getConfiguredAppUrl());
  ipcMain.handle('chatly:save-app-url', (_event, url) => {
    const saved = saveConfiguredAppUrl(url);
    loadTargetApp();
    return saved;
  });
  ipcMain.handle('chatly:retry-connection', () => loadTargetApp());
  ipcMain.handle('chatly:open-server-setup', () => loadLocalPage('setup.html'));
  ipcMain.handle('chatly:reload', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });
  ipcMain.on('chatly:set-unread', (_event, count) => updateUnreadIndicator(count));
  ipcMain.handle('chatly:get-auto-start', () => getAutoStartEnabled());
  ipcMain.handle('chatly:set-auto-start', (_event, enabled) => setAutoStartEnabled(enabled));
}

function createMainWindow() {
  const state = loadWindowState();
  const icon = fs.existsSync(APP_ICON_PATH) ? nativeImage.createFromPath(APP_ICON_PATH) : undefined;

  mainWindow = new BrowserWindow({
    title: APP_TITLE,
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 820,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#111110',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Hide to System Tray on close (Zalo PC behavior) unless explicitly quitting
  mainWindow.on('close', (event) => {
    persistWindowState(mainWindow);
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('resize', () => persistWindowState(mainWindow));
  mainWindow.on('move', () => persistWindowState(mainWindow));
  mainWindow.on('focus', () => mainWindow.flashFrame(false));

  // Parse unread count from page title like "(3) Chatly"
  mainWindow.on('page-title-updated', (_event, title) => {
    const match = title.match(/\((\d+)\)/);
    if (match) {
      updateUnreadIndicator(parseInt(match[1], 10));
    } else if (unreadCount > 0) {
      updateUnreadIndicator(0);
    }
  });

  // Handle network errors cleanly (e.g., Render sleeping or offline)
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDesc, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    // Ignore aborted navigations (-3)
    if (errorCode === -3) return;
    if (validatedURL && !validatedURL.startsWith('file://')) {
      loadLocalPage('offline.html', { url: validatedURL, reason: errorDesc || '' });
    }
  });

  // Allow OAuth popups (Google Sign-In); open all other external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedAppOrigin(url) || isOAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          width: 520,
          height: 680,
          parent: mainWindow,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    safeOpenExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (
      url.startsWith('file://') ||
      isTrustedAppOrigin(url) ||
      isOAuthPopupUrl(url)
    ) {
      return;
    }
    event.preventDefault();
    safeOpenExternal(url);
  });

  // Clean application menu
  Menu.setApplicationMenu(null);

  loadTargetApp();
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => showAndFocusWindow());

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.chatly.desktop');
    }
    setupPermissions();
    setupIpc();
    createTray();
    createMainWindow();

    app.on('activate', () => showAndFocusWindow());
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('window-all-closed', () => {
    // Keep app running in tray on Windows/Linux too until user explicitly quits
    if (isQuitting) {
      app.quit();
    }
  });
}
