// The Harmony page's Regions tab: one region of the neck at a time (a box of the pentatonic), the other scales and the
// arpeggios that fit over the chord inside it, and the ways up and down into the next region. When the chord changes (the
// Looper, "Listen" or a click) the hand stays: the region nearest to the same frets is shown, with that chord's notes.
// The guitar can be heard, and each step of the study says what has to be played. The neck's arithmetic is in regions.js.
import { STEPS, GUITAR, BASS, pentatonic, regionsOf, regionAt, placed, ways, wayLine, layers, chosen, goal, doneKey, cleanDone } from './regions.js?v=1.14.0';
import { LEVEL_NAMES } from './improv.js?v=1.14.0';
import { isBlue, dayOf } from './train.js?v=1.14.0';
import { voicing, chordEvents, midiName } from './keys.js?v=1.14.0';
import { hearGuitar } from './guitar.js?v=1.14.0';
import { translate } from './i18n.js?v=1.14.0';
import { degreeName } from './melody.js?v=1.14.0';

const KEY = 'frost.harmony.regions', EACH = 0.27, LEAD = 0.7, LATE_MS = 260;
const mod = (n, m) => ((n % m) + m) % m;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const readDone = () => { try { return cleanDone(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return {}; } };

export class RegionsView {
  constructor(host) {
    this.host = host; this.done = readDone(); this.ear = null; this.got = new Map(); this.bars = []; this.last = null; this.was = null; this.run = null;
    const o = host.o.reg && typeof host.o.reg === 'object' ? host.o.reg : {};
    host.o.reg = { at: Number.isFinite(o.at) ? o.at : 5, base: o.base === 'key' ? 'key' : 'chord', step: STEPS[o.step] ? o.step : o.step === -1 ? -1 : 0, sc: typeof o.sc === 'string' ? o.sc : '', arp: typeof o.arp === 'string' ? o.arp : '' };
  }
  get on() { return this.host.tab === 'regions'; }
  /** Keys, the first time: the chord's own scale and arpeggio, not the pentatonic alone. */
  start() { const s = this.host.o.reg; if (!s.sc && !s.arp && !this.host.o.keysSeen) { this.host.o.keysSeen = true; Object.assign(s, { sc: 'mode', arp: 'own', step: -1 }); } }
  /** Everything about the chord shown: its regions, the one under the hand, the ones beside it, and what is shown inside. */
  now(cur = this.host.current) {
    const h = this.host, o = h.o, s = o.reg, chord = cur.base, field = o.field, next = h.nextChord(cur), open = o.inst === 'bass' ? BASS : GUITAR;
    const pent = pentatonic(chord, { key: s.base === 'key' ? { tonic: o.tonic, field, blues: isBlue(h.bars()) } : null, next, field });
    const list = regionsOf(pent, open), i = regionAt(list, s.at), ch = chosen(chord, s, { next, field }), shown = layers(pent, ch.scale, ch.arp), kinds = new Map([...shown].map(([pc, n]) => [pc, n.kind]));
    const r = list[i], up = list[i + 1] || null, down = list[i - 1] || null, step = STEPS[s.step] && o.inst !== 'keys' ? s.step : -1, other = up || down;
    return { chord, next, open, pent, list, i, r, up, down, other, ...ch, shown, kinds, step, waysUp: ways(r, up, kinds, 1), waysDown: ways(r, down, kinds, -1), goal: goal(step, r, other, shown, open), id: `${chord.name}|${pent.id}|${r.lo}|${s.step}|${s.sc}|${s.arp}|${open.length}` };
  }
  // ---- the page's pieces: the steps at the top, the hand's tools under the neck, the notes on it, the line that says what
  steps(cur) {
    if (this.host.o.inst === 'keys') return '';
    const N = this.now(cur);
    return `<div class="hmseg rgsteps" role="group" aria-label="Steps of the study">${STEPS.map((x, i) => { const ok = this.done[doneKey(N.pent, N.r, i)] !== undefined, on = N.step === i; return `<button type="button" data-rgstep="${i}" aria-pressed="${on}" class="${ok ? 'ok' : ''}" title="${esc(x.name)}"><span data-i18n-skip>${i + 1}${ok ? ' ✓' : ''}</span>${on ? ` · <span>${esc(x.name)}</span>` : ''}</button>`; }).join('')}</div>`;
  }
  /** In the options: which pentatonic the regions are made of. */
  options() {
    const s = this.host.o.reg;
    return `<span class="ctllabel">Pentatonic</span><div class="hmseg" role="group" aria-label="Pentatonic"><button type="button" data-rgbase="chord" aria-pressed="${s.base === 'chord'}" title="Each chord with its own pentatonic: the drawing changes with the chord, close to the hand">Pentatonic of the chord</button><button type="button" data-rgbase="key" aria-pressed="${s.base === 'key'}" title="The same pentatonic over every chord: the drawing stays and the notes to land on change">Of the key</button></div>`;
  }
  tools(cur) {
    const N = this.now(cur), keys = this.host.o.inst === 'keys', sound = this.host.hooks.sound ? '' : ' disabled';
    const opt = (list, id, name) => [1, 2, 3].map(lv => { const l = list.filter(x => x.lv === lv); return l.length ? `<optgroup label="${LEVEL_NAMES[lv]}">${l.map(x => `<option value="${x.id}"${x.id === id ? ' selected' : ''} data-i18n-skip>${esc(name(x))}</option>`).join('')}</optgroup>` : ''; }).join('');
    const say = t => translate(t) ?? t, pick = (what, label, none, list, on, name) => `<label class="hmrlevel rgpick"><span class="hmnextlabel"><span>${label}</span></span><select data-rgpick="${what}" aria-label="${label}"><option value="">${none}</option>${opt(list, on?.id, name)}</select></label>`;
    const where = keys ? '' : `<span class="hmshape rgat" role="group" aria-label="Region of the neck"><button type="button" class="hmtool" data-rg="down" title="The region below"${N.down ? '' : ' disabled'}>‹</button><span><span>Frets</span> <b data-i18n-skip>${N.r.lo}–${N.r.hi}</b></span><button type="button" class="hmtool" data-rg="up" title="The region above"${N.up ? '' : ' disabled'}>›</button></span>`;
    const path = keys ? '' : `<button type="button" class="hmtool hmmelbtn" data-rg="playdown" aria-pressed="${this.run?.dir === -1}" title="Hear the way into the region below"${N.down ? sound : ' disabled'}>↓ <span>Way down</span></button><button type="button" class="hmtool hmmelbtn" data-rg="playup" aria-pressed="${this.run?.dir === 1}" title="Hear the way into the region above"${N.up ? sound : ' disabled'}>↑ <span>Way up</span></button>`;
    const hear = keys ? '' : `<button type="button" class="btn rgear" data-rg="ear" aria-pressed="${!!this.ear}" title="The guitar by USB, one note at a time: each note lights up on the neck and the step counts it"${sound}>${this.ear ? 'Stop listening' : 'Listen to me'}</button>`;
    return where
      + pick('sc', 'Scale', 'Only the pentatonic', N.scales.filter(x => x.id !== N.pent.id), N.scale, x => `${x.root} ${say(x.name)}`)
      + pick('arp', 'Arpeggio', 'No arpeggio', N.arps, N.arp, x => x.name) + path + (this.ear ? this.tally(N) : '') + hear;
  }
  /** What the guitar has played of the step: "7/12", or the bars of the progression with a note of their chord. */
  tally(N) {
    const bars = STEPS[N.step]?.bars, n = this.host.bars().length;
    if (bars) return `<b class="rgtally" data-i18n-skip>${this.bars.filter(x => x === 'ok').length}/${n}</b>`;
    return N.goal.size ? `<b class="rgtally" data-i18n-skip>${[...N.goal].filter(m => this.heardOf(N).has(m)).length}/${N.goal.size}</b>` : '';
  }
  heardOf(N) { if (!this.got.has(N.id)) { if (this.got.size > 60) this.got.clear(); this.got.set(N.id, new Set()); } return this.got.get(N.id); }
  /** The region on the neck: the hand's area, the pentatonic strong, the notes added in white, the arpeggio ringed, the
   *  rest of the pentatonic faint, and an arrow along the string where the hand can slide out. */
  dots(parts, cur, g) {
    const N = this.now(cur), { r } = N, o = this.host.o, two = STEPS[N.step]?.two && N.other, name = n => esc(o.show === 'name' ? n.name : degreeName(n.iv)), heard = this.ear ? this.heardOf(N) : new Set(), lit = this.ear && this.last && performance.now() - this.last.t < 1500 ? this.last.midi : null;
    const area = (x, cls) => { const a = g.X(x.lo ? g.OPEN + (x.lo - 1) * g.fw : 4), b = g.X(g.OPEN + x.hi * g.fw); return `<rect x="${Math.min(a, b)}" y="${g.TOP - 14}" width="${Math.abs(b - a)}" height="${g.L * g.GAP + 28}" rx="10" class="hmspan ${cls}"/>`; };
    parts.push('<defs><marker id="rgarrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="hmarrowhead"/></marker></defs>', area(r, 'rgarea'), two ? area(N.other, 'rgother') : '');
    const here = placed([...N.shown.keys()], r, N.open), seen = new Set(here.map(p => `${p.string}.${p.fret}`)), side = [];
    if (two) for (const p of placed([...N.shown].filter(([, n]) => !n.add).map(([pc]) => pc), N.other, N.open)) if (!seen.has(`${p.string}.${p.fret}`)) { seen.add(`${p.string}.${p.fret}`); side.push(p); }
    const land = new Set([...N.waysUp, ...N.waysDown].map(w => `${w.string}.${w.to}`)), pents = new Set(N.pent.notes.map(n => n.pc));
    N.open.forEach((op, s) => { for (let f = 0; f <= 15; f++) { const pc = mod(op + f, 12), k = `${s}.${f}`; if (!pents.has(pc) || seen.has(k)) continue; const n = N.shown.get(pc);
      parts.push(`<g class="hmdot rg far${land.has(k) ? ' land' : ''}" data-at="${k}"><circle cx="${g.cx(f)}" cy="${g.y(s)}" r="${land.has(k) ? 12 : 5}"/>${land.has(k) ? `<text x="${g.cx(f)}" y="${g.y(s)}">${name(n)}</text>` : ''}</g>`); } });
    for (const w of [...N.waysUp, ...N.waysDown]) { const a = g.cx(w.from), b = g.cx(w.to), d = Math.sign(b - a), y = g.y(w.string) - 1; parts.push(`<path class="hmpath rgway" d="M${(a + d * 15).toFixed(1)},${y - 9} Q${((a + b) / 2).toFixed(1)},${y - 24} ${(b - d * 11).toFixed(1)},${y - 11}" marker-end="url(#rgarrow)"/>`); }
    const dot = (p, extra = '') => { const n = N.shown.get(p.pc), add = n.add, rad = n.arp ? 16 : add ? 12.5 : 14.5;
      parts.push(`<g class="hmdot rg ${n.gone ? 'gone' : add ? 'add' : 'pent'}${n.arp ? ' arp' : ''}${n.iv === '1' ? ' one' : ''}${heard.has(p.midi) ? ' got' : ''}${lit === p.midi ? ' lit' : ''}${name(n).length > 2 ? ' long' : ''}${extra}" data-at="${p.string}.${p.fret}"><circle cx="${g.cx(p.fret)}" cy="${g.y(p.string)}" r="${rad}"/><text x="${g.cx(p.fret)}" y="${g.y(p.string)}">${name(n)}</text></g>`); };
    for (const p of side) dot(p, ' side'); for (const p of here) dot(p);
    if (STEPS[N.step]?.bars && N.next) {                      // where the next chord's 3rd is under the hand: the way into it
      const third = N.next.tones[1]; for (const p of placed([third.pc], r, N.open)) parts.push(`<g class="hmdot phr next over"><circle cx="${g.cx(p.fret)}" cy="${g.y(p.string)}" r="20"/>${N.shown.has(p.pc) ? '' : `<text x="${g.cx(p.fret)}" y="${g.y(p.string)}">${esc(third.name)}</text>`}</g>`);
    }
  }
  /** On the keyboard there is no hand's region: the same layers in every octave. */
  marks(cur) { const N = this.now(cur), out = new Map(); for (let m = 48; m <= 83; m++) { const n = N.shown.get(m % 12); if (n && !n.gone) out.set(m, { role: n.arp ? 'root' : n.add ? 'tension' : 'chord', label: this.host.o.show === 'name' ? n.name : degreeName(n.iv) }); } return out; }
  facts(cur) {
    const N = this.now(cur), s = STEPS[N.step], root = N.pent.root, L = this.last;
    const heard = this.ear && L && performance.now() - L.t < 4000 ? `<span class="hmfact rgheard ${L.kind}"><span>You played</span> <b data-i18n-skip>${esc(L.name)}${L.iv ? ` (${esc(L.iv)})` : ''}</b> <span>${{ arp: 'a note of the chord', in: 'in the scale', out: 'outside: slide a fret' }[L.kind]}</span></span>` : '';
    const what = `<span class="hmfact"><b data-i18n-skip>${esc(root)}</b> <b>${esc(N.pent.name)}</b>${this.host.o.inst === 'keys' ? '' : ` · <span>drawing</span> <b data-i18n-skip>${N.r.shape}/5</b>`}</span>`;
    return what + (heard || `<span class="hmmodetext">${s ? `<b>${esc(s.name)}</b> · <span>${esc(s.text)}</span>` : `<span>${esc((N.scale || N.arp || N.pent).text)}</span>`}</span>`);
  }
  legend(color) { return `<span class="hmlegend rglegend" style="--c:${color}"><i class="pent"></i><span>pentatonic</span><i class="add"></i><span>added</span><i class="arp"></i><span>arpeggio</span></span>`; }
  /** A list just opened is not drawn again under the finger while the Looper goes on. */
  get holding() { return this.on && (this.hold || 0) > performance.now(); }
  // ---- what is pressed
  bind(box) {
    box.querySelectorAll('[data-rg]').forEach(b => { b.onclick = () => this.act(b.dataset.rg); });
    box.querySelectorAll('[data-rgbase]').forEach(b => { b.onclick = () => this.set({ base: b.dataset.rgbase }); });
    box.querySelectorAll('[data-rgstep]').forEach(b => { b.onclick = () => { const i = Number(b.dataset.rgstep); this.bars = []; this.set({ step: i, sc: STEPS[i].sc, arp: STEPS[i].arp }); }; });
    box.querySelectorAll('[data-rgpick]').forEach(b => { b.onpointerdown = b.onfocus = () => { this.hold = performance.now() + 8000; }; b.onblur = () => { this.hold = 0; }; b.onchange = () => { this.hold = 0; this.set({ [b.dataset.rgpick]: b.value, step: -1 }); }; });
  }
  set(x) { this.quiet(); Object.assign(this.host.o.reg, x); this.host.save(); this.host.render(); }
  act(what) {
    if (what === 'ear') { if (this.ear) this.close(); else this.listen(); return; }
    const N = this.now();
    if (what === 'up' || what === 'down') { const r = N[what]; if (r) this.set({ at: r.mid }); return; }
    const dir = what === 'playup' ? 1 : -1, again = this.run?.dir === dir; this.quiet(); if (again) this.host.render(); else this.play(N, dir);
  }
  /** A click on the neck chooses the region there. */
  neckClick(fret) { const N = this.now(), i = regionAt(N.list, fret); if (i !== N.i) this.set({ at: N.list[i].mid }); }
  /** The way into the next region, heard over the chord, each note lit as it sounds. */
  async play(N, dir) {
    const h = this.host, sound = h.hooks.sound, other = dir > 0 ? N.up : N.down, list = dir > 0 ? N.waysUp : N.waysDown, w = list.reduce((a, b) => (b.cost < a.cost ? b : a), list[0]); if (!sound || !w) return;
    const { notes } = wayLine(N.r, other, w, N.kinds, dir), v = voicing(N.chord.tones.map(t => t.pc), N.chord.root.pc), run = this.run = { dir, item: null };
    const looping = h.hooks.loopStatus?.()?.playing; if (!looping) { h.stopListen(true); sound.stopAll(); }
    h.render();
    const up = N.open === BASS ? 12 : 0, end = LEAD + notes.length * EACH, ev = notes.map((n, i) => ({ at: LEAD + i * EACH, midi: n.midi + up, dur: i === notes.length - 1 ? 1.1 : EACH * 1.1, kind: 'lead' }));
    try { run.item = await sound.play([...(looping ? [] : chordEvents(v, 0, end + 0.8, 0.45)), ...ev], { seconds: Math.min(12, end + 1.8) }); } catch { run.item = null; }
    if (this.run !== run) { run.item?.stop(); return; }
    const t0 = performance.now() + 30; let at = null;
    const frame = () => {
      if (this.run !== run) return;
      const t = (performance.now() - t0) / 1000 - LEAD, i = Math.floor(t / EACH);
      if (i >= notes.length + 3 || !this.on) { this.quiet(); h.render(); return; }
      const n = notes[Math.min(i, notes.length - 1)], k = i >= 0 && n ? `${n.string}.${n.fret}` : null, neck = h.q('neck');
      if (k !== at || (k && !neck.querySelector('.rg.lit'))) { neck.querySelectorAll('.rg.lit').forEach(e => e.classList.remove('lit')); if (k) neck.querySelector(`.rg[data-at="${k}"]`)?.classList.add('lit'); at = k; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  quiet() { const r = this.run; this.run = null; r?.item?.stop(); }
  // ---- the guitar heard, over the Looper, over "Listen" or alone
  async listen() {
    const h = this.host, sound = h.hooks.sound; if (!sound || this.opening) return;
    this.opening = true; this.got.clear(); this.bars = []; this.last = null; this.was = null;
    try { this.ear = await hearGuitar(sound, m => this.heard(m), { holdMs: 120 }); } catch (e) { h.hooks.toast?.(`The guitar could not be heard: ${e.message || e}`, 'bad'); }
    this.opening = false; if (!this.on) { this.close(true); return; }
    clearInterval(this.watch); this.watch = setInterval(() => { if (!h.root.isConnected || h.root.offsetParent === null || h.train?.open) this.close(true); else if (this.last && !this.last.old && performance.now() - this.last.t > 4000) { this.last.old = true; h.render(); } }, 500);
    h.render();
  }
  close(quiet = false) { clearInterval(this.watch); const e = this.ear; this.ear = null; e?.close(); if (!quiet) this.host.render(); }
  /** Called as the page draws: leaving the tab ends what was sounding; a new bar settles the one before it. */
  sync(cur) {
    if (!this.on) { if (this.run) this.quiet(); if (this.ear) this.close(true); return; }
    const h = this.host, i = h.pick.from === 'bar' ? h.pick.i : -1, w = this.was;
    if (!w || w.i !== i || w.chord !== cur.base.name || w.key !== h.loopId()) {
      if (w && w.key !== h.loopId()) this.bars = [];
      else if (w && this.ear && w.i >= 0 && i !== w.i && !this.bars[w.i]) this.bars[w.i] = 'miss';
      if (this.ear && i >= 0 && STEPS[h.o.reg.step]?.bars) this.bars[i] = null;
      this.was = { i, chord: cur.base.name, key: h.loopId(), t: performance.now(), tones: cur.base.tones.map(t => t.pc), before: w && w.key === h.loopId() ? { i: w.i, tones: w.tones } : null };
    }
  }
  heard(midi) {
    const h = this.host; if (!this.ear || !this.on || !h.current) return;
    const N = this.now(), pc = mod(midi, 12), n = N.shown.get(pc), w = this.was, own = N.chord.tones.some(t => t.pc === pc), day = dayOf();
    const late = !own && w?.before && performance.now() - w.t < LATE_MS && w.before.tones.includes(pc);   // the end of the bar before, heard now
    const k = n || N.chord.scale.notes.find(x => x.pc === pc);        // a note of the chord's scale is never called wrong, shown or not
    this.last = { midi, t: performance.now(), name: k ? k.name : midiName(midi).replace(/-?\d+$/, ''), iv: k ? degreeName(k.iv) : '', kind: own || late ? 'arp' : k ? 'in' : 'out' };
    const s = STEPS[N.step], key = doneKey(N.pent, N.r, N.step), finish = () => {
      if (this.done[key] === undefined) h.hooks.toast?.(`Step ${N.step + 1} done on this drawing.`, 'ok');
      this.done[key] = day; try { localStorage.setItem(KEY, JSON.stringify(this.done)); } catch { /* private */ }
    };
    if (s?.bars) {
      const i = late ? w.before.i : h.pick.from === 'bar' ? h.pick.i : -1;
      if (i >= 0) { if (own || late) this.bars[i] = 'ok'; else if (!k && this.bars[i] !== 'ok') this.bars[i] = 'wrong'; }
      const all = h.bars().length; if (all && this.bars.length === all && this.bars.every(x => x === 'ok')) finish();
    } else if (N.step >= 0) { const set = this.heardOf(N), was = set.size; for (const m of N.goal) if (N.open === BASS ? mod(m - midi, 12) === 0 : m === midi) set.add(m); if (set.size !== was && [...N.goal].every(m => set.has(m))) finish(); }
    h.render();
  }
  barResult(i) { return this.ear && STEPS[this.host.o.reg.step]?.bars ? this.bars[i] || null : null; }
}
