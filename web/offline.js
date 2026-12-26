// Keeps the published site on the device (sw.js), so it opens without internet, and says so on the About page. A new
// version is downloaded in the background: it is used at once when nobody has touched the page yet, otherwise the next
// time the page loads. On localhost nothing is kept (the source changes all the time), except with ?offline in the address.
const RELOADED = 'terror.offline.reloaded';

/** hooks: toast(text, kind), note(state) with state 'saving' | 'saved' | 'failed'. Returns the registration or null. */
export async function keepOffline({ toast, note, nav = navigator, loc = location, store = sessionStorage } = {}) {
  if (!nav.serviceWorker) return null;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname) && !new URLSearchParams(loc.search).has('offline')) return null;
  const sw = nav.serviceWorker, seen = new WeakSet();
  const apply = worker => {
    if (Date.now() - Number(store.getItem(RELOADED) || 0) < 15000) return false;   // never twice in a row
    sw.addEventListener('controllerchange', () => { store.setItem(RELOADED, String(Date.now())); loc.reload(); }, { once: true });
    worker.postMessage('apply');
    return true;
  };
  const watch = worker => {
    if (!worker || seen.has(worker)) return;
    seen.add(worker);
    const first = !sw.controller;
    if (first) note?.('saving');
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && !first) { if (nav.userActivation?.hasBeenActive || !apply(worker)) toast?.('A new version of the site is ready. It opens the next time you load the page.', 'ok'); }
      else if (worker.state === 'activated' && first) { note?.('saved'); toast?.('Site saved on this device: it now opens without internet.', 'ok'); }
      else if (worker.state === 'redundant' && first) note?.('failed');
    });
  };
  try {
    const reg = await sw.register('sw.js', { updateViaCache: 'none' });
    if (reg.active) note?.('saved');
    if (reg.waiting && sw.controller && apply(reg.waiting)) return reg;
    reg.addEventListener('updatefound', () => watch(reg.installing));
    watch(reg.installing);
    return reg;
  } catch { note?.(sw.controller ? 'saved' : 'failed'); return null; }
}

/** The About page's panel: what is kept, and the button to put the site on the home screen while the browser offers it. */
export function offlinePanel(root, { win = globalThis } = {}) {
  const say = root.querySelector('[data-role="state"]'), add = root.querySelector('[data-role="add"]');
  let offer = null;
  win.addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; add.hidden = false; });
  win.addEventListener('appinstalled', () => { offer = null; add.hidden = true; });
  add.onclick = async () => { const e = offer; offer = null; add.hidden = true; await e?.prompt(); };
  // Opened from the home screen: ask the browser not to clear what is kept when the device runs short of space.
  if (win.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches) win.navigator.storage?.persist?.().catch(() => {});
  const texts = {
    saving: 'Saving the site on this device…',
    saved: 'Saved on this device: it opens without internet.',
    failed: 'Not saved on this device yet. Open the site again with internet.',
  };
  return state => { say.textContent = texts[state] || ''; say.dataset.state = state; };
}
