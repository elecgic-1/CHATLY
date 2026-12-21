const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  desktopCapturer,
  ipcMain,
  nativeImage,
  session,
  shell,
} = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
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
    language: 'Ngôn ngữ',
    english: 'English',
    vietnamese: 'Tiếng Việt',
    quit: 'Thoát hoàn toàn',
    unreadTooltip: (count) => `${APP_TITLE} (${count} tin chưa đọc)`,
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
          callback({ video: sources[0] });
          return;
        }
      } catch {
        // Fall through to deny cleanly
      }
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

  mainWindow.once('ready-to-show', () => {
    mainWindow.webContents.setZoomFactor(getSavedZoomFactor());
    mainWindow.show();
  });

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.setZoomFactor(getSavedZoomFactor());
  });

  // Browser-like shortcuts: F11 fullscreen, Ctrl/Cmd + (+ / = / - / 0) zoom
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

    app.on('activate', () => showAndFocusWindow());
  });

  app.on('before-quit', () => {
    isQuitting = true;
    allowCallWindowClose = true;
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
