// The site kept on the device (web/sw.js, web/offline.js, tools/prepare_pages.mjs): the staged worker lists every file the
// page can ask for, fills its cache before use, serves it with the network gone, refuses a file of another build, copies
// what did not change; and which input is the guitar on Android (web/guitar_input.js). No browser, no network.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { preparePages, writeOffline } from '../../tools/prepare_pages.mjs';
import { keepOffline } from '../../web/offline.js';
import { guitarInput, openGuitar } from '../../web/guitar_input.js';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'terror-offline-')), out = path.join(tmp, 'site'), BASE = 'https://example.test/terror-studio/';
try {
  const staged = await preparePages({ out }), source = await fs.readFile(path.join(out, 'sw.js'), 'utf8');
  const files = JSON.parse(/FILES = (\{.*\});/.exec(source)[1]);
  assert.equal(Object.keys(files).length, staged.offline.files);
  // Every module, style, sample and picture is listed; the firmware, the worker itself and the notes are not.
  for (const f of ['index.html', 'app.js', 'train.js', 'harmony_view.js', 'study_view.js', 'looper_worklet.js', 'onset_worklet.js', 'lang/pt-BR.js', 'effects.json', 'drums/kick.flac', 'convert_worker.js', 'converter/nam.js', 'converter/grad_worker.js', 'app.webmanifest', 'app_icon_192.png', 't3k-callback.html']) assert.ok(files[f], f);
  for (const f of Object.keys(files)) assert.ok(f !== 'sw.js' && !f.startsWith('firmware/') && !/\.md$|LICENSE|nojekyll/.test(f), f);
  for (const f of Object.keys(files)) if (/\.(js|html|css)$/.test(f)) {
    const text = await fs.readFile(path.join(out, f), 'utf8'), dir = path.posix.dirname(f);
    for (const m of text.matchAll(/(?:from |import\(|new URL\()'(\.[^'?`$]+\.js)/g)) assert.ok(files[path.posix.join(dir, m[1])], `${f} asks for ${m[1]}, which is not kept`);
    for (const m of text.matchAll(/(?:src|href)="([a-z][\w./-]*\.(?:css|js|png|svg|webmanifest))/g)) if (f === 'index.html') assert.ok(files[m[1]], `index.html asks for ${m[1]}`);
  }

  // A worker in a small imitation of the browser: caches shared by the builds, a network that can be cut or wrong.
  const stores = new Map(), net = { on: true, count: 0, wrong: '' };
  const cacheOf = m => ({ match: async u => m.get(String(u.url || u))?.clone(), put: async (u, r) => { m.set(String(u), r); } });
  const caches = { open: async n => { if (!stores.has(n)) stores.set(n, new Map()); return cacheOf(stores.get(n)); }, keys: async () => [...stores.keys()], delete: async n => stores.delete(n) };
  const serve = async (dir, req) => {
    const url = new URL(String(req.url || req)); net.count++;
    if (!net.on) throw new TypeError('Failed to fetch');
    if (!url.href.startsWith(BASE)) return new Response('', { status: 404 });
    const name = url.pathname.slice(new URL(BASE).pathname.length) || 'index.html';
    try { return new Response(name === net.wrong ? 'other' : await fs.readFile(path.join(dir, name))); } catch { return new Response('', { status: 404 }); }
  };
  const start = async dir => {
    const on = {}, self = { location: new URL('sw.js', BASE), addEventListener: (t, f) => { on[t] = f; }, skipWaiting() { self.skipped = true; }, registration: { unregister: async () => { self.gone = true; } } };
    vm.runInNewContext(await fs.readFile(path.join(dir, 'sw.js'), 'utf8'), { self, caches, URL, Response, Headers, AbortSignal, crypto, console, fetch: r => serve(dir, r), Object, Promise, JSON, Error, Set, Array, Uint8Array });
    const run = (type, extra = {}) => { let p = null; on[type]({ ...extra, waitUntil: x => { p = x; }, respondWith: x => { p = x; } }); return p; };
    return { self, install: () => run('install'), activate: () => run('activate'), get: (u, method = 'GET') => run('fetch', { request: { url: new URL(u, BASE).href, method } }) };
  };

  // An install cut short keeps what arrived; a file of another build stops it; the next attempt goes on and finishes.
  net.wrong = 'train.js';
  let w = await start(out); await assert.rejects(w.install(), /train\.js: not the file of this build/);
  net.wrong = ''; net.count = 0; await w.install(); const second = net.count; await w.activate();
  assert.ok(second < staged.offline.files, 'the files already here are not downloaded again');
  net.on = false;
  for (const u of ['', '#harmony', '?diag=1', 'app.js?v=1.14.0', 'drums/kick.flac', 'lang/pt-BR.js?v=1.14.0']) assert.equal((await w.get(u)).status, 200, u || 'the page');
  assert.equal(Buffer.compare(Buffer.from(await (await w.get('train.js?v=1.14.0')).arrayBuffer()), await fs.readFile(path.join(out, 'train.js'))), 0);
  assert.equal(w.get('firmware/manifest.json'), null, 'the firmware is always read from the network');
  assert.equal(w.get('app.js', 'POST'), null); assert.equal(w.get('https://api.example.test/x'), null);
  const css = await w.get('https://fonts.googleapis.com/css2?family=Inter'); assert.equal(css.status, 200); assert.equal(await css.text(), '');   // never blocks the page

  // A new version: only the changed file is downloaded, and the old one goes away once it is in use.
  net.on = true; await fs.appendFile(path.join(out, 'train.js'), '\n// new\n'); await fs.writeFile(path.join(out, 'sw.js'), await fs.readFile(new URL('../../web/sw.js', import.meta.url)));
  const next = await writeOffline(out); assert.notEqual(next.build, staged.offline.build);
  const w2 = await start(out); net.count = 0; await w2.install(); assert.ok(net.count <= 2, `${net.count} downloads for one changed file (and the letters)`);
  assert.equal((await caches.keys()).filter(k => k.startsWith('terror-site-')).length, 2);
  await w2.activate(); assert.equal((await caches.keys()).filter(k => k.startsWith('terror-site-')).length, 1); net.on = false;
  assert.match(await (await w2.get('train.js?v=1.14.0')).text(), /\/\/ new/);
  // The source folder's worker (no list) removes itself and what was kept.
  await fs.copyFile(new URL('../../web/sw.js', import.meta.url), path.join(out, 'sw.js')); const w3 = await start(out);
  await w3.install(); await w3.activate(); assert.ok(w3.self.skipped && w3.self.gone); assert.equal((await caches.keys()).length, 0); assert.equal(w3.get('app.js'), null);
} finally { await fs.rm(tmp, { recursive: true, force: true }); }

// The page's side: nothing on localhost; the first time says it is saved; a new version waits for the next load when the
// page is in use, and is taken at once when nobody touched it, never twice in a row.
{
  const target = () => { const on = {}; return { addEventListener: (t, f) => { (on[t] ||= []).push(f); }, fire: t => (on[t] || []).forEach(f => f()) }; };
  const page = async ({ host = 'example.test', search = '', controller = null, active = null, waiting = null, touched = false, store = new Map() } = {}) => {
    const sw = Object.assign(target(), { controller, registered: 0 }), reg = Object.assign(target(), { active, waiting, installing: null }), said = [], notes = []; let loads = 0;
    sw.register = async () => { sw.registered++; return reg; };
    const got = await keepOffline({ toast: t => said.push(t), note: s => notes.push(s), nav: { serviceWorker: sw, userActivation: { hasBeenActive: touched } }, loc: { hostname: host, search, reload: () => { loads++; } }, store: { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) } });
    const worker = () => Object.assign(target(), { state: 'installing', sent: [], postMessage(m) { this.sent.push(m); } });
    return { sw, reg, said, notes, got, worker, loads: () => loads, store };
  };
  assert.equal((await page({ host: 'localhost' })).got, null); assert.equal((await page({ host: 'localhost', search: '?offline' })).sw.registered, 1);
  const first = await page(), a = first.worker(); first.reg.installing = a; first.reg.fire('updatefound');
  for (const s of ['installed', 'activated']) { a.state = s; a.fire('statechange'); }
  assert.deepEqual(first.notes, ['saving', 'saved']); assert.match(first.said[0], /^Site saved/); assert.equal(first.loads(), 0);
  for (const touched of [true, false]) {
    const p = await page({ controller: {}, active: {}, touched }), b = p.worker(); p.reg.installing = b; p.reg.fire('updatefound'); b.state = 'installed'; b.fire('statechange');
    assert.equal(b.sent.length, touched ? 0 : 1); assert.equal(p.said.length, touched ? 1 : 0);
    if (!touched) { p.sw.fire('controllerchange'); assert.equal(p.loads(), 1); const w = { sent: 0, postMessage() { this.sent++; } }; await page({ controller: {}, active: {}, waiting: w, store: p.store }); assert.equal(w.sent, 0); }
  }
  const w = { sent: 0, postMessage() { this.sent++; } }; await page({ controller: {}, active: {}, waiting: w, touched: true }); assert.equal(w.sent, 1, 'a version left waiting is used when the page loads');
}

// The guitar: by name on a computer, the USB input on Android, never another microphone chosen by mistake.
{
  const d = (deviceId, label, kind = 'audioinput') => ({ deviceId, label, kind }), pc = [d('default', 'Default - Microphone'), d('m', 'Microphone'), d('g', 'Line (2- GP-5 Open FW)'), d('u', 'USB camera')], tab = [d('default', 'Padrão'), d('1', 'Viva-voz'), d('5', 'Áudio USB'), d('o', 'USB', 'audiooutput')];
  assert.equal(guitarInput(pc, false).deviceId, 'g'); assert.equal(guitarInput(pc.filter(x => x.deviceId !== 'g'), false), null);
  assert.equal(guitarInput(tab, true).deviceId, '5'); assert.equal(guitarInput(tab, false), null); assert.equal(guitarInput(tab.slice(0, 2), true), null);
  const media = (list, fallback) => { const open = [], stopped = []; return { open, stopped, enumerateDevices: async () => list, getUserMedia: async ({ audio }) => { const id = audio.deviceId?.exact ?? fallback; if (!list.some(x => x.deviceId === id)) throw Object.assign(new Error('gone'), { name: 'OverconstrainedError' }); open.push(id); const t = { getSettings: () => ({ deviceId: id }), stop: () => stopped.push(id) }; return { id, getTracks: () => [t], getAudioTracks: () => [t] }; } }; };
  let m = media(tab, 'default'); assert.equal((await openGuitar('', {}, m, true)).id, '5'); assert.deepEqual(m.stopped, ['default']);
  m = media(pc, 'm'); assert.equal((await openGuitar('u', {}, m, false)).id, 'u'); assert.deepEqual(m.open, ['u']);          // the choice made on the Looper page
  m = media(pc, 'm'); assert.equal((await openGuitar('unplugged', {}, m, false)).id, 'g');
  m = media(pc, 'g'); assert.equal((await openGuitar('', {}, m, false)).id, 'g'); assert.deepEqual(m.stopped, []);
}
console.log('Offline copy, updates and the guitar input checks passed');
