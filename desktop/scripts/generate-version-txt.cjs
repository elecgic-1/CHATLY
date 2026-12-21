const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DESKTOP_DIR = path.resolve(__dirname, '..');
const PACKAGE_JSON_PATH = path.join(DESKTOP_DIR, 'package.json');
const BUILD_INFO_PATH = path.join(DESKTOP_DIR, 'build-info.json');
const CONFIG_JSON_PATH = path.join(DESKTOP_DIR, 'config.json');
const RELEASE_DIR = path.join(DESKTOP_DIR, 'release');

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function sanitizeCode(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64);
}

function getCalVerPrefix() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: '2-digit',
    month: 'numeric',
  }).formatToParts(new Date());
  const yy = parts.find((p) => p.type === 'year')?.value || String(new Date().getFullYear()).slice(-2);
  const m = String(Number(parts.find((p) => p.type === 'month')?.value || new Date().getMonth() + 1));
  return `${yy}.${m}`;
}

function computeNextCalVer(currentVersion) {
  const prefix = getCalVerPrefix();
  const clean = String(currentVersion || '').trim().replace(/^v/i, '');
  const match = clean.match(/^(\d{2})\.(\d{1,2})\.(\d+)$/);
  if (match && `${match[1]}.${Number(match[2])}` === prefix) {
    return `${prefix}.${Number(match[3]) + 1}`;
  }
  return `${prefix}.1`;
}

function generateBuildCode(version) {
  const digits = String(version || '26.12.1').replace(/[^0-9]/g, '').slice(0, 8) || '26121';
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `CHLY-${digits}-${rand}`;
}

const bumpOnly = process.argv.includes('--bump');
const syncOnly = process.argv.includes('--sync');
const pkg = readJson(PACKAGE_JSON_PATH, {});

if (bumpOnly) {
  const prevVersion = String(pkg.version || '').trim().replace(/^v/i, '');
  const nextVersion = computeNextCalVer(prevVersion);
  pkg.version = nextVersion;
  fs.writeFileSync(PACKAGE_JSON_PATH, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log(`[Chatly] Bumped version: v${prevVersion || '0.0.0'} -> v${nextVersion}`);
  process.exit(0);
}

const version = String(pkg.version || '26.12.1').trim().replace(/^v/i, '');
const existingInfo = readJson(BUILD_INFO_PATH, {});
const envCode = sanitizeCode(process.env.CHATLY_BUILD_CODE);
const existingCode = sanitizeCode(existingInfo.buildCode);
const existingVersion = String(existingInfo.version || '').trim().replace(/^v/i, '');

let buildCode = envCode;
if (!buildCode) {
  if (syncOnly) {
    // Always generate a fresh unique format code for every new build when not explicitly provided.
    buildCode = generateBuildCode(version);
  } else if (existingCode && existingVersion === version) {
    // Keep the exact format code that was baked into the installer during --sync.
    buildCode = existingCode;
  } else {
    buildCode = generateBuildCode(version);
  }
}

const nextInfo = { version, buildCode };
fs.writeFileSync(BUILD_INFO_PATH, `${JSON.stringify(nextInfo, null, 2)}\n`, 'utf8');

if (syncOnly) {
  console.log(`[Chatly] Synced build-info.json -> v${version} (${buildCode})`);
  process.exit(0);
}

const config = readJson(CONFIG_JSON_PATH, {});
const appUrl = String(config.appUrl || 'https://chatly.devs.li').trim();
const outFileName = `chatly_version_code_v${version}.txt`;
const outPath = path.join(RELEASE_DIR, outFileName);
const builtAt = new Date().toISOString();

const lines = [
  '========================================',
  '  CHATLY DESKTOP - VERSION FORMAT CODE',
  '========================================',
  `Version     : v${version}`,
  `Format Code : ${buildCode}`,
  `Installer   : chatly_setup_v${version}.exe`,
  `Server URL  : ${appUrl}`,
  `Built (UTC) : ${builtAt}`,
  '----------------------------------------',
  'Paste Format Code above into Admin -> Release & Updates -> Notice.',
  'Old Desktop apps (<= v1.0.5 without a code, or with an older code)',
  'will show the update popup once for this Format Code.',
  '',
];

fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.writeFileSync(outPath, lines.join('\r\n'), 'utf8');
console.log(`[Chatly] Wrote ${path.relative(DESKTOP_DIR, outPath)} (${buildCode})`);
