// Edits Daylo.exe resources (icon + version info) in pure JS, so Windows
// builds work from Linux/macOS without Wine.
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const pkg = context.packager.appInfo;
  const exePath = path.join(context.appOutDir, `${pkg.productFilename}.exe`);
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);

  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1;
  const glang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, glang, ico.icons.map((i) => i.data));

  const v = pkg.version.split('.').map((n) => parseInt(n, 10) || 0);
  while (v.length < 4) v.push(0);
  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  const vi = vis.length ? vis[0] : ResEdit.Resource.VersionInfo.createEmpty();
  const lang = vi.getAllLanguagesForStringValues()[0] || { lang: 1033, codepage: 1200 };
  vi.setFileVersion(v[0], v[1], v[2], v[3], lang.lang);
  vi.setProductVersion(v[0], v[1], v[2], v[3], lang.lang);
  vi.setStringValues(lang, {
    FileDescription: pkg.productName,
    ProductName: pkg.productName,
    CompanyName: pkg.productName,
    InternalName: pkg.productName,
    OriginalFilename: `${pkg.productFilename}.exe`,
    LegalCopyright: pkg.copyright || '',
    FileVersion: pkg.version,
    ProductVersion: pkg.version,
  });
  vi.outputToResourceEntries(res.entries);

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
};
