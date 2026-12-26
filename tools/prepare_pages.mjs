// Stage the public editor and an optional verified GitHub Release firmware.
// This creates local files only; it never publishes or accesses a pedal.
import { readFile, writeFile, cp, mkdir, access, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';
import { identifyVerified } from '../web/firmware.js';
globalThis.crypto ??= webcrypto;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Fills in web/sw.js: the files the site keeps on the device to open without internet, each with the start of its SHA-256,
 *  and a build name made from them. The firmware is left out: it is always read from the network. */
export async function writeOffline(target) {
  const line = "const BUILD = 'source', FILES = {};", worker = path.join(target, 'sw.js'), source = await readFile(worker, 'utf8');
  if (source.split(line).length !== 2) throw new Error('web/sw.js has no place for the list of files');
  const names = (await readdir(target, { recursive: true, withFileTypes: true })).filter(d => d.isFile())
    .map(d => path.relative(target, path.join(d.parentPath, d.name)).split(path.sep).join('/'))
    .filter(n => n !== 'sw.js' && !n.startsWith('firmware/') && !/(^|\/)(\..*|LICENSE[^/]*|[^/]*\.md)$/.test(n)).sort();
  const files = {}, sha = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  for (const n of names) files[n] = sha(await readFile(path.join(target, n)));
  const build = sha(source + JSON.stringify(files));
  await writeFile(worker, source.replace(line, () => `const BUILD = '${build}', FILES = ${JSON.stringify(files)};`));
  return { build, files: names.length };
}

export async function preparePages({ out, firmware, checksums, version }) {
  if (!out) throw new Error('--out is required');
  const target = path.resolve(out), relative = path.relative(root, target);
  if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)) ||
      !path.relative(target, root).startsWith('..' + path.sep))
    throw new Error('Choose an output outside the source repository and its parents');
  let exists = false;
  try { await access(target); exists = true; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (exists) throw new Error('Output already exists; choose a fresh directory');
  let verified = null;
  if (firmware || checksums || version) {
    if (!firmware || !checksums || !/^\d+\.\d+\.\d+(?:-beta\.\d+)?(?:-terror\.\d+)?$/.test(version || ''))
      throw new Error('--firmware, --checksums and --version must be supplied together');
    // Terror Studio releases: TerrorStudio_GP5_<version>.bin; an optional -terror.N names our build of that Frost version.
    const name = `TerrorStudio_GP5_${version}.bin`, base = version.replace(/-terror\.\d+$/, '');
    if (path.basename(firmware) !== name) throw new Error('Release filename must match the requested version');
    const bytes = new Uint8Array(await readFile(firmware));
    const { id, sha } = await identifyVerified(bytes);
    if (id.kind !== 'frost' || id.version !== base || id.lines.map(x => x.name).join(',') !== 'dsp,dsp-data,app')
      throw new Error('Release firmware identity, version or sections do not match');
    const rows = (await readFile(checksums, 'utf8')).split(/\r?\n/).filter(Boolean)
      .map(line => /^([a-fA-F0-9]{64})\s+\*?(.+)$/.exec(line));
    const matches = rows.filter(row => row && row[2] === name);
    if (matches.length !== 1 || matches[0][1].toLowerCase() !== sha)
      throw new Error('Release firmware checksum is missing, duplicated or mismatched');
    verified = { name, bytes, sha };
  }
  await mkdir(target, { recursive: true });
  await cp(path.join(root, 'web'), target, { recursive: true });
  await writeFile(path.join(target, '.nojekyll'), '');
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) await cp(path.join(root, name), path.join(target, name));
  const manifest = JSON.parse(await readFile(path.join(target, 'firmware/manifest.json'), 'utf8'));
  const entry = manifest.find(row => row.id === 'frost');
  if (!entry) throw new Error('Frost manifest entry missing');
  if (verified) {
    await writeFile(path.join(target, 'firmware', verified.name), verified.bytes);
    Object.assign(entry, { version, file: verified.name, sha256: verified.sha });
  } else Object.assign(entry, { file: '', sha256: '' });
  await writeFile(path.join(target, 'firmware/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const offline = await writeOffline(target);
  return { output: target, firmware: verified?.name ?? null, sha256: verified?.sha ?? null, offline };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const options = {}, names = { '--out': 'out', '--firmware': 'firmware', '--checksums': 'checksums', '--version': 'version' };
    for (let i = 2; i < process.argv.length; i += 2) {
      if (!names[process.argv[i]] || !process.argv[i + 1]) throw new Error('Expected --out DIR [--firmware BIN --checksums FILE --version VERSION]');
      options[names[process.argv[i]]] = process.argv[i + 1];
    }
    console.log(JSON.stringify(await preparePages(options)));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
