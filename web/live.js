// Live effect editing (firmware/controller/live_host.h, 7E 14..18; 7E 1F order and
// 7E 20 save in slot_editor.h): the pedal's
// editor does the work, so the pedal screen, SAVE and the DSP stay in sync.
// effects.json is generated from the firmware catalog (tools/export_effects.py).
import { gearKind, gearSvg, inkOn, knobSvg, toggleSvg, gearShape, niceName, pedalLayout, knobCells, switchCells, switchY, sliderCells, sliderGeom, eqLabel } from './gear.js?v=1.14.0';
import { isColor, effectColor, colorFace, colorKnobHtml, toggleHtml, displaySvg, sliderXs, switchText, cabSpots, knobLabel } from './color.js?v=1.14.0';
import { keepName } from './i18n.js?v=1.14.0';
import { loadFavorites, saveFavorites, toggleFavorite, sortFavoritesFirst } from './favorites.js?v=1.14.0';
/** "SQUASH on" (Color skins: "Squash on"; short codes such as NR or DST stay as they are). */
const stateText = (eff, on) => `${eff.short.length > 3 ? niceName(eff.short) : eff.short} ${on ? 'on' : 'off'}`;
import { estimate, fits, withType, modeParam, BUDGET, COST } from './load_budget.js?v=1.14.0';
const EMPTY = 255, NAM = 33, STEREO = 7;   // STEREO: the NAM block's dual AMP switch (engine/stereo.h; QUALITY is 6)
const HEADS = new Set([45, 46, 47, 48, 49, 50, 51, 61]);   // native amp heads: two in a row play as a pair
let catalog = null;
export async function loadCatalog() {
  if (!catalog) catalog = await (await fetch('effects.json', { cache: 'no-cache' })).json();
  return catalog;
}
const i16 = (b, o) => { const v = b[o] | (b[o + 1] << 8); return v & 0x8000 ? v - 0x10000 : v; };

export class LiveChain {
  /** ask(payload) -> reply payload or null (pedal.js MidiPedal.ask). */
  constructor(ask) { this.ask = ask; this.revision = null; }
  async chain() {
    const r = await this.ask([0x7e, 0x18]);
    if (!r || r.length < 26) return null;
    // 9-slot work: N slots = (length - 10) / 3 (28 bytes for six, 37 for nine); older replies are six slots.
    const n = r.length >= 37 && (r.length - 10) % 3 === 0 ? (r.length - 10) / 3 : 6, at = 3 + 3 * n;
    this.slotCount = n; this.irSlots = n > 6 ? 42 : 63;
    const rev = (r[at] | (r[at + 1] << 8) | (r[at + 2] << 16) | (r[at + 3] << 24)) >>> 0;
    // beta.12: refusal counter and why (1 CHAIN TOO BIG, 2 DSP LIMIT) after the editable flag.
    return { ready: !!r[2], types: [...r.slice(3, 3 + n)], order: [...r.slice(3 + n, 3 + 2 * n)], enabled: [...r.slice(3 + 2 * n, 3 + 3 * n)], revision: rev, editable: !!r[at + 4],
      refusals: r.length >= at + 7 ? r[at + 5] : null, refused: r.length >= at + 7 ? r[at + 6] : 0 };
  }
  async slot(s) {
    const r = await this.ask([0x7e, 0x14, s]);
    if (!r || r.length < 24) return null;
    const count = r[7], values = []; for (let i = 0; i < count; i++) values.push(i16(r, 8 + 2 * i));
    return { type: r[4], enabled: !!r[5], position: r[6], values };
  }
  async setParam(s, p, v) { const r = await this.ask([0x7e, 0x15, s, p, v & 255, (v >> 8) & 255]); return !!(r && r[2]); }
  async setEnabled(s, on) { const r = await this.ask([0x7e, 0x16, s, on ? 1 : 0]); return !!(r && r[2]); }
  /** Replace block `s`. A queued route can still report ready before the DSP starts rebuilding it.
   *  Wait until editing resumes, then verify the resulting type (an accepted queue can still hit a DSP limit). */
  async setType(s, type, { timeout = 3000, delay = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    const r = await this.ask([0x7e, 0x17, s, type]);
    if (!(r && r[2])) return false;
    for (const until = Date.now() + timeout; Date.now() < until;) {
      const c = await this.chain();
      if (c?.ready && c.editable) return c.types[s] === type;
      await delay(40);
    }
    return false;
  }
  /** order[position] = slot, a permutation of 0..N-1 (7E 1F; Frost 32p or later). */
  async setOrder(order) { const r = await this.ask([0x7e, 0x1f, ...order]); return !!(r && r.length === 3 && r[2] === 1); }
  /** Save the live sound as preset `index` (0..59) named `name` (7E 20, the pedal's PRESETS -> SAVE). */
  async savePreset(index, name, { timeout = 20000, delay = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    if (!Number.isInteger(index) || index < 0 || index >= 60) throw new Error('Preset must be 1–60.');
    const label = [...new TextEncoder().encode((name || '').replace(/[^ -~]/g, '?').slice(0, 16))];
    const r = await this.ask([0x7e, 0x20, index, ...label]);
    if (!r) throw new Error('Saving from the website needs a newer Frost firmware. Save on the pedal: PRESETS → SAVE.');
    if (r[2] !== 1) throw new Error('The pedal is busy and did not start saving. Finish the current operation and try again.');
    const until = Date.now() + timeout;
    do {
      await delay(150);
      const s = await this.ask([0x7e, 0x20]);
      if (s && s.length >= 6 && s[2] === 1 && !s[3]) {
        if (s[4]) throw new Error(s[6] === 5 ? 'The pedal could not write the preset to its storage (storage busy or full). Try again in a moment.'
          : 'The pedal could not read the current sound back to save it (the sound kept changing). Try again in a moment.');
        return true;
      }
    } while (Date.now() < until);
    throw new Error('Saving did not finish. Read the presets again to check the result.');
  }
  async presetStatus() {
    const r = await this.ask([0x7e, 0x1c]);
    if (!r || r.length !== 10 || r[2] !== 1) return null;
    return { current: r[3], queued: r[4], busy: !!r[5], error: r[6], bypass: !!r[7], volume: r[8], ready: !!r[9] };
  }
  async loadPreset(index, { timeout = 15000, delay = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
    if (!Number.isInteger(index) || index < 0 || index >= 60) throw new Error('Preset must be 1–60.');
    if (!await this.presetStatus()) throw new Error('Patch loading needs Frost 0.1.0-beta.2 or newer.');
    // A recall is sent once. Poll completion; never repeat a timed-out load.
    const r = await this.ask([0x7e, 0x1d, index]);
    if (!r || r[2] !== 1) throw new Error('The pedal did not accept the preset. Reconnect and read its current sound.');
    const until = Date.now() + timeout;
    do {
      const s = await this.presetStatus();
      if (!s) throw new Error('Lost contact during preset loading. Reconnect to check the current sound.');
      if (s.queued === 255 && !s.busy) {
        if (s.error === 3) throw new Error('The pedal refused this preset: together its effects would overload the audio processor (DSP LIMIT). Replace a heavy effect (OCTAVE, NAM capture, a high-gain amp head, a reverb) and save it again.');
        if (s.error === 2) throw new Error('The pedal refused this preset: its effects do not fit together in the effect memory of the pedal. Replace one of the larger effects (NAM capture, OBSESS, OCTAVE, amp head, ENVWAH, MOUSE) and save it again.');
        if (s.error) throw new Error('Preset loading failed on the pedal.');
        if (s.current === index && s.ready) return s;
        if (s.current !== index) throw new Error('Another controller changed the preset. Read the pedal again.');
      }
      await delay(100);
    } while (Date.now() < until);
    throw new Error('The pedal is still busy. Exit the tuner or finish the current operation, then read it again.');
  }
  async cab(s) {
    const r=await this.ask([0x7e,0x19,s]);
    if(!r || r.length!==25 || !r[2])return null;
    return {number:r[4],busy:!!r[5],error:!!r[6],exists:!!r[7],override:!!r[24],name:new TextDecoder().decode(r.slice(8,24)).replace(/\0.*$/s,'')};
  }
  async setCab(s,cab) { if(!Number.isInteger(cab) || cab<0 || cab>63)return false;const r=await this.ask([0x7e,0x1a,s,cab]);return !!(r && r[2]); }
  async hasCabControl() { const r=await this.ask([0x7e,0x19,255]);return !!(r && r.length===3 && r[0]===0x7e && r[1]===0x19); }
}

export function formatValue(p, v) {
  if (p.labels) return p.labels[v - p.min] ?? String(v);
  const x = v / p.scale, digits = p.scale >= 100 ? 2 : p.scale >= 10 ? 1 : 0;
  return x.toFixed(digits) + (p.unit ? ' ' + p.unit.toLowerCase().replace('db', 'dB').replace('hz', 'Hz').replace('ms', 'ms') : '');
}

/** Short value for the little knobs on a pedal: 0.8, 200, 12k, -3 (the unit and the full value stay in the title/aria). */
export function compactValue(p, v) {
  if (p.labels) return p.labels[v - p.min] ?? String(v);
  let x = v / p.scale; const hz = /^hz$/i.test(p.unit || '');
  if (hz && Math.abs(x) >= 1000) return `${+(x / 1000).toFixed(Math.abs(x) >= 10000 ? 0 : 1)}k`;
  const a = Math.abs(x);
  return String(a >= 100 ? Math.round(x) : +x.toFixed(a >= 10 ? 1 : 2));
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/**
 * The live editor: a six-block chain strip and an inspector for the selected
 * slot, kept in sync with the pedal by polling 7E 18 / 7E 14.
 * ui: { state(text), edited(), refused(text), lost(), limit(kind), changed(chain) }
 * limit(1 | 2): the pedal refused a chain (CHAIN TOO BIG / DSP LIMIT), as its popup.
 */
export class LiveView extends EventTarget {
  constructor(strip, inspector, ui) {
    super();
    Object.assign(this, { strip, inspector, ui, live: null, timer: null, busy: false, paused: false, misses: 0, selected: null, inspType: null, pending: new Map(), vals: {}, hist: { undo: [], redo: [] } });
    strip.addEventListener('keydown', e => this.key(e));
    try { this.buildStage(); } catch { /* no page around it (tests) */ }
    // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y anywhere on the page (text fields keep their own undo).
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', e => this.histKey(e));
    // A skin change redraws the board (the Color skins have their own gear art and Title Case names).
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('skinchange', () => { if (this.live && this.chainState) this.render(this.chainState); });
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('pointerdown', e => { if (this.moreSlot != null && !e.target?.closest?.('.morepop, .block-more')) this.closeMore(); }, true);
    this.fxCategory = -1; this.fxPage = 0; this.favorites = null;   // fxCategory -2 = the ★ Favorites chip
    this.fxSearch = document.getElementById('fx-search');
    this.fxResults = document.getElementById('fx-results');
    this.fxSearch.addEventListener('input', () => { this.fxPage = 0; this.renderLibrary(); });
    // The library is a dialog over the rig, shown a page at a time (no scrolling list).
    this.fxDialog = document.getElementById('fx-dialog');
    const on = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = fn; };
    on('fx-close', () => this.closeLibrary());
    on('fx-prev', () => { this.fxPage--; this.renderLibrary(); });
    on('fx-next', () => { this.fxPage++; this.renderLibrary(); });
    // Terror dual AMP: the chain's two forms.
    this.modeBox = document.getElementById('chain-mode');
    on('chain-standard', () => this.chainMode(false));
    on('chain-dual', () => this.chainMode(true));
    on('chain-heads', () => this.chainMode('heads'));
    // The chain is sized to the space it has: every block fits, whatever the window.
    if (typeof ResizeObserver === 'function' && strip.parentElement) new ResizeObserver(() => { this.layoutChain(); if (this.fxDialog?.open) this.renderLibrary(); }).observe(strip.parentElement);
  }
  openLibrary() {
    if (!this.fxDialog) { this.fxSearch.focus(); return; }
    if (!this.fxDialog.open) this.fxDialog.showModal();
    this.fxPage = 0; this.renderLibrary(); this.fxSearch.focus();
  }
  closeLibrary() { if (this.fxDialog?.open) this.fxDialog.close(); }
  /** The rig board: INPUT, the blocks in signal order and OUTPUT in one row. */
  buildStage() {
    const strip = this.strip, signal = strip.parentElement;
    if (!signal?.classList) return;
    signal.classList.add('board');
    // The undo/redo/Compare/Save tools sit on the title line, beside the preset switcher.
    const bar = document.querySelector('#view-live .editor-heading .headingbuttons');
    for (const id of ['edit-tools', 'savebox']) { const t = document.getElementById(id); if (bar && t && t.parentElement !== bar) bar.append(t); }
  }
  /** Blocks in the board, sized from the room in it: a pedal is a tall 100 x 175 box, the amp head (as tall as a pedal in
   *  the Color skins) and the cabinet squarer. Under the minimum the row scrolls sideways inside the board instead of squeezing the pedals. */
  layoutChain() {
    const strip = this.strip, row = strip.parentElement, blocks = [...strip.children];
    if (!row || !blocks.length || !row.getBoundingClientRect) return;
    const st = typeof getComputedStyle === 'function' ? getComputedStyle(row) : null;
    const padX = st ? (parseFloat(st.paddingLeft) || 0) + (parseFloat(st.paddingRight) || 0) : 32;
    const padT = st ? parseFloat(st.paddingTop) || 0 : 46, padB = st ? parseFloat(st.paddingBottom) || 0 : 58;
    const ends = [...row.children].filter(e => e !== strip).reduce((t, e) => t + (e.offsetWidth || 0), 0);
    const shape = b => gearShape(b.dataset.kind, b.dataset.size), n = blocks.length;
    const sum = blocks.reduce((t, b) => t + shape(b)[0] * shape(b)[1], 0), tallest = Math.max(...blocks.map(b => shape(b)[1]));
    // Terror: on a computer the nine blocks always fit the board (no sideways scroll); pedals get smaller instead.
    // Phones (900 px and less) keep Frost's minimum and scroll.
    const narrow = typeof innerWidth === 'number' && innerWidth <= 900;
    const W = row.clientWidth - padX - ends - 6, H = row.clientHeight - padT - padB, minU = narrow ? 196 : 80;
    let U = minU, gapPx = 18;
    for (let i = 0; i < 3; i++) {   // the gap follows the pedal size, and the size follows the room left after the gaps
      gapPx = Math.max(14, Math.min(26, Math.round(0.07 * U))) + (isColor() ? Math.round(0.035 * U) : 0);   // room for the jacks on the sides
      U = Math.max(minU, Math.min(H / tallest, (W - gapPx * (n + 1)) / sum, 380));
    }
    row.style.setProperty('--gap', `${gapPx}px`); strip.style.setProperty('--gap', `${gapPx}px`);
    for (const b of blocks) { const [a, h] = shape(b); const w = Math.floor(a * h * U); b.style.width = `${w}px`; b.style.height = `${Math.round(h * U)}px`; b.style.setProperty('--bw', `${w}px`); }
    row.querySelector?.(':scope > svg.cables')?.remove();   // no patch cables between the blocks
  }
  get attached() { return !!this.live; }
  async attach(ask) {
    this.live = new LiveChain(ask); this.pending = new Map(); this.paramWork = null; this.controlDrag = null; this.misses = 0; this.vals = {}; this.clearHistory(); await loadCatalog();
    // Loading a preset replaces the whole chain: what was edited before cannot be undone onto it.
    const load = this.live.loadPreset.bind(this.live), live = this.live;
    live.loadPreset = async (...a) => { try { return await load(...a); } finally { if (this.live === live) this.clearHistory(); } };
    const c = await this.live.chain();
    if (!c) { this.live = null; return false; }
    this.selected = c.order[0]; this.refusalsSeen = c.refusals; await this.render(c); this.poll(); return true;
  }
  detach() { clearTimeout(this.timer); this.timer = null; this.live = null; this.chainState = null; this.pending = new Map(); this.paramWork = null; this.controlDrag = null; this.vals = {}; this.clearHistory(); this.strip.textContent = ''; this.inspector.textContent = ''; this.stripShown = null; }
  /** Finish an in-flight poll and queued knob values before a save, recall or upload. */
  pause(on) { this.paused = on; return on ? Promise.allSettled([this.inflight, this.paramWork]) : undefined; }
  /** The pedal's refusal count has moved: show its popup once (website edits and pedal edits alike). */
  noteRefusals(c) {
    if (c.refusals == null) return;
    if (this.refusalsSeen != null && c.refusals !== this.refusalsSeen && c.refused) this.ui.limit?.(c.refused);
    this.refusalsSeen = c.refusals;
  }
  /** Take the current count as seen (after a preset load that reports its own error). */
  async ackRefusals() { try { const c = await this.live?.chain(); if (c) this.refusalsSeen = c.refusals; } catch { /* next poll */ } }

  poll() {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      if (!this.live) return;
      if (!this.busy && !this.paused && !this.pending.size) {
        const run = this.inflight = this.pollOnce();
        try { await run; } catch { /* next round */ } finally { if (this.inflight === run) this.inflight = null; }
        if (!this.live) return;
        if (this.lost) { this.lost = false; this.ui.lost(); return; }
      }
      this.poll();
    }, 1000);
  }
  /** One poll round; every step re-checks that the page has not paused (or detached) meanwhile. */
  async pollOnce() {
    const live = this.live, seq = this.edits || 0; let c = null;
    try { c = await live.chain(); } catch { c = null; }
    if (this.live !== live || this.paused || this.busy || this.pending.size || this.controlDrag || seq !== (this.edits || 0)) return;
    if (!c) { if (++this.misses >= 3) this.lost = true; return; }
    this.misses = 0; this.noteRefusals(c);
    try {
      const o = this.chainState, layout = !o || ['types', 'order', 'enabled'].some(k => o[k].join() !== c[k].join());
      // fw_editor_ready includes pending parameter writes. That brief acknowledgement window is not a menu lock.
      if (!layout && !c.editable && Date.now() - (this.lastParamAt || 0) < 250) return;
      const changed = this.changed(c);
      if (layout || o.editable !== c.editable) {
        if (o && (o.types.join() !== c.types.join() || o.order.join() !== c.order.join())) this.clearHistory();
        await this.render(c, true);
      } else await this.refresh(c);   // a parameter revision must not replace the knob under the pointer
      if (changed) this.ui.changed?.(c);
    } catch { /* next round */ }
  }
  changed(c) {
    const o = this.chainState;
    return !o || o.revision !== c.revision || o.editable !== c.editable || ['types', 'order', 'enabled'].some(k => o[k].join() !== c[k].join());
  }

  /** Read every non-empty block (in parallel) into this.vals, so the pedals can show their own knobs. */
  async loadValues(c, detect = false) {
    if (!this.live) return;
    this.vals ??= {};
    const live = this.live, seq = this.edits || 0, seen = [];
    for (const s of c.order) {
      if (this.live !== live || (this.paused && !this.owned)) return;      // paused (not by the caller) or detached mid-way: stop asking the pedal
      if (!catalog.effects[c.types[s]]) { delete this.vals[s]; continue; }
      let d = null; try { d = await live.slot(s); } catch { d = null; }
      if (d) seen.push([s, d]);
    }
    if (this.live !== live || (detect && (seq !== (this.edits || 0) || this.busy || this.pending.size || this.controlDrag || this.paused))) return;
    // A slot the history touches that moved without this page: the pedal was edited elsewhere, undo would write stale values.
    const quiet = detect && seq === (this.edits || 0) && !this.busy && !this.pending.size && !this.stepping && !this.locked;
    for (const [s, d] of seen) {
      const o = this.vals[s];
      if (quiet && o && (o.type !== d.type || o.enabled !== d.enabled || o.values.join() !== d.values.join()) && [...this.hist.undo, ...this.hist.redo].some(e => e.s === s && e.kind !== 'order')) this.clearHistory();
      this.vals[s] = d;
    }
    this.loadedAt = Date.now();
  }
  /** The controls laid over a pedal's art: knobs on the recessed panel (labels under them), two-way switches under it.
   *  Positions are in pedal units; css (rig.css) turns a unit into 1cqw of the block. */
  pedalKit(s, eff, values, editable) {
    if (isColor()) return this.colorKit(s, eff, values, editable);
    const lay = pedalLayout(eff), kit = el('div', 'pedalkit'), cells = knobCells(lay.knobs.length), cols = lay.knobs.length <= 3 ? lay.knobs.length : lay.knobs.length === 4 ? 2 : 3;
    const place = (f, x, y, k) => { f.style.setProperty('--x', x); f.style.setProperty('--y', y); if (k) f.style.setProperty('--k', k); const inp = f.querySelector?.('input,select'), sw = f.querySelector?.('.pswitch'); if (inp) inp.disabled = !editable; if (sw) sw.disabled = !editable; kit.append(f); };
    lay.knobs.forEach((pi, j) => {
      const p = eff.params[pi], f = this.field(s, pi, p, values[pi] ?? p.initial, true), lab = f.querySelector?.('.knoblabel');
      if (lab) lab.textContent = p.name.replace(/\s+/g, '').slice(0, cols > 2 ? 6 : 8);
      place(f, cells[j].x, cells[j].y, cells[j].k);
    });
    const xs = sliderCells(lay.sliders.length);
    lay.sliders.forEach((pi, j) => { const p = eff.params[pi]; const g = sliderGeom(), f = this.sliderField(s, pi, p, values[pi] ?? p.initial); f.style.setProperty('--sh', g.h); place(f, xs[j], g.top); });
    const sc = switchCells(lay.toggles.length);
    lay.toggles.forEach((pi, j) => { const p = eff.params[pi]; place(this.field(s, pi, p, values[pi] ?? p.initial, true), sc[j], switchY()); });
    return kit;
  }
  /** The Color pedal's working controls (color.js colorFace: millimetres; here 1 mm = 100 / W cqw). */
  colorKit(s, eff, values, editable) {
    const lay = pedalLayout(eff), F = colorFace(lay), u = 100 / F.W, kit = el('div', 'pedalkit colorkit');
    kit.style.setProperty('--w', F.W); kit.style.setProperty('--swt', F.swText);
    const place = (f, x, y, k) => { f.style.setProperty('--x', (x * u).toFixed(3)); f.style.setProperty('--y', (y * u).toFixed(3)); if (k) f.style.setProperty('--k', (k * u).toFixed(3)); const inp = f.querySelector?.('input,select'), sw = f.querySelector?.('.pswitch'); if (inp) inp.disabled = !editable; if (sw) sw.disabled = !editable; kit.append(f); };
    lay.knobs.forEach((pi, j) => {
      const p = eff.params[pi], c = F.knobs[j], f = this.field(s, pi, p, values[pi] ?? p.initial, true), lab = f.querySelector?.('.knoblabel'), kn = f.querySelector?.('.knob');
      if (lab) lab.textContent = knobLabel(p);
      if (kn) kn.innerHTML = colorKnobHtml();
      if (c.up !== undefined) f.classList.add(c.up ? 'label-up' : 'label-down');
      place(f, c.x, c.y - c.k / 2, c.k);
      if (pi === lay.display && F.display) {   // the delay time on the pedal's display follows the knob's own read-out
        const box = el('div', 'colordisplay'), inp = f.querySelector?.('input'), out = f.querySelector?.('output'), show = () => { box.innerHTML = displaySvg(inp?.value ?? p.initial); };
        show();
        if (out && typeof MutationObserver === 'function') new MutationObserver(show).observe(out, { childList: true, characterData: true, subtree: true });
        const D = F.display; box.style.left = `${D.x * u}cqw`; box.style.top = `${D.y * u}cqw`; box.style.width = `${D.w * u}cqw`; box.style.height = `${D.h * u}cqw`; kit.append(box);
      }
    });
    const xs = sliderXs(lay.sliders.length, F.W);
    lay.sliders.forEach((pi, j) => { const p = eff.params[pi], f = this.sliderField(s, pi, p, values[pi] ?? p.initial); f.style.setProperty('--sh', (F.slider.h * u).toFixed(3)); place(f, xs[j], F.slider.top); });
    lay.toggles.forEach((pi, j) => {
      const p = eff.params[pi], c = F.switches[j], f = this.field(s, pi, p, values[pi] ?? p.initial, true), sw = f.querySelector?.('.pswitch'), lab = f.querySelector?.('.knoblabel'), [up, down] = switchText(p);
      if (sw) sw.innerHTML = toggleHtml();
      if (lab) lab.textContent = up;
      f.append(el('span', 'swdown', down)); place(f, c.x, c.y - (F.swH || 14) / 2);
    });
    return kit;
  }
  /** The Color cabinet: VOL, LOW CUT and HIGH CUT knobs at the top and the IR (CAB) selector on its screen. */
  cabKit(s, eff, values, editable) {
    const kit = el('div', 'pedalkit cabkit colorkit'), spots = cabSpots(), CK = spots.knobs, CP = spots.pick;
    const place = (f, x, y, k) => { f.style.setProperty('--x', x); f.style.setProperty('--y', y); if (k) f.style.setProperty('--k', k); kit.append(f); };
    eff.params.slice(0, 3).forEach((p, i) => {
      const f = this.field(s, i, p, values[i] ?? p.initial, true), inp = f.querySelector?.('input'), lab = f.querySelector?.('.knoblabel');
      if (inp) inp.disabled = !editable;
      kit.style.setProperty('--w', spots.w); f.classList.add('label-up'); if (lab) lab.textContent = knobLabel(p);
      const kn = f.querySelector?.('.knob'); if (kn) kn.innerHTML = colorKnobHtml();
      place(f, CK[i].x, CK[i].y, CK[i].k);
    });
    const pick = el('div', 'field cabpick'), sel = el('select'); sel.disabled = true; sel.setAttribute('aria-label', 'Cabinet IR (CAB)');
    sel.add(new Option('CAB …', '')); pick.append(sel); place(pick, CP.x, CP.y);
    this.cabFace ??= {};
    this.live?.cab(s).then(cab => {
      if (!cab) { sel.options[0].text = 'CAB: needs IR firmware'; return; }
      const fill = c => {
        const names = this.ui.cabs?.() || {}, irSlots = this.irSlots || this.live?.irSlots || 63, keep = sel.value;
        sel.textContent = ''; sel.add(new Option('00 · Built in', 0));
        for (let i = 1; i <= irSlots; i++) { const n = names[i - 1]?.label || (c.number === i && c.exists ? c.name : ''); if (n || c.number === i) sel.add(new Option(`${String(i).padStart(2, '0')} · ${n || 'Empty'}`, i)); }
        if (this.ui.addFile) sel.add(new Option('Add a cabinet…', 'add'));
        sel.value = c.number; sel.dataset.now = c.number; sel.disabled = !editable; sel.title = `CAB ${String(c.number).padStart(2, '0')}${c.exists ? ` · ${c.name}` : ''}`;
        if (keep !== '' && keep !== String(c.number)) sel.blur?.();
      };
      let last = cab; const refill = c => { last = c || last; fill(last); };
      refill(cab); this.cabFace[s] = refill;
      sel.onchange = () => {
        if (sel.value === 'add') { sel.value = sel.dataset.now; this.ui.addFile('cabs', s); return; }
        this.act(() => this.live.setCab(s, Number(sel.value)), 'cabinet', true);
      };
    }).catch(() => { sel.options[0].text = 'CAB unavailable'; });
    return kit;
  }
  /** The cabinet list changed (read from the pedal after the board was drawn, or a cabinet added or removed): the IR
   *  selectors on the cabinets list them again. One being used right now is left alone. */
  refreshCabNames() {
    if (typeof document !== 'undefined' && document.activeElement?.closest?.('.cabpick')) return;   // its list is open: the next poll refreshes it
    for (const fill of Object.values(this.cabFace || {})) try { fill(); } catch { /* a board drawn again since */ }
  }
  closeMore(focusBack = false) {
    const pop = this.strip?.querySelector?.('.morepop'); if (!pop) return;
    const b = pop.closest('.block'); pop.remove(); b?.classList.remove('more-open');
    const btn = b?.querySelector('.block-more'); btn?.setAttribute('aria-expanded', 'false'); if (focusBack) btn?.focus({ preventScroll: true });
    this.moreSlot = null;
  }
  /** "More controls": what did not fit on the pedal (choices, extra knobs, the NAM model or cabinet pick) and Replace / Remove, in a
   *  small popover over the block. It closes on Escape, on a click elsewhere and when the board is drawn again. */
  async openMore(b, s) {
    const same = this.moreSlot === s && b.querySelector('.morepop');
    this.closeMore(); if (same) return;
    const c = this.chainState, type = c?.types[s], eff = catalog?.effects[type]; if (!eff) return;
    const kind = gearKind(type, eff), d = this.vals?.[s] ?? await this.live.slot(s), values = d?.values || [], inStrip = !isColor() && s === this.stripSlot();   // the Color look has no strip
    const idx = kind === 'pedal' || isColor() ? pedalLayout(eff).rest : inStrip ? [] : eff.params.map((p, i) => i).filter(i => !(type === 33 && i === 0));
    const pop = el('div', 'morepop'); pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', `More controls: ${eff.name}`);
    const head = el('div', 'morehead'), close = el('button', 'morex', '✕'); close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.onclick = e => { e.stopPropagation(); this.closeMore(true); };
    head.append(el('b', '', niceName(eff.name)), close);
    const body = el('fieldset', 'morebody'); body.disabled = !c.editable;
    if (type === 33 && !inStrip) body.append(this.modelField(s, values[0] ?? eff.params[0].initial));
    if (type === 3 && !inStrip) { const cab = await this.live.cab(s); body.append(cab ? this.cabField(s, cab) : el('p', 'noparams', 'Cabinet selection requires the IR-control firmware update.')); }
    const knobs = el('div', 'moreknobs');
    for (const i of idx) knobs.append(this.field(s, i, eff.params[i], values[i] ?? eff.params[i].initial));
    if (knobs.children.length) body.append(knobs);
    if (!body.children.length) body.append(el('p', 'noparams', inStrip ? 'This block\u2019s controls are in the strip below.' : 'Everything is on the pedal.'));
    const acts = el('div', 'moreacts'), swap = el('button', 'btn small ghost', 'Replace effect'), rm = el('button', 'btn small danger', 'Remove');
    swap.type = rm.type = 'button'; swap.disabled = rm.disabled = !c.editable;
    swap.onclick = async e => { e.stopPropagation(); this.closeMore(); await this.select(s); this.openLibrary(); };
    rm.onclick = async e => {
      e.stopPropagation(); this.closeMore();
      const pos = c.order.indexOf(s), yes = this.ui.confirm ? await this.ui.confirm(`Remove ${eff.name}?`, `Block ${pos + 1} becomes empty. Like every live edit, this is not saved until you save a preset on the pedal.`) : confirm(`Remove ${eff.name}?`);
      if (yes) this.loadInto(s, EMPTY);
    };
    acts.append(swap, rm);
    pop.append(head, body, acts);
    if (this.chainState !== c || !b.isConnected) return;
    b.append(pop); b.classList.add('more-open');
    const sr = this.strip.parentElement?.getBoundingClientRect?.(), pr = pop.getBoundingClientRect();   // keep the popover inside the board
    if (sr) {
      let dx = 0, dy = 0; if (pr.right > sr.right - 8) dx = sr.right - 8 - pr.right; if (pr.left + dx < sr.left + 8) dx = sr.left + 8 - pr.left;
      if (!isColor()) {   // it grows to its content (rig.css): lift it when it would pass the bottom of the board, cap it with a scroll when the board is too short
        const room = sr.height - 16, h = Math.min(pr.height, room); if (pr.height > room) pop.style.maxHeight = `${Math.floor(room)}px`;
        if (pr.top + h > sr.bottom - 8) dy = sr.bottom - 8 - (pr.top + h); if (pr.top + dy < sr.top + 8) dy = sr.top + 8 - pr.top;
      }
      if (dx || dy) pop.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
    }
    b.querySelector('.block-more')?.setAttribute('aria-expanded', 'true'); this.moreSlot = s;
    (body.querySelector('input,select') || swap).focus?.({ preventScroll: true });
  }
  /** render() from inside an operation that paused polling (exclusive() in app.js: a recall, Compare): that operation owns
   *  the pedal, so the knob values are read now instead of showing the old ones until the next poll. */
  async renderOwned(c) { this.owned = true; try { return await this.render(c); } finally { this.owned = false; } }
  async render(c, detect = false) {
    const seq = this.edits || 0;
    const mark = this.renderMark = (this.renderMark || 0) + 1;
    try { await this.loadValues(c, detect); } catch { /* the pedals show their default knob values */ }
    if (mark !== this.renderMark || !this.live || (detect && (seq !== (this.edits || 0) || this.paused || this.busy || this.pending.size || this.controlDrag))) return;
    this.chainState = c;
    this.ui.state(c.editable ? 'Live: changes apply immediately.' : 'The pedal is busy (a menu or transfer). Editing resumes when it is idle.');
    if (!c.order.includes(this.selected)) this.selected = c.order[0];
    const was = document.activeElement, back = was && this.strip.contains?.(was) ? { slot: was.closest?.('.block')?.dataset.slot, sw: was.classList?.contains('block-sw') } : null;
    this.strip.textContent = '';
    c.order.forEach((s, pos) => {
      const type = c.types[s], eff = catalog.effects[type], empty = !eff, on = !!c.enabled[s], kind = gearKind(type, eff);
      // A group, not a button: it holds the switch, the model name and the knobs, which are buttons and inputs themselves.
      const b = el('div', 'block' + (empty ? ' empty' : on ? '' : ' off') + (s === this.selected ? ' active' : ''));
      b.setAttribute('role', 'group'); b.tabIndex = 0; b.dataset.slot = s; b.dataset.kind = kind; if (!empty) b.dataset.cat = eff.category;
      if (!empty && isColor()) b.dataset.size = pedalLayout(eff).size;
      if (s === this.selected) b.setAttribute('aria-current', 'true');
      if (!empty) { b.style.setProperty('--effect-color', effectColor(catalog, eff.category)); b.style.setProperty('--ink', inkOn(catalog.colors[eff.category])); }
      b.setAttribute('aria-label', `Block ${pos + 1}: ${empty ? 'empty' : `${eff.name}, ${on ? 'on' : 'off'}`}`);
      const art = el('span', 'gear-art'); art.innerHTML = gearSvg(type, eff, empty ? '' : catalog.colors[eff.category], on, { bare: true });
      b.append(el('span', 'gear-halo'), art);
      if (empty) b.append(el('span', 'gear-chip', `${pos + 1}`), el('span', 'gear-name', 'Empty slot'));
      else {
        // Under the pedal: its model, a button that opens the picker.
        const model = el('button', 'block-model'); model.type = 'button'; model.disabled = !c.editable;
        model.title = `${niceName(eff.name)} - change the effect model (M)`; model.setAttribute('aria-label', `${eff.name}: choose another effect`);
        model.append(el('span', 'block-dot'), el('span', 'block-model-name', niceName(eff.name)), el('span', 'block-caret', '▾'));
        model.onclick = async e => { e.stopPropagation(); await this.select(s); this.openLibrary(); };
        // Under the model: the switch and its state, and the button for the controls that did not fit on the pedal.
        const foot = el('div', 'block-foot'), row = el('div', 'block-state');
        const sw = el('button', 'block-sw'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', on);
        sw.setAttribute('aria-label', `${eff.name} on`); sw.title = 'Switch this block on or off (Space)'; sw.disabled = !c.editable;
        sw.append(el('span', 'block-sw-thumb'));
        sw.onclick = e => { e.stopPropagation(); if (this.selected !== s) this.select(s); this.toggle(s, sw.getAttribute('aria-checked') !== 'true'); };
        const more = el('button', 'block-more', '⋯'); more.type = 'button'; more.title = 'More controls'; more.setAttribute('aria-label', `More controls: ${eff.name}`); more.setAttribute('aria-haspopup', 'true'); more.setAttribute('aria-expanded', 'false');
        more.onclick = e => { e.stopPropagation(); if (this.selected !== s) this.select(s); this.openMore(b, s); };
        // A pedal is switched with the footswitch drawn on it (every skin); amp heads and cabinets of the Frost / Vintage /
        // Noir skins have none, so they keep the slide switch under the block.
        const onArt = isColor() || kind === 'pedal';
        row.append(...(onArt ? [] : [sw]), el('span', 'block-state-text', stateText(eff, on)), more);
        foot.append(row);
        b.append(model, foot);
        if (!isColor() && kind === 'pedal') {   // gear.js pedalSvg: the footswitch at (50, 153) of a 100 x 175 pedal, 1 unit = 1cqw
          sw.classList.add('footsw'); sw.style.left = '50cqw'; sw.style.top = '153cqw'; sw.style.width = sw.style.height = '24cqw';
          b.append(sw);
        }
        if (isColor()) {   // the footswitch on the picture is the switch (a wide pedal has two: the second one presses the first)
          const F = colorFace(pedalLayout(eff)), u = 100 / F.W;
          F.feet.forEach((f, i) => {
            const p = i ? el('button', 'foot2') : sw;
            if (i) { p.type = 'button'; p.tabIndex = -1; p.setAttribute('aria-hidden', 'true'); p.disabled = !c.editable; p.onclick = e => { e.stopPropagation(); sw.click(); }; }
            p.classList.add('footsw'); p.style.left = `${(f.x * u).toFixed(2)}cqw`; p.style.top = `${(f.y * u).toFixed(2)}cqw`; p.style.width = p.style.height = `${(f.k * u).toFixed(2)}cqw`;
            b.append(p);
          });
        }
        // The working knobs and switches sit ON the pedal's panel (same controls as the amp strip's).
        if (kind === 'pedal' || (isColor() && kind !== 'cab')) b.append(this.pedalKit(s, eff, this.vals?.[s]?.values || [], c.editable));
        else if (kind === 'cab' && isColor()) b.append(this.cabKit(s, eff, this.vals?.[s]?.values || [], c.editable));
        // A press on a control must not start dragging the pedal (and so must not reorder the chain).
        b.addEventListener('pointerdown', e => {
          if (!e.target.closest?.('.block-foot, .block-model, .pedalkit, .morepop, .footsw')) return;
          b.draggable = false;
          const restore = () => { b.draggable = c.editable; removeEventListener('pointerup', restore, true); removeEventListener('pointercancel', restore, true); };
          addEventListener('pointerup', restore, true); addEventListener('pointercancel', restore, true);
        });
      }
      b.onclick = async () => {
        await this.select(s);
        if (empty && c.editable) this.openLibrary();
      };
      // Drag a block onto another position to reorder the chain (7E 1F).
      b.draggable = c.editable;
      // An effect card dragged from the library onto a block loads it there (7E 15).
      b.ondragstart = e => {
        if (e.target !== b) { e.preventDefault(); return; }
        this.dragging = s; b.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(s));
      };
      b.ondragend = () => this.clearDrag();
      b.ondragover = e => {
        if (this.dragEffect != null) {
          if (!this.chainState?.editable) return;
          e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; b.classList.add('dropinto'); return;
        }
        if (this.dragging == null || this.dragging === s) return;
        e.preventDefault(); e.dataTransfer.dropEffect = 'move';
        const after = c.order.indexOf(s) > c.order.indexOf(this.dragging);
        b.classList.toggle('dropafter', after); b.classList.toggle('dropbefore', !after);
      };
      b.ondragleave = e => { if (!b.contains(e.relatedTarget)) b.classList.remove('dropbefore', 'dropafter', 'dropinto'); };
      b.ondrop = e => {
        e.preventDefault(); const from = this.dragging, t = this.dragEffect; this.clearDrag();
        if (t != null) this.loadInto(s, t);
        else if (from != null && from !== s) this.moveTo(from, c.order.indexOf(s));
      };
      this.strip.appendChild(b);
    });
    this.moreSlot = null;
    this.layoutChain();
    this.renderLoad(c);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => this.layoutChain());   // once the page has laid the board out
    this.renderLibrary();
    if (back) { const blk = this.strip.querySelector(`[data-slot="${back.slot}"]`); (back.sw ? blk?.querySelector('.block-sw') : blk)?.focus?.({ preventScroll: true }); }
    await this.renderInspector();
    try { this.dispatchEvent(new CustomEvent('render')); } catch { /* no event target */ }
    await this.updateChainMode(c);
  }
  /** The chain's DSP estimate against the pedal's limit (web/load_budget.js = engine/load_budget.h): at 100% the pedal
   * refuses one more effect (DSP LIMIT). */
  renderLoad(c = this.chainState) {
    const box = document.getElementById('dsp-load'); if (!box || !c) return;
    const pct = Math.round(estimate(c.types, this.loadModes(c)) / BUDGET * 100);
    box.hidden = false; box.style.setProperty('--load', `${Math.min(100, pct)}%`);
    box.dataset.level = pct >= 95 ? 'full' : pct >= 80 ? 'high' : 'ok';
    box.querySelector('.dsptext').textContent = `DSP ${pct}%`;
  }
  /** SPACE MODE / NAM QUALITY of each block as last read (undefined: not read yet, the table's usual cost). */
  loadModes(c = this.chainState) {
    return (c?.types || []).map((t, s) => { const k = modeParam(t), d = this.vals?.[s]; return k >= 0 && d && d.type === t ? d.values?.[k] : undefined; });
  }
  /** The effects to take out of chain t (types by block) so that it fits, keeping the blocks in `keep` (the amps):
   * the heaviest first. Their types, or null when even that is not enough. */
  toTakeOut(t, keep) {
    const left = [...t], out = [];
    const others = left.map((x, s) => s).filter(s => !keep.includes(s) && left[s] !== EMPTY).sort((p, q) => (COST[left[q]] || 0) - (COST[left[p]] || 0));
    for (const s of others) { if (fits(left)) break; out.push(left[s]); left[s] = EMPTY; }
    return fits(left) ? out : null;
  }
  /** Why two amps do not fit in chain t (with the amps in the blocks of `keep`), naming what to take out of it: a
   * generic "remove the delay" confused a player whose chain had only a CABINET IR besides the amps (30/11). */
  roomMessage(t, keep, heads) {
    const out = this.toTakeOut(t, keep) || [], names = out.map(x => catalog?.effects[x]?.name || `#${x}`).join(', ');
    if (heads) return out.length ? `Two amps need room: take out ${names} first.` : 'Two amps need room: remove a heavy effect first.';
    if (!out.length) return 'Two NAM need room: besides them only one light effect fits (GATE, BOOST, TREM or SQUASH). Remove the delay, the reverb and the other heavy effects first.';
    const cab = out.includes(3) ? ' The cabinet does not fit with two NAM: use NAM captures that include the cabinet (amp + cab), or an IR outside the pedal.' : '';
    return `Two NAM need room: take out ${names} first. Besides them only one light effect fits (GATE, BOOST, TREM or SQUASH).${cab}`;
  }
  /** Why effect t cannot go into block s (null: it fits), as the pedal would refuse it. */
  noRoom(s, t) {
    const c = this.chainState, modes = this.loadModes(c); modes[s] = undefined;
    if (!c || t === EMPTY || fits(withType(c.types, s, t), modes)) return null;
    const nams = withType(c.types, s, t).filter(x => x === NAM).length;
    return nams >= 2 ? 'Does not fit with two NAM blocks: they take one light effect (GATE, BOOST, TREM or SQUASH). For a delay or a reverb, use one NAM.'
      : 'Does not fit: together these effects would overload the audio processor. Replace a heavy effect first.';
  }
  /** Terror dual AMP (engine/stereo.h): the pair is a NAM block with STEREO ON right after another amp block, or two
   * native amp heads in a row (they have no STEREO); empty blocks between do not count. A NAM before a head stays in
   * series (it may be a drive capture). Returns the two slots { a, b, heads } or null. */
  async dualPair(c) {
    const blocks = c.order.filter(s => c.types[s] !== EMPTY);
    for (let i = 1; i < blocks.length; i++) {
      const t = c.types[blocks[i]], u = c.types[blocks[i - 1]];
      if (HEADS.has(t) && HEADS.has(u)) return { a: blocks[i - 1], b: blocks[i], heads: true };
      if (t !== NAM || (u !== NAM && !HEADS.has(u))) continue;
      const d = await this.live?.slot(blocks[i]);
      if (d && d.values[STEREO] === 1) return { a: blocks[i - 1], b: blocks[i], heads: false };
    }
    return null;
  }
  /** The Standard / Two NAM (L/R) switch shows the pedal's chain; with a pair, a note on the pedal's OUTPUT MODE. */
  async updateChainMode(c = this.chainState) {
    const box = this.modeBox;
    if (!box || !c) return;
    box.hidden = catalog?.effects[NAM]?.params?.[STEREO]?.name !== 'STEREO';
    const pair = c.types.some(t => t === NAM || HEADS.has(t)) ? await this.dualPair(c) : null;
    this.pair = pair;
    box.querySelector('#chain-standard').setAttribute('aria-pressed', String(!pair));
    box.querySelector('#chain-dual').setAttribute('aria-pressed', String(!!pair && !pair.heads));
    box.querySelector('#chain-heads')?.setAttribute('aria-pressed', String(!!pair?.heads));
    for (const b of box.querySelectorAll('button')) b.disabled = !c.editable;
    let note = '';
    if (pair) {
      // engine/stereo.h: after the pair only delay (2), reverb (3) and modulation (4) keep the stereo.
      const after = c.order.slice(c.order.indexOf(pair.b) + 1).filter(t => c.types[t] !== EMPTY)
        .map(t => catalog.effects[c.types[t]]).filter(e => e && ![2, 3, 4].includes(e.category)).map(e => e.name);
      if (this.outMode === undefined) this.outMode = await this.ui.outMode?.() ?? null;
      note = pair.heads
        ? after.length ? `After the two amps, ${after.join(', ')} folds the sound to mono: leave only delay, reverb and modulation after them.`
          : this.outMode === 0 ? 'The pedal output is MONO, so the two amps are blended. For left and right, set SETTINGS → OUTPUT MODE → STEREO on the pedal.'
          : 'The first amp plays on the left, the second on the right: put an IR on each output (two cabinets at once do not fit the pedal).'
        : after.length ? `After the two NAM, ${after.join(', ')} folds the sound to mono: leave only delay, reverb and modulation after them.`
        : this.outMode === 0 ? 'The pedal output is MONO, so the two NAM are blended. For left and right, set SETTINGS → OUTPUT MODE → STEREO on the pedal.'
        : 'The first NAM plays on the left, the second on the right. Room for one light effect: GATE, BOOST, TREM or SQUASH.';
    } else note = 'One amp and effects in series. PING PONG DELAY spreads the sound left and right.';
    const n = box.querySelector('#chain-mode-note'); if (n) n.textContent = note;
  }
  /** Standard: the pair's second NAM gets STEREO OFF (every block in series again). Two NAM (L/R): from what the chain
   * has, two NAM blocks side by side (a missing one goes into an empty block, switched on), the second with STEREO ON. */
  async chainMode(dual) {
    const c = this.chainState;
    if (!c?.editable || this.busy || this.paused || this.pending.size) return;
    // After a block changes, the pedal fades and commits the new chain for a moment and refuses the next edit
    // meanwhile: each step is tried again for up to ~3 s.
    const again = async fn => { for (let i = 0; i < 20; i++) { if (await fn()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };
    // One amp + effects: the pair's second amp goes (its block is emptied), so one amp plays and the room is free.
    if (!dual) {
      if (!this.pair) return;
      const { a, b } = this.pair; this.selected = a;
      await this.act(() => again(() => this.live.setType(b, EMPTY)), 'one', true);
      return;
    }
    // From one pair to the other kind, at once: both blocks change type where they are.
    if (this.pair) {
      if ((dual === 'heads') === !!this.pair.heads) return;
      const { a, b } = this.pair, heads = dual === 'heads', ta = heads ? 45 : NAM, tb = heads ? 47 : NAM;
      if (!fits(withType(withType(c.types, a, ta), b, tb))) {
        this.ui.refused(this.roomMessage(withType(withType(c.types, a, ta), b, tb), [a, b], heads));
        return;
      }
      this.selected = b;
      await this.act(async () => await again(() => this.live.setType(a, ta)) && await again(() => this.live.setEnabled(a, true))
        && await again(() => this.live.setType(b, tb)) && await again(() => this.live.setEnabled(b, true))
        && (heads || await again(() => this.live.setParam(b, STEREO, 1))), heads ? 'heads' : 'dual', true);
      return;
    }
    // Two amps (L/R): native heads, no STEREO to set; a missing one comes as US DELUXE CLEAN or BRIT CHIME 30.
    const heads = dual === 'heads', kind = heads ? t => HEADS.has(t) : t => t === NAM;
    const nams = c.order.filter(s => kind(c.types[s])), empties = c.order.filter(s => c.types[s] === EMPTY);
    const need = Math.max(0, 2 - nams.length);
    if (empties.length < need) {
      this.ui.refused(heads ? (need === 2 ? 'Two amps (L/R) needs two free blocks: remove two effects first.' : 'Two amps (L/R) needs a free block for the second amp: remove an effect first.')
        : need === 2 ? 'Two NAM (L/R) needs two free blocks: remove two effects first.' : 'Two NAM (L/R) needs a free block for the second NAM: remove an effect first.');
      return;
    }
    // The chain it would become must fit (two NAM take one light effect besides them): say so instead of trying.
    { const t = [...c.types], free = empties.slice(0, need); free.forEach((s, i) => { t[s] = heads ? (i || nams.length ? 47 : 45) : NAM; });
      if (!fits(t)) { this.ui.refused(this.roomMessage(t, [...nams, ...free], heads)); return; } }
    this.outMode = undefined;                          // read the pedal's OUTPUT MODE again
    await this.act(async () => {
      const add = async (s, t) => await again(() => this.live.setType(s, t)) && await again(() => this.live.setEnabled(s, true)) ? s : null;
      let a = nams[0], b = nams[1], ta = a == null ? 45 : c.types[a];
      if (a == null && (a = await add(empties.shift(), heads ? ta : NAM)) == null) return false;
      if (nams[0] === a && !c.enabled[a] && !await again(() => this.live.setEnabled(a, true))) return false;   // both play
      if (b == null && (b = await add(empties.shift(), heads ? (ta === 47 ? 45 : 47) : NAM)) == null) return false;
      if (heads && nams[1] === b && !c.enabled[b] && !await again(() => this.live.setEnabled(b, true))) return false;
      const now = (await this.live.chain())?.order || c.order, order = now.filter(s => s !== b);
      order.splice(order.indexOf(a) + 1, 0, b);
      if (order.join() !== now.join() && !await again(() => this.live.setOrder(order))) return false;
      this.selected = b;
      return heads || again(() => this.live.setParam(b, STEREO, 1));
    }, heads ? 'heads' : 'dual', true);
  }
  clearDrag() {
    this.dragging = null; this.dragEffect = null;
    for (const x of this.strip.children) x.classList.remove('dragging', 'dropbefore', 'dropafter', 'dropinto');
    for (const x of this.fxResults.children) x.classList.remove('dragging');
  }
  /** Load effect type `t` into block `s` (library click or drop); the block becomes selected. */
  async loadInto(s, t) {
    if (this.locked) { this.ui.refused?.('Press Compare to go back to your edits before changing the effect.'); return; }
    if (this.busy || this.paused || this.pending.size || !this.chainState?.editable) { this.ui.refused?.('The pedal is busy; try again in a moment.'); return; }
    if (this.selected !== s) await this.select(s);
    const from = this.chainState.types[s];
    if (from === t) return;
    const why = this.noRoom(s, t); if (why) { this.ui.refused(why); return; }
    this.fxResults.setAttribute('aria-busy', 'true');
    const before = this.snap(s, from);
    try { if (await this.act(() => this.live.setType(s, t), 'effect', true)) this.record({ kind: 'type', s, p: 0, from, to: t, before }); } finally { this.fxResults.removeAttribute('aria-busy'); }
  }
  /** The slot's type, switch and knob values as last seen, to put back after an undo/redo of a type change. */
  snap(s, type) { const d = this.vals?.[s]; return d && d.type === type ? { type, enabled: d.enabled, values: [...d.values] } : null; }
  async restore(s, snap) {
    if (!snap) return;
    const d = this.vals?.[s];
    if (d && d.type !== snap.type) return;
    snap.values.forEach((v, i) => { if (d?.values[i] !== v) this.queue(s, i, v, false); });
    if (d?.enabled !== snap.enabled) await this.toggle(s, snap.enabled, { record: false });
  }
  /** Move block `slot` to chain position `pos` (0..N-1); the other blocks keep their order. */
  moveTo(slot, pos) {
    const was = this.chainState.order, last = was.length - 1, order = was.filter(x => x !== slot);
    order.splice(Math.max(0, Math.min(last, pos)), 0, slot);
    if (order.join() === was.join()) return;
    this.selected = slot;
    const done = this.act(() => this.live.setOrder(order), 'order', true);
    done.then(ok => { if (ok) this.record({ kind: 'order', s: slot, p: 0, from: [...was], to: order }); });
    return done;
  }
  /**
   * Switch block `s` on or off: the inspector's switch, the pedal's own switch and the Space key all come here.
   * The pedal and the inspector change at once; the chain is read back (and redrawn) when the pedal has answered.
   */
  toggle(s, on, { record = true } = {}) {
    if (!this.live || !this.chainState?.editable || !catalog?.effects[this.chainState.types[s]]) return false;
    const was = this.vals?.[s]?.enabled ?? !!this.chainState.enabled[s];
    if (was === on) return true;   // already in that state: nothing to do, nothing to record
    if (this.vals?.[s]) this.vals[s].enabled = on;
    this.paintSwitch(s, on);
    const done = this.act(() => this.live.setEnabled(s, on), 'switch', true);
    if (record) done.then(ok => { if (ok) this.record({ kind: 'switch', s, p: 0, from: was, to: on }); });
    return done;
  }
  /** Show block `s` on or off on its pedal and, when selected, in the inspector. */
  paintSwitch(s, on) {
    const b = this.strip?.querySelector?.(`[data-slot="${s}"]`), eff = catalog?.effects[this.chainState?.types[s]];
    if (b) {
      b.classList.toggle('off', !on);
      b.querySelector('.block-sw')?.setAttribute('aria-checked', on);
      const t = b.querySelector('.block-state-text'); if (t && eff) t.textContent = stateText(eff, on);
      if (eff) b.setAttribute('aria-label', `Block ${this.chainState.order.indexOf(s) + 1}: ${eff.name}, ${on ? 'on' : 'off'}`);
    }
    if (this.stripSlot() === s) this.paintStrip(on);
  }
  /** The strip's switch, its ON/OFF caption and the bypassed look. */
  paintStrip(on) {
    this.switchEl?.setAttribute('aria-checked', on);
    if (this.switchText) this.switchText.textContent = on ? 'ON' : 'OFF';
    this.inspector.querySelector?.('.pedalface')?.classList.toggle('bypassed', !on);
    this.inspector.querySelector?.('.stripled')?.classList.toggle('lit', !!on);
  }
  /** Show a parameter value on the other copy of its knob (the pedal's and the inspector's stay equal). */
  mirror(s, p, v) {
    const roots = [this.strip?.querySelector?.(`[data-slot="${s}"]`), this.stripSlot() === s ? this.inspector : null];
    for (const r of roots) {
      const inp = r?.querySelector?.(`[data-p="${p}"]`);
      if (inp && Number(inp.value) !== v) { inp.value = v; inp.dispatchEvent(new Event('sync')); }
    }
  }

  // ---- Undo / redo: the edits made on this page, sent back through the same protocol calls. ----
  get canUndo() { return !!this.hist?.undo.length; }
  get canRedo() { return !!this.hist?.redo.length; }
  emitHistory() { try { this.dispatchEvent(new CustomEvent('history', { detail: { canUndo: this.canUndo, canRedo: this.canRedo } })); } catch { /* no event target */ } }
  clearHistory() {
    const had = this.canUndo || this.canRedo;
    this.hist = { undo: [], redo: [] };
    if (had) this.emitHistory();
  }
  /** Remember an edit {kind: param|switch|type|order, s, p, from, to}. Turns of one control within 1 s become one step. */
  record(e) {
    const h = this.hist ??= { undo: [], redo: [] }, now = Date.now(), last = h.undo[h.undo.length - 1];
    if (last && (e.kind === 'param' || e.kind === 'switch') && last.kind === e.kind && last.s === e.s && last.p === e.p && now - last.at < 1000) {
      last.to = e.to; last.at = now;
      if (last.from === last.to) h.undo.pop();
    } else { h.undo.push({ ...e, at: now }); if (h.undo.length > 200) h.undo.shift(); }
    h.redo.length = 0;
    this.emitHistory();
  }
  undo() { return this.step('undo'); }
  redo() { return this.step('redo'); }
  async step(dir) {
    const h = this.hist, src = dir === 'undo' ? h?.undo : h?.redo, dst = dir === 'undo' ? h?.redo : h?.undo;
    if (!src?.length || !this.live || !this.chainState?.editable || this.paused || this.busy || this.pending?.size || this.controlDrag || this.stepping || this.locked) return false;   // paused: an exclusive device operation; locked: Compare
    this.stepping = true;
    const e = src.pop(), v = dir === 'undo' ? e.from : e.to; let ok = true;
    try {
      if (e.kind === 'order') ok = await this.act(() => this.live.setOrder(v), 'order', true);
      else {
        if (this.selected !== e.s) await this.select(e.s);
        if (e.kind === 'param') this.queue(e.s, e.p, v, false);
        else if (e.kind === 'switch') ok = (await this.toggle(e.s, v, { record: false })) !== false;
        else {
          if (dir === 'undo') e.after = this.snap(e.s, e.to);
          ok = await this.act(() => this.live.setType(e.s, v), 'effect', true);
          if (ok) await this.restore(e.s, dir === 'undo' ? e.before : e.after);
        }
      }
    } catch { ok = false; } finally { this.stepping = false; }
    (ok ? dst : src).push(e); e.at = 0;           // the next edit of this control starts a new step
    this.emitHistory();
    return ok;
  }
  histKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !this.live || !this.chainState || this.locked) return;
    const k = String(e.key).toLowerCase(), dir = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && !e.shiftKey ? 'redo' : null;
    if (!dir || !this.strip.getClientRects?.().length) return;
    if (e.target?.closest?.('input:not([type="range"]), textarea, select, [contenteditable="true"], dialog')) return;
    e.preventDefault(); this[dir]();
  }
  key(e) {
    const t = e.target, blk = t.closest?.('.block');
    if (t.closest?.('.morepop')) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeMore(true); } return; }   // the popover keeps its own keys
    if (t.closest?.('input, select, textarea') || e.ctrlKey || e.metaKey) return;          // a knob's own arrow keys, text fields, shortcuts
    const slot = blk ? Number(blk.dataset.slot) : this.selected;
    if ((e.key === ' ' || e.key === 'Spacebar') && !t.closest?.('button') && !e.altKey) {   // Space: switch the block (a focused button keeps its own)
      e.preventDefault();
      if (!this.chainState || slot == null) return;
      if (!catalog?.effects[this.chainState.types[slot]]) { blk?.click(); return; }
      if (this.selected !== slot) this.select(slot);
      this.toggle(slot, !(this.vals?.[slot]?.enabled ?? !!this.chainState.enabled[slot]));
      return;
    }
    if (e.key === 'Enter' && t === blk) { e.preventDefault(); blk.click(); return; }
    if ((e.key === 'm' || e.key === 'M') && !e.altKey && this.chainState && slot != null && !t.closest?.('dialog')) {   // M: the model picker
      e.preventDefault(); this.select(slot).then(() => this.openLibrary()); return;
    }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && this.chainState?.editable) {   // Alt+arrow moves the block
      e.preventDefault(); const pos = this.chainState.order.indexOf(this.selected);
      this.moveTo(this.selected, pos + (e.key === 'ArrowLeft' ? -1 : 1))?.then(() => this.strip.querySelector(`[data-slot="${this.selected}"]`)?.focus());
      return;
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) || !this.chainState) return;
    const order = this.chainState.order, from = e.target.closest?.('.block')?.dataset.slot;
    const pos = order.indexOf(from != null ? Number(from) : this.selected);
    const last = order.length - 1, next = e.key === 'Home' ? 0 : e.key === 'End' ? last : Math.max(0, Math.min(last, pos + (e.key === 'ArrowLeft' ? -1 : 1)));
    e.preventDefault();
    this.select(order[next]).then(() => this.strip.querySelector(`[data-slot="${order[next]}"]`)?.focus());
  }
  async select(s) {
    this.selected = s;
    for (const b of this.strip.children) { const on = Number(b.dataset.slot) === s; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
    this.renderLibrary();
    if (this.stripSlot() !== this.stripShown) await this.renderInspector();   // the strip is the amp's: it follows the selection only to a cabinet or when the chain has no amp
  }

  renderLibrary() {
    if (!catalog || !this.chainState) return;
    const c=this.chainState,s=this.selected,pos=c.order.indexOf(s),current=c.types[s];
    document.getElementById('fx-target').textContent=`Slot ${pos+1} · ${niceName(catalog.effects[current]?.name) || 'Empty'}${c.editable?'':' · Pedal busy'}`;
    const filters=document.getElementById('fx-filters');
    if (!filters.children.length) ['★ Favorites','All',...catalog.categories].forEach((name,i)=>{
      const b=el('button','fx-filter',name);b.type='button';b.dataset.category=i-2;if(i===0)b.classList.add('fx-filter-fav');
      b.onclick=()=>{this.fxCategory=i-2;this.fxPage=0;this.renderLibrary();};filters.append(b);
    });
    const known=t=>!!catalog.effects[t]&&t!==EMPTY;
    if(!this.favorites){let st=null;try{st=globalThis.localStorage;}catch{}this.favorites=loadFavorites(st,known);}
    for(const b of filters.children)b.setAttribute('aria-pressed',Number(b.dataset.category)===this.fxCategory);
    const q=this.fxSearch.value.trim().toLowerCase();
    const favs=this.favorites,favOnly=this.fxCategory===-2;
    const ids=sortFavoritesFirst([...new Set(catalog.picker.flat())].filter(t=>{const e=catalog.effects[t];return e&&t!==EMPTY&&(favOnly?favs.includes(t):(this.fxCategory===-1||e.category===this.fxCategory))&&`${e.name} ${e.short} ${catalog.categories[e.category]}`.toLowerCase().includes(q);}),favs);
    document.getElementById('fx-count').textContent=`${ids.length} effects`;
    this.fxResults.replaceChildren();
    for(const t of ids){
      const e=catalog.effects[t],b=el('button','fx-card'),isFav=favs.includes(t);b.type='button';b.dataset.effect=t;b.style.setProperty('--effect-color',effectColor(catalog,e.category));b.disabled=!c.editable;if(t===current){b.classList.add('current');b.setAttribute('aria-current','true');}
      // Drag the card onto any block in the chain to load it there.
      b.draggable=c.editable;
      b.ondragstart=ev=>{this.dragEffect=t;this.dragging=null;b.classList.add('dragging');ev.dataTransfer.effectAllowed='copy';ev.dataTransfer.setData('text/plain',e.name);};
      b.ondragend=()=>this.clearDrag();
      const art=el('span','fx-mini');art.setAttribute('aria-hidden','true');art.innerHTML=gearSvg(t,e,catalog.colors[e.category],true);
      const info=el('span','fx-info');info.append(el('strong','',niceName(e.name)),el('small','',catalog.categories[e.category]));
      const star=el('button','fx-star',isFav?'★':'☆');star.type='button';star.setAttribute('aria-pressed',isFav);
      star.setAttribute('aria-label',`${isFav?'Remove':'Add'} ${niceName(e.name)} ${isFav?'from':'to'} favorites`);
      if(isFav)star.classList.add('on');
      // A press on the star must not start dragging the card: switch dragging off until the button is released.
      const dragOn=b.draggable;star.onpointerdown=()=>{b.draggable=false;addEventListener('pointerup',()=>{b.draggable=dragOn;},{once:true});};
      star.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' ')ev.stopPropagation();};
      star.onclick=ev=>{ev.stopPropagation();ev.preventDefault();this.toggleFavoriteEffect(t,star);};
      b.append(art,info,star,el('span','fx-add',t===current?'✓':'+'));
      b.setAttribute('aria-label',`${e.name}, ${t===current?'currently loaded':'load into slot '+(pos+1)}`);
      b.title=t===current?'Loaded in the selected block':'Click to load into the selected block, or drag onto any block';
      const why=t===current?null:this.noRoom(s,t);
      if(why){b.classList.add('nofit');b.setAttribute('aria-disabled','true');b.title=why;b.lastChild.textContent='⊘';b.setAttribute('aria-label',`${e.name}: ${why}`);}
      b.onclick=()=>{if(why){this.ui.refused(why);return;}if(t!==current&&this.selected===s){this.closeLibrary();this.loadInto(s,t);}};
      this.fxResults.append(b);
    }
    if(!ids.length)this.fxResults.append(el('p','fx-no-results',favOnly&&!favs.length&&!q?'No favorites yet. Click the ☆ on an effect to keep it here.':'No matching effects. Try another search or category.'));
    this.paginate();
  }
  /** Star or unstar an effect, remember it in this browser, and keep focus on its star. */
  toggleFavoriteEffect(t,star) {
    this.favorites=toggleFavorite(this.favorites,t);
    let st=null;try{st=globalThis.localStorage;}catch{}saveFavorites(st,this.favorites);
    this.renderLibrary();
    const again=this.fxResults.querySelector?.(`.fx-card[data-effect="${t}"] .fx-star`);if(again)again.focus();
    else if(star?.isConnected===false)this.fxSearch.focus();
  }
  /** Show the cards a page at a time: as many as fit in the dialog, with ◀ ▶ instead of a scrolling list. */
  paginate() {
    const box=this.fxResults,cards=[...box.querySelectorAll?.('.fx-card')||[]],page=document.getElementById('fx-page');
    const prev=document.getElementById('fx-prev'),next=document.getElementById('fx-next');
    for(const c of cards)c.hidden=false;
    if(!page||!this.fxDialog?.open||!cards.length||!box.clientWidth){if(page)page.textContent='';return;}
    const r=cards[0].getBoundingClientRect(),st=getComputedStyle(box),gx=parseFloat(st.columnGap)||0,gy=parseFloat(st.rowGap)||0;
    const cols=Math.max(1,Math.floor((box.clientWidth+gx)/(r.width+gx))),rows=Math.max(1,Math.floor((box.clientHeight+gy)/(r.height+gy)));
    const per=cols*rows,pages=Math.max(1,Math.ceil(cards.length/per));
    this.fxPage=Math.max(0,Math.min(this.fxPage,pages-1));
    cards.forEach((c,i)=>{c.hidden=Math.floor(i/per)!==this.fxPage;});
    page.textContent=`${this.fxPage+1} / ${pages}`;prev.disabled=this.fxPage===0;next.disabled=this.fxPage>=pages-1;
  }

  /** The block the bottom strip shows: the selected cabinet (Frost / Vintage / Noir: its drawing has no controls), else the amp
   *  (or NAM capture head) when the chain has one, otherwise the selected block. */
  stripSlot() {
    const c = this.chainState;
    if (!isColor() && c?.types?.[this.selected] === 3) return this.selected;
    if (c?.order && catalog) {
      const a = c.order.find(s => { const k = gearKind(c.types[s], catalog.effects[c.types[s]]); return k === 'amp' || k === 'capture'; });
      if (a != null) return a;
    }
    return this.selected;
  }
  /** The amp strip: the amp's controls in a row of large knobs (value above, name below), its name very large on the right, its switch at the far right. */
  async renderInspector() {
    const s = this.stripSlot(), d = await this.live?.slot(s);
    if (s !== this.stripSlot()) return;
    this.stripShown = s;
    this.inspector.textContent = '';
    if (d) (this.vals ??= {})[s] = d;
    if (!d) { this.inspType = null; this.switchEl = null; this.switchText = null; this.inspector.appendChild(el('p', 'noparams', 'Could not read this block from the pedal.')); return; }
    const c = this.chainState, eff = catalog.effects[d.type], pos = c.order.indexOf(s), kind = gearKind(d.type, eff), amp = kind === 'amp' || kind === 'capture';
    this.inspType = d.type;
    this.inspector.style.setProperty('--effect-color', eff ? catalog.colors[eff.category] : '#56606b');
    const head = el('div', 'inspectorhead'), title = el('div', 'bandtitle');
    const cat = eff ? catalog.categories[eff.category] : '';
    title.append(el('h2', '', eff ? niceName(eff.name) : 'Empty slot'), el('div', 'eyebrow', eff ? (kind === 'cab' ? 'Cabinet' : kind === 'amp' ? 'Amp head' : kind === 'capture' ? 'NAM capture' : cat) : `Block ${pos + 1}`));
    const box = el('fieldset', 'pedalface' + (eff ? '' : ' emptyface') + (eff && !d.enabled ? ' bypassed' : '')); box.disabled = !c.editable;
    box.dataset.kind = kind;
    if (eff) box.style.setProperty('--effect-color', catalog.colors[eff.category]);
    this.switchEl = null; this.switchText = null;
    const noun = amp ? 'amp' : kind === 'cab' ? 'cabinet' : 'effect';
    const browse = el('button', 'btn primary small browse-effects', eff ? (amp ? 'Change amp' : 'Replace effect') : 'Add Effect');
    browse.type = 'button'; browse.disabled = !c.editable; browse.onclick = async () => { if (this.selected !== s) await this.select(s); this.openLibrary(); };
    if (eff) browse.title = `Pick another ${noun} model (opens the library for this block)`;
    const caption = el('span', 'stripcap', eff ? `${amp ? 'Amp' : kind === 'cab' ? 'Cabinet' : 'Effect'}, ${niceName(eff.name)}` : `Block ${pos + 1}`);
    let sw = null;
    const side = el('div', 'headbtns'); side.append(browse); head.append(caption, side);
    if (eff) {
      sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', d.enabled);
      sw.setAttribute('aria-label', `${eff.name} on`); sw.title = 'Switch this block on or off (Space)'; sw.disabled = !c.editable;
      sw.onclick = () => this.toggle(s, sw.getAttribute('aria-checked') !== 'true');
      this.switchEl = sw;
    }
    this.inspector.append(head, box);
    // Left: the amp's input jack, or what picks a model (NAM capture, cabinet). Middle: the knobs. Right: name, category and the switch.
    const left = el('div', 'stripleft');
    if (!eff) left.append(el('span', 'typeinfo', 'Choose an effect to fill this block. A new block starts switched off.'));
    else if (kind === 'amp') { const jack = el('div', 'stripinput'); jack.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="15" fill="#0c0c0e" stroke="#ffffff30" stroke-width="2"/><circle cx="20" cy="20" r="10" fill="#d9dce0"/><circle cx="20" cy="20" r="5.5" fill="#0c0c0e"/></svg>'; jack.append(el('span', 'inputlabel', 'Input')); left.append(jack); }
    if (eff && d.type === 3) {
      const cab = await this.live.cab(s); if (s !== this.stripSlot()) return;
      left.appendChild(cab ? this.cabField(s, cab) : el('p', 'noparams', 'Cabinet selection requires the IR-control firmware update.'));
    }
    if (eff && d.type === 33) left.appendChild(this.modelField(s, d.values[0] ?? eff.params[0].initial));
    box.append(left);
    if (eff) {
      if (!eff.params.length) box.appendChild(el('p', 'noparams', 'This effect has no settings.'));
      const knobs = el('div', 'knobrow'); knobs.title = 'Drag a knob up or down or scroll on it (Shift: fine), double-click for the default, or use the arrow keys.';
      eff.params.forEach((p, i) => { if (d.type !== 33 || i !== 0) knobs.appendChild(this.field(s, i, p, d.values[i] ?? p.initial)); });
      knobs.style.setProperty('--n', Math.max(1, knobs.children.length));
      if (eff.params.length) box.appendChild(knobs); else box.appendChild(el('span', 'knobrow'));
      const right = el('div', 'stripright'), pw = el('div', 'stripsw');
      this.switchText = el('span', 'switchcap', d.enabled ? 'ON' : 'OFF');
      pw.append(el('span', 'stripled' + (d.enabled ? ' lit' : '')), sw, this.switchText);
      right.append(title, pw);
      box.append(right);
    }
  }
  modelField(s,value) {
    const row=el('label','picker'), sel=el('select');
    row.append(el('span','inputlabel','MODEL'),sel);
    sel.id=`p-${s}-0`;sel.dataset.p=0;
    sel.setAttribute('aria-label','MODEL');
    for(let i=0;i<=63;i++)sel.add(new Option('',i));
    if(this.ui.addFile)sel.add(new Option('Add a model…','add'));
    if(this.ui.findOnline)sel.add(new Option('Find on TONE3000…','t3k'));
    const show=()=>{
      const models=this.ui.models?.() || {}, options=sel.options || sel.children;
      for(let i=0;i<=63;i++){options[i].text=`${String(i).padStart(2,'0')} · ${models[i]?.label || (i===0?'Built-in default':'Empty — default fallback')}`;keepName(options[i],!!models[i]?.label);}
    };
    show();sel.value=value;
    sel.addEventListener('sync',()=>{value=Number(sel.value);show();});
    sel.addEventListener('change',()=>{
      if(sel.value==='add'){sel.value=value;this.ui.addFile('amps',s);return;}
      if(sel.value==='t3k'){sel.value=value;this.ui.findOnline('amps',s);return;}
      value=Number(sel.value);this.queue(s,0,value);
    });
    return row;
  }
  cabField(s,cab) {
    const row=el('label','picker'), sel=el('select'), status=el('p','noparams');
    row.append(el('span','inputlabel','CAB'),sel,status);sel.dataset.cab='1';
    sel.setAttribute('aria-label','CAB');
    sel.add(new Option('00 · Built in',0));const cabs=this.ui.cabs?.() || {};
    const irSlots=this.irSlots || 63;
    for(let i=1;i<=irSlots;i++)sel.add(keepName(new Option(`${String(i).padStart(2,'0')} · ${cabs[i-1]?.label || (cab.number===i && cab.exists?cab.name:'Empty — built-in fallback')}`,i),!!(cabs[i-1]?.label || (cab.number===i && cab.exists))));
    if(this.ui.addFile)sel.add(new Option('Add a cabinet…','add'));
    if(this.ui.findOnline)sel.add(new Option('Find on TONE3000…','t3k'));
    const show=c=>{
      const latest=this.ui.cabs?.() || {}, options=sel.options || sel.children;
      for(let i=1;i<=irSlots;i++){options[i].text=`${String(i).padStart(2,'0')} · ${latest[i-1]?.label || (c.number===i && c.exists?c.name:'Empty — built-in fallback')}`;keepName(options[i],!!(latest[i-1]?.label || (c.number===i && c.exists)));}
      cab=c;sel.value=c.number;status.textContent=c.override?'Cabinet bypassed: CAB OVERRIDE is on in pedal settings.':c.busy?'Loading cabinet…':c.error?'Cabinet unavailable — using built in.':!c.exists?'Empty cabinet slot — using built in.':'Cabinet choice is saved with the preset.';
    };
    show(cab);this.cabSync=show;
    sel.onchange=()=>{
      if(sel.value==='add'){sel.value=cab.number;this.ui.addFile('cabs',s);return;}
      if(sel.value==='t3k'){sel.value=cab.number;this.ui.findOnline('cabs',s);return;}
      return this.act(()=>this.live.setCab(s,Number(sel.value)),'cabinet',true);
    };
    return row;
  }
  /** A vertical EQ slider on a graphic-EQ pedal. The hidden range input keeps the value, the keyboard control and
   *  what refresh()/'sync' update; drag the track or the cap, scroll (one step), double-click for 0 dB. */
  sliderField(s, i, p, v) {
    const id = `m-${s}-${i}`, row = el('div', 'field sliderfield'), inp = el('input', 'knobinput'), out = el('output', 'eqvalue');
    const track = el('div', 'eqtrack'), cap = el('div', 'eqcap'), label = el('label', 'eqlabel', eqLabel(p.name));
    inp.type = 'range'; inp.min = p.min; inp.max = p.max; inp.step = p.step; inp.id = id; inp.value = v; inp.dataset.p = i;
    label.htmlFor = id; out.htmlFor = id; label.title = p.name; track.title = `${p.name}: drag up or down, or scroll. Double-click: 0 dB.`;
    const span = p.max - p.min || 1;
    const show = () => {
      const x = Number(inp.value), t = formatValue(p, x);
      track.style.setProperty('--pos', (1 - (x - p.min) / span).toFixed(4));
      out.textContent = compactValue(p, x); inp.setAttribute('aria-valuetext', `${p.name} ${t}`); out.title = `${p.name}: ${t}`;
    };
    const set = x => {
      const st = Number(p.step) || 1, before = inp.value;
      inp.value = Math.min(p.max, Math.max(p.min, Math.round(x / st) * st));
      if (inp.value !== before) { show(); this.queue(s, i, Number(inp.value)); }
    };
    const at = e => { const r = track.getBoundingClientRect(); return p.max - Math.min(1, Math.max(0, (e.clientY - r.top) / (r.height || 1))) * span; };
    show(); inp.addEventListener('sync', show);
    inp.addEventListener('input', () => { show(); this.queue(s, i, Number(inp.value)); });
    let drag = false;
    track.addEventListener('pointerdown', e => {
      if (inp.matches(':disabled') || e.button) return;
      e.preventDefault(); e.stopPropagation(); inp.focus({ preventScroll: true });
      track.setPointerCapture(e.pointerId); drag = true; this.controlDrag = inp; row.classList.add('sliding'); set(at(e));
    });
    track.addEventListener('pointermove', e => { if (drag) set(at(e)); });
    const end = () => { drag = false; if (this.controlDrag === inp) this.controlDrag = null; row.classList.remove('sliding'); };
    track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end); track.addEventListener('lostpointercapture', end);
    track.addEventListener('wheel', e => {
      if (inp.matches(':disabled')) return;
      e.preventDefault(); const st = Number(p.step) || 1; set(Number(inp.value) + (e.deltaY < 0 ? st : -st));
    }, { passive: false });
    track.addEventListener('dblclick', () => { if (!inp.matches(':disabled')) set(p.min <= 0 && p.max >= 0 ? 0 : p.initial); });
    track.append(cap);
    row.append(track, inp, out, label); return row;
  }
  /**
   * One parameter as a pedal control. Choices: a drop-down pill. Ranges: a knob.
   * The knob is drawn over a real range input (visually hidden), which stays the
   * value, the keyboard control and what refresh()/'sync' update. Drag up/down or
   * use the wheel to turn it (Shift: fine), double-click: back to the default.
   */
  field(s, i, p, v, mini = false) {
    const id = `${mini ? 'm' : 'p'}-${s}-${i}`, label = el('label', 'knoblabel', mini ? p.name.replace(/\s+/g, '').slice(0, 6) : p.name);
    label.htmlFor = id;
    if (mini) { label.title = p.name; label.setAttribute('aria-label', p.name); }
    if (p.labels && p.labels.length === 2 && mini) {
      // On a pedal: a small slide switch under the knob panel (value, keyboard and 'sync' stay on the hidden <select>).
      const row = el('div', 'field pedalswitch'), inp = el('select', 'togglevalue'), tog = el('button', 'pswitch');
      p.labels.forEach((l, k) => inp.add(new Option(l, p.min + k)));
      inp.id = id; inp.value = v; inp.dataset.p = i; tog.type = 'button'; tog.setAttribute('role', 'switch'); tog.append(el('span', 'pswitch-thumb'));
      label.textContent = p.name.replace(/\s+/g, '').slice(0, 7);
      const show = () => {
        const up = Number(inp.value) !== p.min, t = `${p.name}: ${p.labels[Number(inp.value) - p.min]}`;
        tog.setAttribute('aria-checked', up); tog.setAttribute('aria-label', t); tog.title = t;
      };
      tog.onclick = e => { e.stopPropagation(); if (inp.matches(':disabled')) return; inp.value = Number(inp.value) === p.min ? p.min + 1 : p.min; show(); this.queue(s, i, Number(inp.value)); };
      inp.addEventListener('change', () => { show(); this.queue(s, i, Number(inp.value)); });
      inp.addEventListener('sync', show); show();
      row.append(tog, inp, label); return row;
    }
    if (p.labels && p.labels.length === 2) {
      // A two-way choice is a bat-lever toggle over the same <select> (value, keyboard and 'sync' stay on it).
      const row = el('div', 'field togglefield'), inp = el('select', 'togglevalue'), tog = el('button', 'toggle');
      p.labels.forEach((l, k) => inp.add(new Option(l, p.min + k)));
      inp.id = id; inp.value = v; inp.dataset.p = i; tog.type = 'button';
      const show = () => {
        const up = Number(inp.value) !== p.min;
        tog.innerHTML = toggleSvg(up); tog.setAttribute('aria-pressed', up);
        tog.setAttribute('aria-label', `${p.name}: ${p.labels[Number(inp.value) - p.min]}`);
      };
      tog.onclick = () => { inp.value = Number(inp.value) === p.min ? p.min + 1 : p.min; show(); this.queue(s, i, Number(inp.value)); };
      inp.addEventListener('change', () => { show(); this.queue(s, i, Number(inp.value)); });
      inp.addEventListener('sync', show); show();
      row.append(el('span', 'togglelabel', p.labels[1]), tog, el('span', 'togglelabel', p.labels[0]), inp, label); return row;
    }
    if (p.labels) {
      const row = el('div', 'field choicefield'), inp = el('select'), wrap = el('div', 'choicepill');
      p.labels.forEach((l, k) => inp.add(new Option(l, p.min + k)));
      inp.id = id; inp.value = v; inp.dataset.p = i;
      inp.addEventListener('change', () => this.queue(s, i, Number(inp.value)));
      wrap.append(inp, el('span', 'choicecaret', '▾'));
      row.append(el('div', 'knobvalue choicehead', ' '), wrap, label); return row;
    }
    const row = el('div', 'field knobfield' + (mini ? ' minifield' : '')), out = el('output', 'knobvalue'), inp = el('input', 'knobinput');
    inp.type = 'range'; inp.min = p.min; inp.max = p.max; inp.step = p.step; inp.id = id; inp.value = v; inp.dataset.p = i;
    out.htmlFor = id;
    const knob = el('div', 'knob');
    knob.innerHTML = knobSvg(); knob.title = `${p.name}: drag up or down, or scroll (Shift: fine). Double-click: default.`;
    const pointer = knob.querySelector?.('.knob-pointer');
    const span = p.max - p.min || 1;
    const show = () => {
      const x = Number(inp.value), t = formatValue(p, x), pct = (x - p.min) / span;
      out.textContent = mini ? compactValue(p, x) : t; if (mini) out.title = `${p.name}: ${t}`; inp.setAttribute('aria-valuetext', t);
      knob.style.setProperty('--pct', pct.toFixed(4));
      pointer?.setAttribute('transform', `rotate(${(-135 + 270 * pct).toFixed(1)} 60 60)`);
    };
    const set = x => {
      const before = inp.value; inp.value = Math.min(p.max, Math.max(p.min, x));
      if (inp.value !== before) { show(); this.queue(s, i, Number(inp.value)); }
    };
    show(); inp.addEventListener('sync', show);
    inp.addEventListener('input', () => { show(); this.queue(s, i, Number(inp.value)); });
    let drag = null;
    knob.addEventListener('pointerdown', e => {
      if (inp.matches(':disabled') || e.button) return;
      e.preventDefault(); inp.focus({ preventScroll: true });
      knob.setPointerCapture(e.pointerId); drag = { y: e.clientY, v: Number(inp.value) }; this.controlDrag = inp; knob.classList.add('turning');
    });
    knob.addEventListener('pointermove', e => {
      if (!drag) return;
      const px = e.shiftKey ? 600 : 160;          // pixels for a full sweep
      set(drag.v + (drag.y - e.clientY) / px * span);
    });
    const end = () => { drag = null; if (this.controlDrag === inp) this.controlDrag = null; knob.classList.remove('turning'); };
    knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end); knob.addEventListener('lostpointercapture', end);
    knob.addEventListener('wheel', e => {
      if (inp.matches(':disabled')) return;
      e.preventDefault();
      const step = Math.max(Number(p.step) || 1, e.shiftKey ? 0 : span / 50);
      set(Number(inp.value) + (e.deltaY < 0 ? step : -step));
    }, { passive: false });
    knob.addEventListener('dblclick', () => { if (!inp.matches(':disabled')) set(p.initial); });
    const dial = el('div', 'knobdial'); dial.append(knob, inp);
    row.append(out, dial, label); return row;
  }
  async refresh(c) {
    this.chainState = c;
    if (this.strip?.querySelector) await this.syncStrip(c);
    if (this.paused || this.controlDrag || this.pending.size) return;
    const s = this.stripSlot(), d = await this.live?.slot(s);
    if (!d || s !== this.stripSlot() || this.busy || this.pending.size || this.paused || this.controlDrag) return;
    if (d.type !== this.inspType) { await this.renderInspector(); return; }
    this.paintStrip(d.enabled);
    if(d.type===3){const cab=await this.live.cab(s);if(cab && s===this.stripSlot() && !this.busy && document.activeElement!==this.inspector.querySelector('[data-cab]'))this.cabSync?.(cab);if(cab && !this.busy && !document.activeElement?.closest?.('.cabpick'))this.cabFace?.[s]?.(cab);}
    d.values.forEach((v, p) => {
      const inp = this.inspector.querySelector(`[data-p="${p}"]`);
      if (inp && document.activeElement !== inp) {
        const changed=Number(inp.value)!==v;
        if(changed)inp.value=v;
        if(changed || (d.type===33 && p===0))inp.dispatchEvent(new Event('sync'));
      }
    });
  }

  /** Poll: bring the knobs and switches on the pedals up to date with the pedal (what was changed there). */
  async syncStrip(c) {
    if (Date.now() - (this.loadedAt || 0) >= 4000) { try { await this.loadValues(c, true); } catch { return; } }   // the six slots are read every ~4 s, not every poll
    if (this.busy || this.pending.size || this.paused || this.controlDrag) return;
    for (const b of this.strip.children) {
      const s = Number(b.dataset.slot), d = this.vals?.[s];
      if (!d || d.type !== c.types[s]) continue;
      this.paintSwitch(s, d.enabled);
      d.values.forEach((v, p) => {
        const inp = b.querySelector(`[data-p="${p}"]`);
        if (inp && document.activeElement !== inp && Number(inp.value) !== v) { inp.value = v; inp.dispatchEvent(new Event('sync')); }
      });
    }
  }

  queue(s, p, v, record = true) {
    if (!this.live) return;
    this.edits = (this.edits || 0) + 1;
    this.lastParamAt = Date.now();
    const d = this.vals?.[s];
    if (d) { const was = d.values[p]; if (record && was !== undefined && was !== v) this.record({ kind: 'param', s, p, from: was, to: v }); d.values[p] = v; }
    this.mirror(s, p, v);
    this.pending.set(`${s}:${p}`, v);
    if (this.paramWork) return;
    const live = this.live, pending = this.pending;
    this.paramWork = new Promise(resolve => setTimeout(async () => {
      try { await this.flushParams(live, pending); }
      finally { if (this.pending === pending) this.paramWork = null; resolve(); }
    }, 40));
  }
  /** One parameter request at a time, retaining the newest value of each knob while the pedal catches up. */
  async flushParams(live, pending) {
    try { await this.inflight; } catch { /* a failed poll must not swallow edits */ }
    const current = () => this.live === live && this.pending === pending;
    let failed = false;
    while (current() && pending.size) {
      const key = pending.keys().next().value, [s, p] = key.split(':').map(Number), type = this.vals?.[s]?.type;
      let value, ok = false;
      for (let attempt = 0; attempt < 4 && current(); attempt++) {
        value = pending.get(key);
        try { ok = await live.setParam(s, p, value); } catch { ok = false; }
        if (!current()) return;
        if (ok) break;
        if (attempt === 3) break;
        await new Promise(r => setTimeout(r, 40 * (attempt + 1)));
        if (!current()) return;
        // Never retry an old knob value onto an effect replaced by another controller.
        let d = null; try { d = await live.slot(s); } catch { /* report the failed write below */ }
        if (!current()) return;
        if (type == null || !d || d.type !== type) break;
      }
      this.edits++; this.lastParamAt = Date.now();
      if (ok) { this.ui.edited(); if (pending.get(key) === value) pending.delete(key); }
      else { pending.delete(key); failed = true; this.loadedAt = 0; }
      if (ok && p === STEREO && this.chainState?.types[s] === NAM) await this.updateChainMode();   // Terror: the STEREO switch moved by hand
      if (pending.size) await new Promise(r => setTimeout(r, 40));
    }
    // Keep the captured pointer and controls intact even if a real, persistent busy state needs reporting.
    if (failed && current()) this.ui.refused('The pedal could not apply a control value. Wait for its current operation to finish, then try again.');
  }
  async act(fn, what, rerender = false) {
    if (!this.live) return;
    this.busy = true; this.edits = (this.edits || 0) + 1; let ok = false;
    try { ok = await fn(); } catch { ok = false; }
    finally { this.busy = false; this.edits++; }
    if (ok) this.ui.edited();
    else this.ui.refused(what === 'dual' ? 'The pedal did not set up two NAM blocks: the chain may not fit (DSP LIMIT), or this firmware has no STEREO switch on the NAM block.'
      : what === 'heads' ? 'The pedal did not set up the two amps: the chain may not fit (DSP LIMIT).'
      : what === 'one' ? 'The pedal did not remove the second amp (it may be busy); try again in a moment.'
      : what === 'effect' ? 'The pedal did not accept that effect in this block (it may be busy, or the chain would not fit).'
      : what === 'order' ? 'The pedal did not accept the new order (it may be busy). Reordering from the website needs Frost 32p or later.'
      : 'The pedal is busy; try again in a moment.');
    if ((rerender || !ok) && this.live) { const c = await this.live.chain(); if (c) { this.noteRefusals(c); await this.render(c); } }
    return ok;
  }
}

