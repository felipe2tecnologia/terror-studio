// The site kept on the device, so it opens without internet (a tablet with the GP-5 when the power is out). A service
// worker: offline.js registers it on the published site only. tools/prepare_pages.mjs writes the next line when it stages
// the site: the build and every file with the start of its SHA-256. Without it (the source folder) this worker removes itself.
const BUILD = 'source', FILES = {};

// One cache a build, filled completely before that build is used: pages never mix the modules of two versions. A file
// that did not change is copied from the build already here, so an update downloads only what is new.
const PREFIX = 'terror-site-', NAME = PREFIX + BUILD, LIST = '__files', FONTS = 'terror-fonts';
const scope = new URL('./', self.location).href, base = new URL(scope).pathname, any = { ignoreVary: true };
const isFont = host => host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
const empty = () => !Object.keys(FILES).length;

async function sha(bytes) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16); }

async function save() {
  const cache = await caches.open(NAME), older = [];
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== NAME) {
    const c = await caches.open(key), list = await c.match(scope + LIST, any);
    if (list) older.push({ c, list: await list.json() });
  }
  const names = Object.keys(FILES);
  const one = async name => {
    const url = scope + name;
    if (await cache.match(url, any)) return;                       // here since an attempt that was cut short
    for (const o of older) if (o.list[name] === FILES[name]) { const r = await o.c.match(url, any); if (r) return cache.put(url, r); }
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    if (await sha(await r.clone().arrayBuffer()) !== FILES[name]) throw new Error(`${name}: not the file of this build`);
    await cache.put(url, r);
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (names.length) await one(names.shift()); }));
  await cache.put(scope + LIST, new Response(JSON.stringify(FILES), { headers: { 'Content-Type': 'application/json' } }));
  await saveFonts(cache).catch(() => {});                          // without them the page uses the device's own letters
}
/** The page's Google Fonts: the style sheet and the files for Latin letters. */
async function saveFonts(cache) {
  const html = await (await cache.match(scope + 'index.html', any)).text(), href = /https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/.exec(html)?.[0].replace(/&amp;/g, '&');
  if (!href) return;
  const fonts = await caches.open(FONTS);
  if (await fonts.match(href, any)) return;
  const r = await fetch(href); if (!r.ok) return;
  const css = await r.clone().text(), latin = [...css.matchAll(/\/\* latin \*\/[^}]*url\((https:[^)]+)\)/g)].map(m => m[1]);
  await Promise.all([...new Set(latin)].map(async u => { const f = await fetch(u); if (f.ok) await fonts.put(u, f); }));
  await fonts.put(href, r);
}

self.addEventListener('install', event => event.waitUntil(empty() ? self.skipWaiting() : save()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if ((key.startsWith(PREFIX) && key !== NAME) || (empty() && (key === NAME || key === FONTS))) await caches.delete(key);
  if (empty()) await self.registration.unregister();
})()));
self.addEventListener('message', event => { if (event.data === 'apply') self.skipWaiting(); });

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || empty()) return;
  if (url.href.startsWith(scope)) {
    const name = url.pathname.slice(base.length) || 'index.html';
    if (Object.hasOwn(FILES, name)) event.respondWith(kept(name, request));   // anything else (the firmware) stays on the network
  } else if (isFont(url.hostname)) event.respondWith(font(request, url));
});
async function kept(name, request) { return (await (await caches.open(NAME)).match(scope + name, any)) || fetch(request); }
async function font(request, url) {
  const fonts = await caches.open(FONTS), has = await fonts.match(url.href, any);
  if (has) return has;
  try {
    const r = await fetch(request, { signal: AbortSignal.timeout(4000) });
    if (r.ok) await fonts.put(url.href, r.clone());
    return r;
  } catch { return url.hostname === 'fonts.googleapis.com' ? new Response('', { headers: { 'Content-Type': 'text/css' } }) : Response.error(); }
}
