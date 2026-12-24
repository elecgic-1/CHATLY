const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const desktopDir = path.resolve(__dirname, '..');
const sourcePath = path.join(desktopDir, 'updater', 'ChatlyUpdater.cs');
const outDir = path.join(desktopDir, 'updater-bin');
const outExe = path.join(outDir, 'ChatlyUpdater.exe');
const iconPath = path.join(desktopDir, 'icons', 'icon.ico');

if (process.platform !== 'win32') {
  console.log('[Chatly] Skipping native updater compilation (not running on Windows).');
  process.exit(0);
}

if (!fs.existsSync(sourcePath)) {
  console.error('[Chatly] Missing updater source:', sourcePath);
  process.exit(1);
}

const winDir = process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows';
const cscCandidates = [
  path.join(winDir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
  path.join(winDir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
];

const cscPath = cscCandidates.find((candidate) => fs.existsSync(candidate));
if (!cscPath) {
  console.error('[Chatly] Could not find .NET Framework csc.exe in:', cscCandidates.join(', '));
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const args = [
  '/nologo',
  '/target:winexe',
  '/optimize+',
  '/platform:anycpu',
  '/r:System.dll',
  '/r:System.Core.dll',
  '/r:System.Drawing.dll',
  '/r:System.Windows.Forms.dll',
  '/r:System.Web.Extensions.dll',
  `/out:${outExe}`,
];

if (fs.existsSync(iconPath)) {
  args.push(`/win32icon:${iconPath}`);
}

args.push(sourcePath);

console.log('[Chatly] Compiling native updater popup via:', cscPath);
execFileSync(cscPath, args, { stdio: 'inherit' });

if (!fs.existsSync(outExe) || fs.statSync(outExe).size < 4096) {
  console.error('[Chatly] Compiled ChatlyUpdater.exe is missing or too small:', outExe);
  process.exit(1);
}

const sizeKb = (fs.statSync(outExe).size / 1024).toFixed(1);
console.log(`[Chatly] Built native updater popup: ${outExe} (${sizeKb} KB)`);
