const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  clipboard,
  desktopCapturer,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  session,
  shell,
} = require('electron');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const APP_TITLE = 'Chatly';
const DEFAULT_APP_URL = 'https://chatly.devs.li';
const PROTOCOL_SCHEME = 'chatly';
const OAUTH_LOOPBACK_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_AUTH_BODY_BYTES = 32 * 1024;
const MIN_ZOOM_FACTOR = 0.5;
const MAX_ZOOM_FACTOR = 2.0;
const ZOOM_STEP = 0.1;
const APP_ICON_PATH = path.join(__dirname, 'icons', 'icon.png');
const APP_ICON_ICO_PATH = path.join(__dirname, 'icons', 'icon.ico');
const TRAY_ICON_PATH = path.join(__dirname, 'icons', 'tray.png');
const DEFAULT_CONFIG_PATH = path.join(__dirname, 'config.json');
const BUILD_INFO_PATH = path.join(__dirname, 'build-info.json');

const TRAY_STRINGS = {
  en: {
    open: 'Open Chatly',
    reload: 'Reload',
    zoomIn: 'Zoom In (Ctrl +)',
    zoomOut: 'Zoom Out (Ctrl -)',
    zoomReset: 'Actual Size (Ctrl 0)',
    fullscreen: 'Full Screen (F11)',
    screenshot: 'Capture Screen (Ctrl+Alt+A)',
    language: 'Language',
    english: 'English',
    vietnamese: 'Tiếng Việt',
    quit: 'Quit Chatly',
    unreadTooltip: (count) => `${APP_TITLE} (${count} unread)`,
  },
  vi: {
    open: 'Mở Chatly',
    reload: 'Tải lại',
    zoomIn: 'Phóng to (Ctrl +)',
    zoomOut: 'Thu nhỏ (Ctrl -)',
    zoomReset: 'Kích thước mặc định (Ctrl 0)',
    fullscreen: 'Toàn màn hình (F11)',
    screenshot: 'Chụp màn hình (Ctrl+Alt+A)',
    language: 'Ngôn ngữ',
    english: 'English',
    vietnamese: 'Tiếng Việt',
    quit: 'Thoát hoàn toàn',
    unreadTooltip: (count) => `${APP_TITLE} (${count} tin chưa đọc)`,
  },
};

const CONTEXT_MENU_STRINGS = {
  en: {
    addToDict: 'Add to dictionary',
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select all',
    copyImage: 'Copy image',
    saveImageAs: 'Save image as...',
    copyImageLink: 'Copy image link',
    openLink: 'Open link in browser',
    copyLink: 'Copy link',
    searchGoogle: (snippet) => `Search Google for "${snippet}"`,
  },
  vi: {
    addToDict: 'Thêm vào từ điển',
    undo: 'Hoàn tác',
    redo: 'Làm lại',
    cut: 'Cắt',
    copy: 'Sao chép',
    paste: 'Dán',
    selectAll: 'Chọn tất cả',
    copyImage: 'Sao chép ảnh',
    saveImageAs: 'Lưu ảnh...',
    copyImageLink: 'Sao chép link ảnh',
    openLink: 'Mở liên kết bằng trình duyệt',
    copyLink: 'Sao chép liên kết',
    searchGoogle: (snippet) => `Tìm "${snippet}" trên Google`,
  },
};

if (process.platform === 'win32') {
  app.setAppUserModelId('com.chatly.desktop');
}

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
let callWindow = null;
let allowCallWindowClose = false;
let callCloseFallbackTimer = null;
let tray = null;
let isQuitting = false;
let unreadCount = 0;
let activeAuthSession = null;
let pendingDisplaySource = null;
let activeUpdateDownload = null;
let downloadedUpdatePath = '';
const activeNotifications = new Map();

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

function getBuildInfo() {
  const raw = readJsonFile(BUILD_INFO_PATH, {});
  const buildCode =
    typeof raw.buildCode === 'string'
      ? raw.buildCode
          .trim()
          .replace(/\s+/g, '-')
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .slice(0, 64)
      : '';
  return {
    version: app.getVersion(),
    buildCode,
  };
}

function getConfiguredAppUrl() {
  const envUrl = normalizeAppUrl(process.env.CHATLY_APP_URL);
  if (envUrl) return envUrl;

  const bundledConfig = readJsonFile(DEFAULT_CONFIG_PATH, {});
  const bundledUrl = normalizeAppUrl(bundledConfig.appUrl);
  if (bundledUrl) return bundledUrl;

  return DEFAULT_APP_URL;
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

function isTrustedIpcSender(event) {
  try {
    const senderUrl = event?.sender?.getURL?.() || '';
    if (!senderUrl) return false;
    const parsed = new URL(senderUrl);
    return (
      isTrustedAppOrigin(senderUrl) ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    );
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

function clampZoomFactor(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1.0;
  return Math.round(Math.min(MAX_ZOOM_FACTOR, Math.max(MIN_ZOOM_FACTOR, num)) * 100) / 100;
}

function getSavedZoomFactor() {
  const settings = readJsonFile(getUserSettingsPath(), {});
  return clampZoomFactor(settings.zoomFactor ?? 1.0);
}

function getSavedAlwaysOnTop() {
  const settings = readJsonFile(getUserSettingsPath(), {});
  return Boolean(settings.alwaysOnTop);
}

function applyAlwaysOnTop(enabled) {
  const next = Boolean(enabled);
  const current = readJsonFile(getUserSettingsPath(), {});
  writeJsonFile(getUserSettingsPath(), { ...current, alwaysOnTop: next });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(next, 'floating');
    if (!mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('chatly:always-on-top-changed', next);
    }
  }
  return next;
}

function isSafeDownloadableMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function setupContextMenu(webContents) {
  if (!webContents || webContents.isDestroyed()) return;
  webContents.on('context-menu', (_event, params) => {
    if (webContents.isDestroyed()) return;
    const s = CONTEXT_MENU_STRINGS[getSavedLanguage()] || CONTEXT_MENU_STRINGS.en;
    const template = [];
    const pushSep = () => {
      if (template.length > 0 && template[template.length - 1].type !== 'separator') {
        template.push({ type: 'separator' });
      }
    };

    // Spellcheck suggestions inside editable inputs
    if (params.isEditable && params.misspelledWord) {
      const suggestions = Array.isArray(params.dictionarySuggestions)
        ? params.dictionarySuggestions.slice(0, 5)
        : [];
      for (const word of suggestions) {
        template.push({
          label: word,
          click: () => {
            if (!webContents.isDestroyed()) webContents.replaceMisspelling(word);
          },
        });
      }
      if (suggestions.length > 0) pushSep();
      template.push({
        label: s.addToDict,
        click: () => {
          if (!webContents.isDestroyed()) {
            webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord);
          }
        },
      });
      pushSep();
    }

    // Image actions
    if (params.mediaType === 'image' && params.srcURL) {
      template.push({
        label: s.copyImage,
        click: () => {
          if (!webContents.isDestroyed()) webContents.copyImageAt(params.x, params.y);
        },
      });
      if (isSafeDownloadableMediaUrl(params.srcURL)) {
        template.push({
          label: s.saveImageAs,
          click: () => {
            if (!webContents.isDestroyed()) webContents.downloadURL(params.srcURL);
          },
        });
      }
      if (!params.srcURL.startsWith('data:') && !params.srcURL.startsWith('blob:')) {
        template.push({
          label: s.copyImageLink,
          click: () => clipboard.writeText(params.srcURL),
        });
      }
      pushSep();
    }

    // Link actions
    if (params.linkURL) {
      try {
        const parsed = new URL(params.linkURL);
        if (ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
          template.push({
            label: s.openLink,
            click: () => safeOpenExternal(parsed.href),
          });
        }
      } catch {
        // ignore invalid link URL
      }
      template.push({
        label: s.copyLink,
        click: () => clipboard.writeText(params.linkURL),
      });
      pushSep();
    }

    // Editable text controls
    if (params.isEditable) {
      template.push(
        { label: s.undo, role: 'undo', enabled: Boolean(params.editFlags?.canUndo) },
        { label: s.redo, role: 'redo', enabled: Boolean(params.editFlags?.canRedo) },
        { type: 'separator' },
        { label: s.cut, role: 'cut', enabled: Boolean(params.editFlags?.canCut) },
        { label: s.copy, role: 'copy', enabled: Boolean(params.editFlags?.canCopy) },
        { label: s.paste, role: 'paste', enabled: Boolean(params.editFlags?.canPaste) },
        { type: 'separator' },
        { label: s.selectAll, role: 'selectAll', enabled: Boolean(params.editFlags?.canSelectAll) }
      );
    } else if (params.selectionText && params.selectionText.trim()) {
      const selected = params.selectionText.trim();
      const snippet = selected.length > 26 ? `${selected.slice(0, 26)}…` : selected;
      template.push(
        { label: s.copy, role: 'copy' },
        {
          label: s.searchGoogle(snippet),
          click: () =>
            safeOpenExternal(`https://www.google.com/search?q=${encodeURIComponent(selected)}`),
        }
      );
    }

    while (template.length > 0 && template[template.length - 1].type === 'separator') {
      template.pop();
    }
    if (template.length === 0) return;

    const menu = Menu.buildFromTemplate(template);
    const parentWin = BrowserWindow.fromWebContents(webContents) || mainWindow || undefined;
    menu.popup({ window: parentWin });
  });
}

function setupPowerMonitor() {
  if (!powerMonitor) return;
  const emitPowerState = (state, shouldLock) => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return;
    mainWindow.webContents.send('chatly:power-state', state);
    if (shouldLock) {
      mainWindow.webContents.send('chatly:quick-lock');
    }
  };
  powerMonitor.on('lock-screen', () => emitPowerState('locked', true));
  powerMonitor.on('suspend', () => emitPowerState('suspended', true));
  powerMonitor.on('unlock-screen', () => emitPowerState('unlocked', false));
  powerMonitor.on('resume', () => emitPowerState('resumed', false));
}

function normalizeLanguage(value) {
  return value === 'vi' ? 'vi' : 'en';
}

function getSavedLanguage() {
  const settings = readJsonFile(getUserSettingsPath(), {});
  return normalizeLanguage(settings.language);
}

function getOrCreateDeviceId() {
  const current = readJsonFile(getUserSettingsPath(), {});
  const existing = typeof current.deviceId === 'string' ? current.deviceId.trim() : '';
  if (/^sess_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const generated = `sess_app_${crypto.randomBytes(9).toString('hex')}`;
  writeJsonFile(getUserSettingsPath(), { ...current, deviceId: generated });
  return generated;
}

function applyLanguage(lang, notifyRenderer = false) {
  const next = normalizeLanguage(lang);
  const current = readJsonFile(getUserSettingsPath(), {});
  writeJsonFile(getUserSettingsPath(), { ...current, language: next });
  updateTrayMenu();
  updateUnreadIndicator(unreadCount);
  if (notifyRenderer && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('chatly:language-changed', next);
  }
  return next;
}

function applyZoomFactor(factor) {
  const next = clampZoomFactor(factor);
  const current = readJsonFile(getUserSettingsPath(), {});
  writeJsonFile(getUserSettingsPath(), { ...current, zoomFactor: next });
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setZoomFactor(next);
  }
  return next;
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
  if (!win || win.isDestroyed() || win.isFullScreen()) return;
  const isMaximized = win.isMaximized();
  const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
  writeJsonFile(getWindowStatePath(), { ...bounds, isMaximized });
}

function toggleFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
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
  mainWindow.loadURL(appUrl).catch(() => {
    loadLocalPage('offline.html', { url: appUrl, lang: getSavedLanguage() });
  });
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  if (process.platform === 'win32') {
    mainWindow.setAlwaysOnTop(true);
    mainWindow.focus();
    mainWindow.moveTop();
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setAlwaysOnTop(false);
      }
    }, 150);
  } else {
    mainWindow.focus();
  }
  mainWindow.flashFrame(false);
}

function updateUnreadIndicator(count) {
  unreadCount = Math.max(0, Math.floor(Number(count) || 0));
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setBadge(unreadCount > 0 ? String(unreadCount) : '');
  }
  if (tray) {
    const s = TRAY_STRINGS[getSavedLanguage()] || TRAY_STRINGS.en;
    tray.setToolTip(unreadCount > 0 ? s.unreadTooltip(unreadCount) : APP_TITLE);
  }
  if (mainWindow && !mainWindow.isDestroyed() && unreadCount > 0 && !mainWindow.isFocused()) {
    mainWindow.flashFrame(true);
  }
}

function updateTrayMenu() {
  if (!tray) return;
  const lang = getSavedLanguage();
  const s = TRAY_STRINGS[lang] || TRAY_STRINGS.en;
  const menu = Menu.buildFromTemplate([
    {
      label: s.open,
      click: () => showAndFocusWindow(),
    },
    {
      label: s.reload,
      click: () => {
        showAndFocusWindow();
        loadTargetApp();
      },
    },
    {
      label: s.zoomIn,
      click: () => {
        const cur = mainWindow && !mainWindow.isDestroyed()
          ? mainWindow.webContents.getZoomFactor()
          : getSavedZoomFactor();
        applyZoomFactor(cur + ZOOM_STEP);
      },
    },
    {
      label: s.zoomOut,
      click: () => {
        const cur = mainWindow && !mainWindow.isDestroyed()
          ? mainWindow.webContents.getZoomFactor()
          : getSavedZoomFactor();
        applyZoomFactor(cur - ZOOM_STEP);
      },
    },
    {
      label: s.zoomReset,
      click: () => applyZoomFactor(1.0),
    },
    {
      label: s.fullscreen,
      click: () => {
        showAndFocusWindow();
        toggleFullscreen();
      },
    },
    {
      label: s.screenshot,
      click: () => {
        void triggerGlobalScreenshot();
      },
    },
    { type: 'separator' },
    {
      label: s.language,
      submenu: [
        {
          label: s.english,
          type: 'radio',
          checked: lang === 'en',
          click: () => applyLanguage('en', true),
        },
        {
          label: s.vietnamese,
          type: 'radio',
          checked: lang === 'vi',
          click: () => applyLanguage('vi', true),
        },
      ],
    },
    { type: 'separator' },
    {
      label: s.quit,
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function findIconFile(fileName, devFallbackPath) {
  const candidates = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'icons', fileName));
  }
  candidates.push(devFallbackPath);
  if (devFallbackPath.includes('app.asar') && !devFallbackPath.includes('app.asar.unpacked')) {
    candidates.push(devFallbackPath.replace('app.asar', 'app.asar.unpacked'));
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getWindowIcon() {
  if (process.platform === 'win32') {
    const icoPath = findIconFile('icon.ico', APP_ICON_ICO_PATH);
    if (icoPath) {
      return icoPath;
    }
  }
  const pngPath = findIconFile('icon.png', APP_ICON_PATH);
  if (pngPath) {
    const png = nativeImage.createFromPath(pngPath);
    if (!png.isEmpty()) return png;
  }
  return undefined;
}

function createTray() {
  if (tray) return;
  let icon = nativeImage.createEmpty();
  const candidates =
    process.platform === 'win32'
      ? [
          findIconFile('tray.png', TRAY_ICON_PATH),
          findIconFile('icon.ico', APP_ICON_ICO_PATH),
          findIconFile('icon.png', APP_ICON_PATH),
        ]
      : [
          findIconFile('tray.png', TRAY_ICON_PATH),
          findIconFile('icon.png', APP_ICON_PATH),
        ];
  for (const file of candidates) {
    if (!file) continue;
    const loaded = nativeImage.createFromPath(file);
    if (!loaded.isEmpty()) {
      icon = loaded;
      break;
    }
  }

  tray = new Tray(icon);
  tray.setToolTip(APP_TITLE);
  tray.on('click', () => showAndFocusWindow());
  tray.on('double-click', () => showAndFocusWindow());
  updateTrayMenu();
}

function setupPermissions() {
  const defaultSession = session.defaultSession;

  defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const requestUrl = details?.requestingUrl || webContents?.getURL() || '';
    const allowed =
      ALLOWED_PERMISSION_SET.has(permission) ||
      permission === 'media' ||
      permission === 'camera' ||
      permission === 'microphone';
    if (allowed && (isTrustedAppOrigin(requestUrl) || isTrustedAppOrigin(webContents?.getURL()))) {
      callback(true);
      return;
    }
    callback(false);
  });

  defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    const allowed =
      ALLOWED_PERMISSION_SET.has(permission) ||
      permission === 'media' ||
      permission === 'camera' ||
      permission === 'microphone';
    if (
      allowed &&
      (isTrustedAppOrigin(requestingOrigin) || isTrustedAppOrigin(webContents?.getURL()))
    ) {
      return true;
    }
    return false;
  });

  if (typeof defaultSession.setDevicePermissionHandler === 'function') {
    defaultSession.setDevicePermissionHandler((details) =>
      isTrustedAppOrigin(details?.origin || '')
    );
  }

  if (typeof defaultSession.setDisplayMediaRequestHandler === 'function') {
    defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
      const requestUrl = request?.frame?.url || '';
      if (
        requestUrl &&
        !isTrustedAppOrigin(requestUrl) &&
        !requestUrl.startsWith('http://localhost') &&
        !requestUrl.startsWith('http://127.0.0.1')
      ) {
        callback({});
        return;
      }
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 320, height: 180 },
        });
        if (sources && sources.length > 0) {
          let chosen = null;
          if (pendingDisplaySource && pendingDisplaySource.expiresAt > Date.now()) {
            chosen = sources.find((s) => s.id === pendingDisplaySource.id) || null;
          }
          pendingDisplaySource = null;
          callback({ video: chosen || sources[0] });
          return;
        }
      } catch {
        // Fall through to deny cleanly
      }
      pendingDisplaySource = null;
      callback({});
    });
  }
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sendAuthResponse(res, statusCode, { ok, title, message }) {
  const accent = ok ? '#2563EB' : '#DC2626';
  const badge = ok ? '✓' : '!';
  const actionHtml = ok
    ? `<a class="btn" href="${PROTOCOL_SCHEME}://open">Return to Chatly</a>`
    : '';
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)} — Chatly</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#ECECE8;color:#141413;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
    .card{width:100%;max-width:420px;background:#fff;border:1px solid #DFDFDA;border-radius:20px;padding:32px 28px;text-align:center;box-shadow:0 8px 30px rgba(20,20,19,.06)}
    .icon{width:52px;height:52px;border-radius:16px;margin:0 auto 18px;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;color:#fff;background:${accent}}
    h1{margin:0 0 8px;font-size:22px;letter-spacing:-.02em}
    p{margin:0 0 22px;font-size:14px;line-height:1.55;color:#575652}
    .btn{display:inline-block;padding:10px 20px;border-radius:12px;background:#2563EB;color:#fff;text-decoration:none;font-size:14px;font-weight:600}
    .hint{margin:14px 0 0;font-size:12px;color:#85847E}
    @media (prefers-color-scheme:dark){
      body{background:#090908;color:#F5F4F0}
      .card{background:#141413;border-color:#242421}
      p{color:#B4B3AC}
      .hint{color:#7F7E77}
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${badge}</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    ${actionHtml}
    <div class="hint">You can safely close this browser tab.</div>
  </div>
</body>
</html>`;

  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  });
  res.end(html);
}

function cleanupAuthSession() {
  if (!activeAuthSession) return;
  const sessionToClose = activeAuthSession;
  activeAuthSession = null;
  if (sessionToClose.timer) {
    clearTimeout(sessionToClose.timer);
  }
  try {
    sessionToClose.server.close();
  } catch {
    // ignore close errors
  }
}

function emitGoogleAuthError(message) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('chatly:google-auth-error', { message });
  }
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startExternalGoogleAuth() {
  const appUrl = getConfiguredAppUrl();
  if (!appUrl) {
    throw new Error('Chatly server URL is not configured yet.');
  }
  const expectedOrigin = new URL(appUrl).origin;

  cleanupAuthSession();

  const state = crypto.randomBytes(24).toString('hex');

  const port = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      if (req.method !== 'POST' || reqPath !== '/auth/callback') {
        sendAuthResponse(res, 404, {
          ok: false,
          title: 'Invalid request',
          message: 'This sign-in callback endpoint only accepts Chatly sign-in responses.',
        });
        return;
      }

      const originHeader = req.headers.origin;
      // Browsers send Origin: "null" on cross-scheme HTTPS -> http://127.0.0.1 form POSTs.
      // Reject any other mismatched non-null origin; CSRF state (timingSafeEqual) remains mandatory.
      const isAllowedOrigin =
        !originHeader || originHeader === 'null' || originHeader === expectedOrigin;
      if (!isAllowedOrigin) {
        sendAuthResponse(res, 403, {
          ok: false,
          title: 'Sign-in blocked',
          message: 'The sign-in response came from an unexpected website origin.',
        });
        return;
      }

      const chunks = [];
      let totalBytes = 0;
      let aborted = false;

      req.on('data', (chunk) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_AUTH_BODY_BYTES) {
          aborted = true;
          sendAuthResponse(res, 413, {
            ok: false,
            title: 'Response too large',
            message: 'Sign-in payload exceeded the allowed size.',
          });
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (aborted) return;
        const rawBody = Buffer.concat(chunks).toString('utf8');
        const params = new URLSearchParams(rawBody);
        const incomingState = params.get('state') || '';

        if (!timingSafeHexEqual(incomingState, state)) {
          sendAuthResponse(res, 403, {
            ok: false,
            title: 'Verification failed',
            message: 'This sign-in session expired or did not match. Please try again from Chatly.',
          });
          return;
        }

        const authError = (params.get('error') || '').trim();
        const idToken = (params.get('idToken') || '').trim();
        const accessToken = (params.get('accessToken') || '').trim();

        if (authError || (!idToken && !accessToken)) {
          sendAuthResponse(res, 400, {
            ok: false,
            title: 'Sign-in not completed',
            message: authError || 'Google did not return a sign-in credential.',
          });
          emitGoogleAuthError(authError || 'Google sign-in was cancelled or incomplete.');
          cleanupAuthSession();
          return;
        }

        sendAuthResponse(res, 200, {
          ok: true,
          title: 'Signed in to Chatly',
          message: 'Your Google account is connected. Returning you to the Chatly desktop app.',
        });

        showAndFocusWindow();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('chatly:google-auth-result', {
            idToken: idToken || null,
            accessToken: accessToken || null,
          });
        }
        cleanupAuthSession();
      });

      req.on('error', () => {
        if (!aborted && !res.writableEnded) {
          sendAuthResponse(res, 400, {
            ok: false,
            title: 'Connection error',
            message: 'Could not read the sign-in response.',
          });
        }
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Failed to start local sign-in listener.'));
        return;
      }

      const timer = setTimeout(() => {
        emitGoogleAuthError('Google sign-in timed out. Please try again.');
        cleanupAuthSession();
      }, OAUTH_LOOPBACK_TIMEOUT_MS);

      activeAuthSession = { server, timer, state, expectedOrigin };
      resolve(address.port);
    });
  });

  const authUrl = `${appUrl}/desktop-auth?port=${encodeURIComponent(
    String(port)
  )}&state=${encodeURIComponent(state)}`;
  await shell.openExternal(authUrl);
  return { started: true };
}

function registerCustomProtocol() {
  try {
    if (process.defaultApp && process.argv.length >= 2) {
      app.setAsDefaultProtocolClient(PROTOCOL_SCHEME, process.execPath, [
        path.resolve(process.argv[1]),
      ]);
    } else {
      app.setAsDefaultProtocolClient(PROTOCOL_SCHEME);
    }
  } catch {
    // ignore registration errors in restricted environments
  }
}

function sendUpdateDownloadProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('chatly:update-download-progress', payload);
    } catch {
      // ignore closed window
    }
  }
}

function cancelActiveUpdateDownload() {
  if (!activeUpdateDownload) return false;
  const current = activeUpdateDownload;
  activeUpdateDownload = null;
  try {
    current.cancelled = true;
    current.req?.destroy();
  } catch {
    // ignore abort error
  }
  try {
    current.fileStream?.close();
  } catch {
    // ignore
  }
  try {
    if (current.tempPath && fs.existsSync(current.tempPath)) {
      fs.unlinkSync(current.tempPath);
    }
  } catch {
    // ignore cleanup error
  }
  sendUpdateDownloadProgress({ status: 'cancelled', percent: 0, receivedBytes: 0, totalBytes: 0 });
  return true;
}

function isAllowedUpdateUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function downloadUpdateInstaller(rawUrl) {
  if (!isAllowedUpdateUrl(rawUrl)) {
    return Promise.resolve({ ok: false, error: 'Download URL must use HTTPS.' });
  }

  const prevDownloaded = downloadedUpdatePath;
  cancelActiveUpdateDownload();
  downloadedUpdatePath = '';
  if (prevDownloaded && fs.existsSync(prevDownloaded)) {
    try {
      fs.unlinkSync(prevDownloaded);
    } catch {
      // ignore if previous installer is still running/locked
    }
  }

  const tempDir = app.getPath('temp');
  const destPath = path.join(tempDir, `Chatly-Setup-Update-${Date.now()}.exe`);

  const state = {
    cancelled: false,
    req: null,
    fileStream: null,
    tempPath: destPath,
  };
  activeUpdateDownload = state;

  return new Promise((resolve) => {
    let lastEmitAt = 0;

    const fail = (message) => {
      if (activeUpdateDownload === state) activeUpdateDownload = null;
      try {
        state.fileStream?.close();
      } catch {
        // ignore
      }
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // ignore
      }
      if (!state.cancelled) {
        sendUpdateDownloadProgress({
          status: 'error',
          percent: 0,
          receivedBytes: 0,
          totalBytes: 0,
          error: message,
        });
      }
      resolve({ ok: false, error: message });
    };

    const resolveGithubReleaseExeUrl = (releasePageUrl, cb) => {
      try {
        const parsedPage = new URL(releasePageUrl);
        if (parsedPage.hostname.toLowerCase() !== 'github.com') {
          cb('');
          return;
        }
        const parts = parsedPage.pathname.split('/').filter(Boolean);
        if (parts.length < 5 || parts[2] !== 'releases' || parts[3] !== 'tag') {
          cb('');
          return;
        }
        const owner = parts[0];
        const repo = parts[1];
        const tag = parts[4];
        const expandedUrl = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(
          repo
        )}/releases/expanded_assets/${encodeURIComponent(tag)}`;
        const assetReq = https.get(
          expandedUrl,
          { headers: { 'User-Agent': `ChatlyDesktop/${app.getVersion()}` }, timeout: 10000 },
          (assetRes) => {
            if (assetRes.statusCode !== 200) {
              assetRes.resume();
              cb('');
              return;
            }
            let html = '';
            assetRes.on('data', (c) => {
              if (html.length < 256 * 1024) html += c.toString('utf8');
            });
            assetRes.on('end', () => {
              const m =
                html.match(
                  /href="(\/[^"]+\/releases\/download\/[^"]*build[^"]*_chatly_setup\.exe)"/i
                ) || html.match(/href="(\/[^"]+\/releases\/download\/[^"]+\.exe)"/i);
              cb(m?.[1] ? `https://github.com${m[1]}` : '');
            });
          }
        );
        assetReq.on('error', () => cb(''));
        assetReq.on('timeout', () => {
          assetReq.destroy();
          cb('');
        });
      } catch {
        cb('');
      }
    };

    const requestUrl = (targetUrl, redirectsLeft, triedGithubResolve = false) => {
      if (state.cancelled) {
        resolve({ ok: false, error: 'Cancelled' });
        return;
      }
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch {
        fail('Invalid download URL.');
        return;
      }
      if (!isAllowedUpdateUrl(parsed.href)) {
        fail('Redirected URL is not HTTPS.');
        return;
      }

      const client = parsed.protocol === 'http:' ? http : https;
      const req = client.get(
        parsed.href,
        {
          headers: {
            'User-Agent': `ChatlyDesktop/${app.getVersion()}`,
            Accept: 'application/octet-stream, */*',
          },
          timeout: 30000,
        },
        (res) => {
          if (state.cancelled) {
            res.resume();
            return;
          }

          if (
            res.statusCode &&
            res.statusCode >= 300 &&
            res.statusCode < 400 &&
            res.headers.location
          ) {
            res.resume();
            if (redirectsLeft <= 0) {
              fail('Too many redirects while downloading update.');
              return;
            }
            const nextUrl = new URL(res.headers.location, parsed.href).href;
            requestUrl(nextUrl, redirectsLeft - 1, triedGithubResolve);
            return;
          }

          if (res.statusCode !== 200) {
            res.resume();
            fail(`Download failed (HTTP ${res.statusCode || 'error'}).`);
            return;
          }

          const contentType = String(res.headers['content-type'] || '').toLowerCase();
          if (contentType.includes('text/html')) {
            res.resume();
            if (!triedGithubResolve) {
              resolveGithubReleaseExeUrl(parsed.href, (exeUrl) => {
                if (exeUrl) {
                  requestUrl(exeUrl, redirectsLeft - 1, true);
                } else {
                  fail('The update link points to a web page instead of the .exe installer.');
                }
              });
              return;
            }
            fail('The update link points to a web page instead of the .exe installer.');
            return;
          }

          const totalBytes = Number(res.headers['content-length'] || 0) || 0;
          let receivedBytes = 0;
          const fileStream = fs.createWriteStream(destPath);
          state.fileStream = fileStream;

          sendUpdateDownloadProgress({
            status: 'downloading',
            percent: 0,
            receivedBytes: 0,
            totalBytes,
          });

          res.on('data', (chunk) => {
            if (state.cancelled) return;
            receivedBytes += chunk.length;
            const now = Date.now();
            if (now - lastEmitAt >= 120) {
              lastEmitAt = now;
              const percent =
                totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
              sendUpdateDownloadProgress({
                status: 'downloading',
                percent,
                receivedBytes,
                totalBytes,
              });
            }
          });

          res.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close(() => {
              if (state.cancelled) {
                try {
                  if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
                } catch {
                  // ignore
                }
                resolve({ ok: false, error: 'Cancelled' });
                return;
              }
              try {
                const stat = fs.statSync(destPath);
                if (stat.size < 1024) {
                  fail('Downloaded installer file is incomplete.');
                  return;
                }
                // Verify Windows PE ("MZ") header so non-executable payloads are rejected
                if (process.platform === 'win32') {
                  const fd = fs.openSync(destPath, 'r');
                  const header = Buffer.alloc(2);
                  fs.readSync(fd, header, 0, 2, 0);
                  fs.closeSync(fd);
                  if (header[0] !== 0x4d || header[1] !== 0x5a) {
                    fail('Downloaded file is not a valid Windows .exe installer.');
                    return;
                  }
                }
                if (activeUpdateDownload === state) activeUpdateDownload = null;
                downloadedUpdatePath = destPath;
                sendUpdateDownloadProgress({
                  status: 'ready',
                  percent: 100,
                  receivedBytes: stat.size,
                  totalBytes: totalBytes || stat.size,
                  filePath: destPath,
                });
                resolve({ ok: true, filePath: destPath });
              } catch (err) {
                fail(err?.message || 'Failed to verify downloaded installer.');
              }
            });
          });

          fileStream.on('error', (err) => {
            fail(err?.message || 'Could not write installer to disk.');
          });

          res.on('error', (err) => {
            fail(err?.message || 'Connection interrupted while downloading.');
          });
        }
      );

      state.req = req;
      req.on('timeout', () => {
        req.destroy(new Error('Download timed out.'));
      });
      req.on('error', (err) => {
        if (!state.cancelled) {
          fail(err?.message || 'Network error while downloading update.');
        }
      });
    };

    requestUrl(rawUrl, 8);
  });
}

function launchSilentInstallerFallback(target, isWin) {
  const args = isWin ? ['--updated', '/S', '--force-run'] : [];
  try {
    const child = spawn(target, args, {
      cwd: path.dirname(target),
      detached: true,
      stdio: 'ignore',
      windowsHide: isWin,
    });
    child.unref();
  } catch {
    shell.openPath(target).catch(() => {});
  }
}

function launchDownloadedUpdateInstaller(options = {}) {
  const tempRoot = path.resolve(app.getPath('temp'));
  const target = downloadedUpdatePath ? path.resolve(downloadedUpdatePath) : '';
  if (!target || !target.startsWith(tempRoot) || !fs.existsSync(target)) {
    return false;
  }

  const isWin = process.platform === 'win32';
  let launchedWithUi = false;

  const quitForUpdate = () => {
    isQuitting = true;
    if (tray) {
      try {
        tray.destroy();
      } catch {
        // ignore tray cleanup errors
      }
      tray = null;
    }
    setTimeout(() => {
      app.quit();
    }, 180);
    setTimeout(() => {
      app.exit(0);
    }, 1200);
  };

  if (isWin) {
    const resourceScriptPath = process.resourcesPath
      ? path.join(process.resourcesPath, 'updater-window.ps1')
      : '';
    const scriptSourcePath =
      resourceScriptPath && fs.existsSync(resourceScriptPath)
        ? resourceScriptPath
        : path.join(__dirname, 'updater-window.ps1');

    if (fs.existsSync(scriptSourcePath)) {
      try {
        const uiTempDir = path.join(tempRoot, 'chatly-update-ui');
        fs.mkdirSync(uiTempDir, { recursive: true });

        const startedFlagPath = path.join(uiTempDir, 'started.ok');
        try {
          if (fs.existsSync(startedFlagPath)) fs.unlinkSync(startedFlagPath);
        } catch {
          // ignore
        }

        const sourceIcon = findIconFile('icon.png', APP_ICON_PATH);
        let tempIconPath = '';
        if (sourceIcon && fs.existsSync(sourceIcon)) {
          tempIconPath = path.join(uiTempDir, 'icon.png');
          try {
            fs.copyFileSync(sourceIcon, tempIconPath);
          } catch {
            tempIconPath = '';
          }
        }

        const rawLang =
          options?.language === 'vi' || options?.language === 'en'
            ? options.language
            : getSavedLanguage();
        const isVi = rawLang === 'vi';
        const isDark =
          options?.theme === 'dark'
            ? true
            : options?.theme === 'light'
              ? false
              : Boolean(nativeTheme?.shouldUseDarkColors);

        const cleanVer = (v) =>
          typeof v === 'string' ? v.trim().replace(/^v/i, '').slice(0, 32) : '';
        const curVer = cleanVer(options?.currentVersion || app.getVersion());
        const nextVer = cleanVer(options?.targetVersion);
        const subtitle =
          curVer && nextVer
            ? `v${curVer} → v${nextVer}`
            : nextVer
              ? `v${nextVer}`
              : '';

        const uiConfig = {
          installerPath: target,
          appExePath: process.execPath,
          oldPid: process.pid,
          iconPath: tempIconPath,
          title: isVi ? 'Đang cập nhật Chatly' : 'Updating Chatly',
          subtitle,
          statusClosing: isVi ? 'Đang đóng ứng dụng...' : 'Closing Chatly...',
          statusInstalling: isVi ? 'Đang cài đặt phiên bản mới...' : 'Installing new version...',
          statusRelaunching: isVi ? 'Đang mở lại Chatly...' : 'Restarting Chatly...',
          footer: isVi
            ? 'Vui lòng đợi trong giây lát, ứng dụng sẽ tự mở lại.'
            : 'Please wait a moment. Chatly will reopen automatically.',
          isDark,
        };

        const configPath = path.join(uiTempDir, 'config.json');
        const tempScriptPath = path.join(uiTempDir, 'updater-window.ps1');
        const scriptContent = fs.readFileSync(scriptSourcePath, 'utf8').replace(/^\uFEFF/, '');
        fs.writeFileSync(configPath, JSON.stringify(uiConfig), 'utf8');
        // UTF-8 BOM ensures Windows PowerShell 5.1 renders Vietnamese text crisply
        fs.writeFileSync(tempScriptPath, `\uFEFF${scriptContent}`, 'utf8');

        let fallbackFired = false;
        const triggerFallbackOnce = () => {
          if (fallbackFired) return;
          fallbackFired = true;
          launchSilentInstallerFallback(target, true);
        };

        // -STA is REQUIRED for WPF ShowDialog; omit -WindowStyle Hidden so the WPF
        // card does not inherit SW_HIDE (windowsHide: true already suppresses the console).
        const psChild = spawn(
          'powershell.exe',
          [
            '-NoProfile',
            '-STA',
            '-ExecutionPolicy',
            'Bypass',
            '-File',
            tempScriptPath,
            '-ConfigPath',
            configPath,
          ],
          {
            cwd: uiTempDir,
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
          }
        );

        psChild.once('error', () => {
          triggerFallbackOnce();
        });
        psChild.once('exit', (code) => {
          if (code !== 0 || !fs.existsSync(startedFlagPath)) {
            triggerFallbackOnce();
          }
        });
        psChild.unref();
        launchedWithUi = true;
      } catch {
        launchedWithUi = false;
      }
    }
  }

  if (!launchedWithUi) {
    launchSilentInstallerFallback(target, isWin);
  }

  quitForUpdate();
  return true;
}

async function captureScreenForCrop(options = {}) {
  const hideWindow = options?.hideWindow !== false;
  let hidMain = false;

  if (hideWindow && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    hidMain = true;
    mainWindow.hide();
    await new Promise((r) => setTimeout(r, 220));
  }

  try {
    const display =
      mainWindow && !mainWindow.isDestroyed()
        ? screen.getDisplayMatching(mainWindow.getBounds())
        : screen.getPrimaryDisplay();
    const scale = Math.min(2, display.scaleFactor || 1);
    const width = Math.max(640, Math.min(3840, Math.round(display.size.width * scale)));
    const height = Math.max(360, Math.min(2160, Math.round(display.size.height * scale)));

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width, height },
    });
    const chosen =
      sources.find((s) => String(s.display_id) === String(display.id)) || sources[0];

    if (!chosen || chosen.thumbnail.isEmpty()) {
      return null;
    }

    const size = chosen.thumbnail.getSize();
    return {
      dataUrl: chosen.thumbnail.toDataURL(),
      width: size.width,
      height: size.height,
    };
  } finally {
    if (hidMain) {
      showAndFocusWindow();
    }
  }
}

async function triggerGlobalScreenshot() {
  try {
    const capture = await captureScreenForCrop({ hideWindow: true });
    showAndFocusWindow();
    if (capture && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chatly:screenshot-captured', capture);
    }
  } catch {
    showAndFocusWindow();
  }
}

function setupIpc() {
  ipcMain.handle('chatly:get-app-url', () => getConfiguredAppUrl());
  ipcMain.handle('chatly:get-app-version', () => app.getVersion());
  ipcMain.handle('chatly:get-build-code', () => getBuildInfo().buildCode);
  ipcMain.handle('chatly:get-build-info', () => getBuildInfo());
  ipcMain.handle('chatly:get-device-id', () => getOrCreateDeviceId());
  ipcMain.on('chatly:get-device-id-sync', (event) => {
    event.returnValue = getOrCreateDeviceId();
  });
  ipcMain.handle('chatly:open-external', (_event, targetUrl) => {
    if (typeof targetUrl !== 'string') return false;
    try {
      const parsed = new URL(targetUrl);
      if (!ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol)) return false;
      safeOpenExternal(parsed.href);
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('chatly:retry-connection', () => loadTargetApp());
  ipcMain.handle('chatly:reload', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.reload();
    }
  });
  ipcMain.on('chatly:focus-window', () => showAndFocusWindow());
  ipcMain.on('chatly:flash-window', () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
      mainWindow.flashFrame(true);
    }
  });
  ipcMain.on('chatly:show-notification', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    if (!Notification || !Notification.isSupported()) return;
    const title = String(payload.title || APP_TITLE).trim().slice(0, 120) || APP_TITLE;
    const body = String(payload.body || '').trim().slice(0, 400);
    const rawRoute = typeof payload.routePath === 'string' ? payload.routePath.trim() : '';
    const routePath =
      rawRoute.startsWith('/') && !rawRoute.startsWith('//') && rawRoute.length <= 200
        ? rawRoute
        : '';
    const tag =
      typeof payload.tag === 'string' && payload.tag.trim()
        ? payload.tag.trim().slice(0, 120)
        : `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const prev = activeNotifications.get(tag);
      if (prev) {
        try {
          prev.close();
        } catch {
          // ignore close error
        }
        activeNotifications.delete(tag);
      }

      const iconPath =
        process.platform === 'win32' && fs.existsSync(APP_ICON_ICO_PATH)
          ? APP_ICON_ICO_PATH
          : fs.existsSync(APP_ICON_PATH)
            ? APP_ICON_PATH
            : undefined;

      const notif = new Notification({
        title,
        body,
        icon: iconPath,
        silent: false,
      });

      activeNotifications.set(tag, notif);

      notif.on('click', () => {
        activeNotifications.delete(tag);
        showAndFocusWindow();
        if (routePath && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('chatly:notification-clicked', routePath);
        }
      });

      notif.on('close', () => {
        if (activeNotifications.get(tag) === notif) {
          activeNotifications.delete(tag);
        }
      });

      notif.show();
      if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused()) {
        mainWindow.flashFrame(true);
      }
    } catch {
      // ignore native notification errors
    }
  });
  ipcMain.on('chatly:set-unread', (_event, count) => updateUnreadIndicator(count));
  ipcMain.handle('chatly:get-zoom', () =>
    mainWindow && !mainWindow.isDestroyed()
      ? mainWindow.webContents.getZoomFactor()
      : getSavedZoomFactor()
  );
  ipcMain.handle('chatly:set-zoom', (_event, factor) => applyZoomFactor(factor));
  ipcMain.handle('chatly:zoom-step', (_event, delta) => {
    const cur =
      mainWindow && !mainWindow.isDestroyed()
        ? mainWindow.webContents.getZoomFactor()
        : getSavedZoomFactor();
    const step = Number(delta) || 0;
    return applyZoomFactor(cur + (step > 0 ? ZOOM_STEP : -ZOOM_STEP));
  });
  ipcMain.handle('chatly:reset-zoom', () => applyZoomFactor(1.0));
  ipcMain.handle('chatly:get-auto-start', () => getAutoStartEnabled());
  ipcMain.handle('chatly:set-auto-start', (_event, enabled) => setAutoStartEnabled(enabled));
  ipcMain.handle('chatly:get-language', () => getSavedLanguage());
  ipcMain.handle('chatly:set-language', (_event, lang) => applyLanguage(lang, false));
  ipcMain.handle('chatly:start-google-auth', () => startExternalGoogleAuth());
  ipcMain.handle('chatly:cancel-google-auth', () => {
    cleanupAuthSession();
    return true;
  });
  ipcMain.handle('chatly:open-call-window', (event, routePath, callType) =>
    openCallWindow(event, routePath, callType)
  );
  ipcMain.handle('chatly:close-call-window', () => {
    closeCallWindowImmediately();
    return true;
  });
  ipcMain.handle('chatly:focus-call-window', () => {
    if (callWindow && !callWindow.isDestroyed()) {
      if (callWindow.isMinimized()) callWindow.restore();
      callWindow.show();
      callWindow.focus();
      return true;
    }
    return false;
  });
  ipcMain.handle('chatly:is-call-window-open', () =>
    Boolean(callWindow && !callWindow.isDestroyed())
  );

  // In-app updater IPC
  ipcMain.handle('chatly:download-update', (event, rawUrl) => {
    if (!isTrustedIpcSender(event)) {
      return { ok: false, error: 'Untrusted origin' };
    }
    return downloadUpdateInstaller(rawUrl);
  });
  ipcMain.handle('chatly:cancel-update-download', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    return cancelActiveUpdateDownload();
  });
  ipcMain.handle('chatly:install-update', (event, options) => {
    if (!isTrustedIpcSender(event)) return false;
    return launchDownloadedUpdateInstaller(options && typeof options === 'object' ? options : {});
  });

  // Screenshot & clipboard IPC
  ipcMain.handle('chatly:capture-screen', async (event, opts) => {
    if (!isTrustedIpcSender(event)) return null;
    return captureScreenForCrop(opts || {});
  });
  ipcMain.handle('chatly:copy-image-data-url', (event, dataUrl) => {
    if (!isTrustedIpcSender(event) || typeof dataUrl !== 'string') return false;
    if (!dataUrl.startsWith('data:image/')) return false;
    try {
      const img = nativeImage.createFromDataURL(dataUrl);
      if (img.isEmpty()) return false;
      clipboard.writeImage(img);
      return true;
    } catch {
      return false;
    }
  });

  // Screen/Window share picker IPC
  ipcMain.handle('chatly:get-screen-sources', async (event) => {
    if (!isTrustedIpcSender(event)) return [];
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 360, height: 220 },
        fetchWindowIcons: true,
      });
      return sources
        .filter((s) => s.thumbnail && !s.thumbnail.isEmpty())
        .map((s) => ({
          id: s.id,
          name: s.name,
          kind: s.id.startsWith('screen:') ? 'screen' : 'window',
          thumbnailDataUrl: s.thumbnail.toDataURL(),
          appIconDataUrl:
            s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : null,
        }));
    } catch {
      return [];
    }
  });
  ipcMain.handle('chatly:select-screen-source', (event, sourceId) => {
    if (!isTrustedIpcSender(event) || typeof sourceId !== 'string') return false;
    pendingDisplaySource = {
      id: sourceId,
      expiresAt: Date.now() + 20000,
    };
    return true;
  });

  // Custom titlebar window controls
  ipcMain.handle('chatly:window-minimize', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
      return true;
    }
    return false;
  });
  ipcMain.handle('chatly:window-maximize-toggle', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      } else {
        mainWindow.maximize();
      }
      return mainWindow.isMaximized();
    }
    return false;
  });
  ipcMain.handle('chatly:window-close', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.close();
      return true;
    }
    return false;
  });
  ipcMain.handle('chatly:is-window-maximized', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
  });
  ipcMain.handle('chatly:get-always-on-top', (event) => {
    if (!isTrustedIpcSender(event)) return false;
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop());
  });
  ipcMain.handle('chatly:set-always-on-top', (event, enabled) => {
    if (!isTrustedIpcSender(event)) return false;
    return applyAlwaysOnTop(enabled);
  });
}

function resolveCallWindowUrl(event, routePath) {
  const safePath = typeof routePath === 'string' && routePath.startsWith('/call') ? routePath : '/call';
  try {
    const senderUrl = event?.sender?.getURL?.() || '';
    if (senderUrl) {
      const parsed = new URL(senderUrl);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        (isTrustedAppOrigin(senderUrl) || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return `${parsed.origin}${safePath}`;
      }
    }
  } catch {
    // fall back to configured URL
  }
  return `${getConfiguredAppUrl()}${safePath}`;
}

function closeCallWindowImmediately() {
  if (callCloseFallbackTimer) {
    clearTimeout(callCloseFallbackTimer);
    callCloseFallbackTimer = null;
  }
  allowCallWindowClose = true;
  if (callWindow && !callWindow.isDestroyed()) {
    callWindow.close();
  }
}

function openCallWindow(event, routePath, callType) {
  const targetUrl = resolveCallWindowUrl(event, routePath);
  const isVideo = callType === 'video';
  const width = isVideo ? 820 : 440;
  const height = isVideo ? 600 : 560;

  if (callWindow && !callWindow.isDestroyed()) {
    if (callWindow.isMinimized()) callWindow.restore();
    callWindow.show();
    callWindow.focus();
    return true;
  }

  allowCallWindowClose = false;
  const icon = getWindowIcon();

  callWindow = new BrowserWindow({
    title: `${APP_TITLE} Call`,
    width,
    height,
    minWidth: isVideo ? 440 : 360,
    minHeight: 460,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#111110',
    icon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  if (icon && typeof callWindow.setIcon === 'function') {
    callWindow.setIcon(icon);
  }

  callWindow.once('ready-to-show', () => {
    if (!callWindow || callWindow.isDestroyed()) return;
    // Do not call setZoomFactor(1.0) here: Chromium stores zoom per origin per session,
    // so resetting callWindow zoom also resets mainWindow back to 100%.
    callWindow.show();
    callWindow.focus();
  });

  callWindow.on('close', (closeEvent) => {
    if (isQuitting || allowCallWindowClose) {
      return;
    }
    closeEvent.preventDefault();
    if (callWindow && !callWindow.isDestroyed()) {
      try {
        callWindow.webContents.send('chatly:call-hangup-requested');
      } catch {
        // ignore send errors
      }
    }
    if (!callCloseFallbackTimer) {
      callCloseFallbackTimer = setTimeout(() => {
        closeCallWindowImmediately();
      }, 500);
    }
  });

  callWindow.on('closed', () => {
    if (callCloseFallbackTimer) {
      clearTimeout(callCloseFallbackTimer);
      callCloseFallbackTimer = null;
    }
    allowCallWindowClose = false;
    callWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chatly:call-window-closed');
    }
  });

  callWindow.webContents.setWindowOpenHandler(({ url }) => {
    safeOpenExternal(url);
    return { action: 'deny' };
  });

  callWindow.webContents.on('will-navigate', (navEvent, url) => {
    if (isTrustedAppOrigin(url) || url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')) {
      return;
    }
    navEvent.preventDefault();
    safeOpenExternal(url);
  });

  callWindow.loadURL(targetUrl).catch(() => {
    closeCallWindowImmediately();
  });

  return true;
}

function createMainWindow() {
  const state = loadWindowState();
  const icon = getWindowIcon();

  mainWindow = new BrowserWindow({
    title: APP_TITLE,
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 820,
    minHeight: 560,
    show: false,
    frame: false,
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

  if (icon && typeof mainWindow.setIcon === 'function') {
    mainWindow.setIcon(icon);
  }

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  if (getSavedAlwaysOnTop()) {
    mainWindow.setAlwaysOnTop(true, 'floating');
  }

  setupContextMenu(mainWindow.webContents);

  mainWindow.once('ready-to-show', () => {
    mainWindow.webContents.setZoomFactor(getSavedZoomFactor());
    mainWindow.show();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.setZoomFactor(getSavedZoomFactor());
  });

  // Browser-like shortcuts: F11 fullscreen, Ctrl/Cmd + (+ / = / - / 0) zoom, Ctrl/Cmd + L lock
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    if (input.key === 'F11' || input.code === 'F11') {
      event.preventDefault();
      if (!input.isAutoRepeat) {
        toggleFullscreen();
      }
      return;
    }

    const isMod = input.control || input.meta;
    if (!isMod) return;

    if (!input.shift && !input.alt && input.key.toLowerCase() === 'l') {
      event.preventDefault();
      if (!input.isAutoRepeat && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('chatly:quick-lock');
      }
      return;
    }

    const cur = mainWindow.webContents.getZoomFactor();
    if (input.key === '+' || input.key === '=' || input.code === 'NumpadAdd') {
      event.preventDefault();
      applyZoomFactor(cur + ZOOM_STEP);
    } else if (input.key === '-' || input.key === '_' || input.code === 'NumpadSubtract') {
      event.preventDefault();
      applyZoomFactor(cur - ZOOM_STEP);
    } else if (input.key === '0' || input.code === 'Numpad0') {
      event.preventDefault();
      applyZoomFactor(1.0);
    }
  });

  // Hide to System Tray on close (Zalo PC behavior) unless explicitly quitting
  mainWindow.on('close', (event) => {
    persistWindowState(mainWindow);
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chatly:window-maximized-changed', true);
    }
  });
  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('chatly:window-maximized-changed', false);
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
      loadLocalPage('offline.html', {
        url: validatedURL,
        reason: errorDesc || '',
        lang: getSavedLanguage(),
      });
    }
  });

  // Allow OAuth popups (Google Sign-In) and standalone /call windows; open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isTrustedAppOrigin(url)) {
      let isCallRoute = false;
      let isVideoCall = false;
      try {
        const parsed = new URL(url);
        isCallRoute = parsed.pathname.startsWith('/call');
        isVideoCall = parsed.searchParams.get('callType') === 'video';
      } catch {
        // ignore URL parse error
      }
      if (isCallRoute) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            title: `${APP_TITLE} Call`,
            autoHideMenuBar: true,
            width: isVideoCall ? 820 : 440,
            height: isVideoCall ? 600 : 560,
            minWidth: isVideoCall ? 440 : 360,
            minHeight: 460,
            backgroundColor: '#111110',
            icon: getWindowIcon(),
            webPreferences: {
              preload: path.join(__dirname, 'preload.cjs'),
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              backgroundThrottling: false,
            },
          },
        };
      }
    }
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
  app.on('open-url', (event) => {
    event.preventDefault();
    showAndFocusWindow();
  });

  app.whenReady().then(() => {
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.chatly.desktop');
    }
    const baseUa = app.userAgentFallback || '';
    if (!baseUa.includes('ChatlyDesktop/')) {
      app.userAgentFallback = `${baseUa} ChatlyDesktop/${app.getVersion()}`.trim();
    }
    registerCustomProtocol();
    setupPermissions();
    setupIpc();
    createTray();
    createMainWindow();
    setupPowerMonitor();

    try {
      globalShortcut.register('CommandOrControl+Alt+A', () => {
        void triggerGlobalScreenshot();
      });
    } catch {
      // ignore if another app already holds the shortcut
    }

    app.on('activate', () => showAndFocusWindow());
  });

  app.on('will-quit', () => {
    try {
      globalShortcut.unregisterAll();
    } catch {
      // ignore
    }
  });

  app.on('before-quit', () => {
    isQuitting = true;
    allowCallWindowClose = true;
    cancelActiveUpdateDownload();
    if (callWindow && !callWindow.isDestroyed()) {
      callWindow.destroy();
    }
    cleanupAuthSession();
  });

  app.on('window-all-closed', () => {
    // Keep app running in tray on Windows/Linux too until user explicitly quits
    if (isQuitting) {
      app.quit();
    }
  });
}
