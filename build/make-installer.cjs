// Builds release/Daylo-Setup-<version>.exe from release/win-unpacked with
// electron-builder's bundled makensis (no Wine needed on Linux/macOS).
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const { version } = require('../package.json');
const cacheDir =
  process.env.ELECTRON_BUILDER_CACHE ||
  (process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'electron-builder', 'Cache')
  : process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Caches', 'electron-builder')
  : path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'electron-builder'));
const nsisDir = path.join(cacheDir, 'nsis');
const nsis = fs.readdirSync(nsisDir).find((d) => /^nsis-\d/.test(d));
if (!nsis) throw new Error('NSIS introuvable : lancez d’abord « npm run dist:win ».');
const base = path.join(nsisDir, nsis);
const bin =
  process.platform === 'win32' ? path.join(base, 'makensis.exe')
  : path.join(base, process.platform === 'darwin' ? 'mac' : 'linux', 'makensis');

const src = path.join(root, 'release', 'win-unpacked');
const out = path.join(root, 'release', `Daylo-Setup-${version}.exe`);
if (!fs.existsSync(path.join(src, 'Daylo.exe'))) throw new Error('release/win-unpacked/Daylo.exe manquant.');

execFileSync(bin, [
  '-V2',
  `-DVERSION=${version}`,
  `-DSRCDIR=${src}`,
  `-DOUTFILE=${out}`,
  path.join(__dirname, 'installer.nsi'),
], { stdio: 'inherit', env: { ...process.env, NSISDIR: base } });
console.log('✓', path.relative(root, out));
