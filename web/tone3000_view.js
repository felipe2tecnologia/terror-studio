// TONE3000 inside the studio (tone3000.js). The account is connected once, in a small TONE3000 window (quick when
// already signed in there). From then on the catalog is browsed natively in a panel of the studio: Trending (by gear),
// New, Favorites and Downloaded, as cards; a tone opens as a sheet with only the models the GP-5 can load, each with
// one button that sends it through the same import as a dropped file. Text search over the whole catalog is TONE3000's
// own Select flow (the API keeps search for commercial apps). Creator, license and "Powered by TONE3000" are shown
// wherever a tone is, as TONE3000's design requirements ask.
import * as T from './tone3000.js?v=1.14.0';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const own = (tag, cls, text) => { const e = el(tag, cls, text); e.dataset.i18nSkip = ''; return e; };   // names people wrote
const link = (href, cls, text) => { const a = el('a', cls, text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
const count = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n ?? 0);
const AMP_GEARS = [['amp-cab', 'Amp + Cab'], ['amp', 'Amp head'], ['pedal', 'Pedal']];
const TABS = [['trending', 'Trending'], ['latest', 'New'], ['favorited', 'Favorites'], ['downloaded', 'Downloaded']];
const EMPTY = {
  trending: 'No trending tone the GP-5 can load right now.',
  latest: 'No new tone the GP-5 can load right now.',
  favorited: 'No favorites the GP-5 can load yet. Favorite tones on TONE3000 and they show up here.',
  downloaded: 'Nothing downloaded yet that the GP-5 can load.',
};
const ERRORS = {
  not_configured: ['TONE3000 is not set up on this copy of the site yet', 'The integration needs the site\'s TONE3000 key. Meanwhile, download a capture or IR on tone3000.com and drop the file here.'],
  popup_blocked: ['The TONE3000 window was blocked', 'Allow pop-ups for this site in the browser (icon in the address bar), then try again.'],
  state_mismatch: ['The sign-in could not be confirmed', 'Try again. If it keeps happening, close other TONE3000 windows first.'],
  access_denied: ['Access was not allowed', 'TONE3000 did not allow the studio to read your selection. Try again and allow it.'],
  rate_limited: ['TONE3000 is busy', 'Too many requests in a short time. Wait a minute and try again.'],
  not_connected: ['Your TONE3000 session ended', 'Connect again: it only takes your email.'],
  download: ['The file could not be downloaded here', 'Open the tone on TONE3000, download the file and drop it on this page.'],
};

export class Tone3000View {
  /** hooks: take(kind, file, credit, name) puts a downloaded file into the import; toast(text, kind). */
  constructor(hooks) { this.hooks = hooks; this.kind = 'amps'; this.dlg = null; this.tab = 'trending'; this.gear = 'amp-cab'; }

  /** The entry point of every TONE3000 button: kind 'amps' (NAM captures) or 'cabs' (IRs). */
  open(kind) {
    this.kind = kind === 'cabs' ? 'cabs' : 'amps';
    if (!T.clientId()) return this.problem('not_configured');
    if (T.connected()) return this.browse();
    this.welcome();
  }

  // ---- the dialog shell: one at a time, TONE3000 branding on top, Powered by TONE3000 below ----
  shell(title, variant = '') {
    this.dlg?.close(); this.dlg?.remove();
    const d = el('dialog', 't3k' + (variant ? ' t3k-' + variant : '')); d.setAttribute('aria-label', title);
    const head = el('div', 't3khead');
    const brand = link('https://www.tone3000.com', 't3kbrand'); brand.title = 'TONE3000';
    const logo = el('img'); logo.src = 't3k.svg'; logo.alt = 'TONE3000'; brand.append(logo);
    head.append(brand, el('span', 't3kgap'));
    if (T.connected()) {
      head.append(el('span', 't3kme', 'Connected'), button('btn ghost small', 'Disconnect', () => {
        T.disconnect(); this.hooks.toast?.('TONE3000 disconnected from this browser.'); this.close();
      }));
      head.lastChild.title = 'Forget the TONE3000 sign-in on this browser';
    }
    const x = button('t3kx', '✕', () => this.close()); x.setAttribute('aria-label', 'Close'); head.append(x);
    const body = el('div', 't3kbody');
    const foot = el('div', 't3kfoot');
    foot.append(el('span', 't3kscope', this.kind === 'cabs' ? 'Cabinet IRs for the GP-5' : 'NAM A2 captures: the ones the GP-5 converts'), el('span', 't3kgap'),
      link('https://www.tone3000.com', 't3kpowered', 'Powered by TONE3000'));
    d.append(head, body, foot);
    d.addEventListener('close', () => { if (this.dlg === d) { this.dlg = null; d.remove(); this.ctrl?.abort(); } });
    document.body.append(d); d.showModal(); this.dlg = d;
    return body;
  }
  close() { const d = this.dlg; this.dlg = null; d?.close(); d?.remove(); this.ctrl?.abort(); }
  /** A small TONE3000 window (connecting, or searching the whole catalog); the panel waits and can cancel it. */
  windowFlow(run) { this.ctrl?.abort(); const ctrl = new AbortController(); this.ctrl = ctrl; return { ctrl, promise: run(ctrl.signal) }; }

  // ---- not connected yet: what TONE3000 is, and one button to connect ----
  welcome() {
    const b = this.shell('TONE3000');
    b.classList.add('t3kintro');
    b.append(el('h2', '', 'Thousands of free tones, straight to your GP-5'),
      el('p', 't3klead', 'TONE3000 is the largest library of amp captures and cabinet IRs, shared by players around the world. Connect once and browse it right here in the studio.'));
    const steps = el('ol', 't3ksteps');
    for (const [t, s] of [['Connect once with your email', 'A small TONE3000 window asks for your email and a 6-digit code. No password. If you are already signed in there, it closes by itself.'],
      ['Browse right here', 'Trending, new tones, your favorites and downloads, inside the studio. Only what the GP-5 can load.'],
      ['Use it on the GP-5', 'The file comes straight in: amp captures are converted, IRs are ready at once. Then write it to the pedal.']]) {
      const li = el('li'); li.append(el('b', '', t), el('span', '', s)); steps.append(li);
    }
    b.append(steps, el('p', 't3knote', 'Only NAM A2 captures can be converted for the GP-5; older A1 captures are left out. Each tone keeps its creator\'s name and license.'));
    const go = button('btn primary', 'Connect TONE3000', () => this.connect());
    const row = el('div', 't3kactions'); row.append(button('btn ghost', 'Not now', () => this.close()), go); b.append(row); go.focus();
  }
  connect() {
    const { ctrl, promise } = this.windowFlow(signal => T.connectAccount({ signal }));   // opened inside the click
    const b = this.shell('TONE3000'); this.ctrl = ctrl;
    b.classList.add('t3kwait');
    b.append(el('div', 't3kspin'), el('h2', '', 'Connecting to TONE3000'),
      el('p', 't3klead', 'Sign in in the small TONE3000 window (your email and a 6-digit code). If you are already signed in, it closes by itself.'),
      button('btn ghost', 'Cancel', () => this.close()));
    promise.then(r => {
      if (ctrl !== this.ctrl) return;
      if (r.connected) { this.hooks.toast?.('TONE3000 connected.', 'ok'); return this.browse(); }
      if (this.dlg) this.welcome();
    }).catch(err => { if (ctrl === this.ctrl) this.problem(err.code || 'request_failed', err); });
  }

  // ---- the native browser: tabs, gear filter, cards; a tone opens in the same panel ----
  browse() {
    const b = this.shell('TONE3000', 'wide');
    const top = el('div', 't3ktop'), tabs = el('div', 't3ktabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, label] of TABS) {
      const t = button('', label, () => { this.tab = k; this.render(); }); t.dataset.k = k; t.setAttribute('role', 'tab'); tabs.append(t);
    }
    const search = button('btn t3kexplore', 'Search the full catalog ↗', () => this.searchFull());
    search.title = 'Opens TONE3000\'s search in a small window; the tone you pick comes back here';
    top.append(tabs, el('span', 't3kgap'), search);
    this.chips = el('div', 't3kchips');
    this.banner = el('div', 't3kbanner'); this.banner.hidden = true;
    this.pane = el('div', 't3kpane');
    b.append(top, this.chips, this.banner, this.pane);
    this.render();
  }
  render() {
    const tabs = this.dlg?.querySelector('.t3ktabs'); if (!tabs) return;
    for (const t of tabs.children) t.setAttribute('aria-selected', String(t.dataset.k === this.tab));
    this.chips.replaceChildren();
    this.chips.hidden = !(this.tab === 'trending' && this.kind === 'amps');
    if (!this.chips.hidden) for (const [g, label] of AMP_GEARS) {
      const c = button('t3kchip', label, () => { this.gear = g; this.render(); }); c.setAttribute('aria-pressed', String(this.gear === g)); this.chips.append(c);
    }
    this.list(this.pane, this.tab);
  }
  async list(pane, which) {
    const ask = Symbol(); this.asking = ask;
    pane.replaceChildren(el('div', 't3kspin'));
    try {
      const gear = which === 'trending' ? (this.kind === 'cabs' ? 'cab' : this.gear) : '';
      const tones = await T.library(which, this.kind, gear);
      if (this.asking !== ask) return;
      pane.replaceChildren();
      if (!tones.length) {
        pane.append(el('p', 't3kempty', EMPTY[which]), button('btn ghost small', 'Search the full catalog ↗', () => this.searchFull()));
        return;
      }
      const grid = el('div', 't3kgrid');
      for (const t of tones) grid.append(this.card(t, () => this.tone(t.id)));
      pane.append(grid);
    } catch (err) { if (this.asking === ask) pane.replaceChildren(this.inlineError(err)); }
  }
  /** One tone in the panel, with a way back to the list. */
  tone(id) {
    this.chips.hidden = true;
    const back = button('t3kback', '← Back to the list', () => this.render());
    this.pane.replaceChildren(back);
    const box = el('div'); this.pane.append(box);
    this.showTone(box, id);
    this.pane.scrollTop = 0;
  }
  /** TONE3000's own search (the Select flow) in a small window; the chosen tone opens here. */
  searchFull() {
    const inPanel = !!this.pane && this.dlg?.classList.contains('t3k-wide');
    const { ctrl, promise } = this.windowFlow(signal => T.selectTone(this.kind, { signal }));
    if (inPanel) {
      this.banner.hidden = false;
      this.banner.replaceChildren(el('span', 't3kspin small'), el('span', '', 'Search and pick a tone in the TONE3000 window. It opens here when you choose.'), el('span', 't3kgap'),
        button('btn ghost small', 'Cancel', () => { ctrl.abort(); this.banner.hidden = true; }));
    }
    promise.then(r => {
      if (ctrl !== this.ctrl) return;
      if (this.banner) this.banner.hidden = true;
      if (!r.toneId) return;
      if (!this.dlg?.classList.contains('t3k-wide')) this.browse();
      this.tone(r.toneId);
    }).catch(err => { if (ctrl === this.ctrl) this.problem(err.code || 'request_failed', err); });
  }

  problem(code, err) {
    const [title, text] = ERRORS[code] || ['TONE3000 did not answer', `Check the internet connection and try again${err?.status ? ` (error ${err.status})` : ''}.`];
    const b = this.shell(title);
    b.classList.add('t3kintro');
    b.append(el('h2', '', title), el('p', 't3klead', text));
    const row = el('div', 't3kactions');
    if (code === 'not_configured' || code === 'download') row.append(link('https://www.tone3000.com', 'btn ghost', 'Open tone3000.com'));
    if (code === 'not_connected') row.append(button('btn primary', 'Connect TONE3000', () => this.connect()));
    else if (code !== 'not_configured') row.append(button('btn primary', 'Try again', () => this.open(this.kind)));
    row.append(button('btn ghost', 'Close', () => this.close()));
    b.append(row);
  }

  /** A tone in a list: picture, title, creator, gear and format, downloads. */
  card(t, onclick) {
    const c = button('t3kcard', null, onclick);
    const pic = el('span', 't3kcardpic'); pic.append(this.picture(t, 't3kthumb')); c.append(pic);
    const info = el('span', 't3kcardinfo');
    const stats = el('span', 't3kcardstats', `↓ ${count(t.downloads_count)}   ★ ${count(t.favorites_count)}`);
    info.append(own('b', '', t.title), this.creator(t.user, false), this.badges(t, false), stats);
    c.append(info); return c;
  }
  picture(t, cls) {
    const img = el('img', cls); img.alt = ''; img.loading = 'lazy';
    if (t.images?.[0]) img.src = t.images[0]; else { img.src = 't3k.svg'; img.classList.add('t3knoimg'); }
    return img;
  }
  creator(u, linked = true) {
    const s = el(linked && u?.url ? 'a' : 'span', 't3kcreator');
    if (linked && u?.url) { s.href = u.url; s.target = '_blank'; s.rel = 'noopener'; }
    if (u?.avatar_url) { const a = el('img', 't3kavatar'); a.src = u.avatar_url; a.alt = ''; s.append(a); }
    else s.append(el('span', 't3kavatar t3kinitial', (u?.username || '?').slice(0, 1).toUpperCase()));
    s.append(own('span', '', T.creatorName(u)));
    if (u?.is_verified) { const v = el('span', 't3kverified', '✓'); v.title = 'Verified creator'; s.append(v); }
    return s;
  }
  badges(t, withLicense = true) {
    const row = el('span', 't3kbadges');
    row.append(el('span', 't3kbadge', T.GEAR[t.gear] || t.gear), el('span', 't3kbadge t3kfmt', T.FORMAT[t.format] || t.format));
    if (withLicense && t.license) row.append(el('span', 't3kbadge t3klic', T.LICENSE[t.license] || t.license));
    return row;
  }

  /** The tone: picture, title, creator, gear, format, license, description and its usable models. */
  async showTone(pane, id) {
    pane.append(el('div', 't3kspin'));
    let tone, models;
    try { tone = await T.getTone(id); models = tone.format === 'ir' || tone.format === 'nam' ? await T.compatibleModels(tone) : []; }
    catch (err) { pane.replaceChildren(this.inlineError(err)); return; }
    pane.replaceChildren();
    const hero = el('div', 't3khero');
    hero.append(this.picture(tone, 't3kpic'));
    const info = el('div', 't3kinfo');
    info.append(own('h2', 't3ktitle', tone.title), this.creator(tone.user), this.badges(tone));
    const stats = el('div', 't3kstats');
    stats.append(el('span', '', `↓ ${count(tone.downloads_count)}`), el('span', '', `★ ${count(tone.favorites_count)}`), link(tone.url, 't3kview', 'Listen and see it on TONE3000 ↗'));
    info.append(stats); hero.append(info); pane.append(hero);
    if (tone.description) {
      const d = own('p', 't3kdesc', tone.description);
      pane.append(d);
      if (tone.description.length > 220) { const more = button('t3kmore', 'More', () => { d.classList.toggle('open'); more.textContent = d.classList.contains('open') ? 'Less' : 'More'; }); pane.append(more); }
    }
    const kindOf = tone.format === 'ir' ? 'cabs' : 'amps';
    const head = el('div', 't3kmodelshead');
    head.append(el('h3', '', kindOf === 'cabs' ? 'Impulse responses' : 'Captures the GP-5 can convert'), el('span', 't3kcount', String(models.length)));
    pane.append(head);
    if (!models.length) {
      pane.append(el('p', 't3kempty', tone.format === 'nam' ? 'This tone only has older NAM A1 captures, which the GP-5 cannot convert yet. Choose another tone.' : 'This tone has nothing the GP-5 can load.'));
      return;
    }
    const list = el('div', 't3kmodels');
    for (const m of models) {
      const row = el('div', 't3kmodel');
      const name = el('span', 't3kmname'); name.append(own('b', '', m.name));
      if (m.size) name.append(el('span', 't3kbadge', m.size));
      const use = button('btn primary small', kindOf === 'cabs' ? 'Use this IR' : 'Use this capture', () => this.use(tone, m, models.length > 1, use));
      row.append(name, use); list.append(row);
    }
    pane.append(list);
  }

  async use(tone, model, several, btn) {
    for (const b of this.dlg?.querySelectorAll('.t3kmodel button') || []) b.disabled = true;
    btn.textContent = 'Downloading…';
    try {
      const file = await T.download(model, tone);
      const credit = { title: tone.title, creator: T.creatorName(tone.user), url: tone.url, license: T.LICENSE[tone.license] || tone.license || '' };
      const kind = tone.format === 'ir' ? 'cabs' : 'amps';
      this.close();
      this.hooks.take(kind, file, credit, T.pedalName(tone, model, several));
    } catch (err) {
      if (err?.code === 'not_connected' || err?.code === 'rate_limited') return this.problem(err.code, err);
      const b = this.shell('TONE3000'); b.classList.add('t3kintro');
      b.append(el('h2', '', ERRORS.download[0]), el('p', 't3klead', ERRORS.download[1]));
      const row = el('div', 't3kactions'); row.append(link(tone.url, 'btn primary', 'Open the tone on TONE3000'), button('btn ghost', 'Close', () => this.close())); b.append(row);
    }
  }
  inlineError(err) {
    const [title, text] = ERRORS[err?.code] || ['TONE3000 did not answer', 'Check the internet connection and try again.'];
    const box = el('div', 't3kerror'); box.append(el('b', '', title), el('span', '', text));
    if (err?.code === 'not_connected') box.append(button('btn primary small', 'Connect TONE3000', () => this.connect()));
    return box;
  }
}
