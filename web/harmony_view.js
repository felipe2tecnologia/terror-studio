// Harmony page: the chords of a key, one colour per degree; ready progressions or your own sequence; and a guitar
// neck with the chosen chord's shapes (the ways to play it) or its arpeggio over its scale. A chord shows its shapes
// and the chords that usually come next, each with the reason; picking one of those puts it in "My sequence" and
// shows its shapes and what comes after it, and so on, each shape the one the hand reaches with least movement.
// "Loop it" puts the progression on the Looper (drums and a loop as long as the progression) and, while it plays, the
// bar's chord lights up here and on the neck, bar by bar, so you can play over it. Beside the chords that come next,
// "Embellish" lists what the chord's scale allows (C7M(9), C6(9), Csus4…, with the notes to avoid) and "Inversions" the
// chord with its 3rd, 5th or 7th in the bass; picking one changes the chord shown or the bar of My sequence.
// My sequence can be saved with a name and opened again later, in its key ("Saved", kept apart from My sequence).
// The chords can be heard (a click on one plays it; "Listen" plays the progression once, piano and bass) and shown on
// a bass's four strings or on a piano keyboard instead of the guitar; "Loop it" sends their notes too, so the Looper
// plays the chords with the drums. The theory is in harmony.js, the instrument in keys.js, the keyboard in piano.js.
import { FIELDS, chordOf, fieldChords, PROGRESSIONS, progressionChords, progressionLabel, neck, shapes, nearestShape, nextChords, vary, variations, tensions, TUNING, BASS_TUNING } from './harmony.js?v=1.14.0';
import { voicing, voicings, chordEvents, midiName } from './keys.js?v=1.14.0';
import { pianoSvg } from './piano.js?v=1.14.0';

const KEY = 'frost.harmony', MINE = 'mine', MAX_SEQ = 16, UNDO = 40;
const FRETS = 15, MARKS = [3, 5, 7, 9, 15];
const FUNC = { T: 'Tonic', S: 'Subdominant', D: 'Dominant' };
const SEQ_BEAT = { major: 'Pop', minor: 'Rock' };      // the Looper's beat for My sequence
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const spec = x => ({ d: x.d, ...(x.q ? { q: x.q } : {}), ...(x.from ? { from: x.from } : {}) });
const specId = x => `${x.d}${x.q || ''}${x.from ? `/${x.from}` : ''}${x.v ? `~${x.v}` : ''}`;
const TABS = [['next', 'Next chords'], ['color', 'Embellish'], ['inv', 'Inversions']];
const IN_BASS = ['', '3rd in the bass', '5th in the bass', '7th in the bass'];
const INSTS = ['guitar', 'bass', 'keys'];
// Saved sequences: a list of its own in this browser, newest first, each with its name, key, chord size and bars.
const SAVED_KEY = 'frost.harmony.saved', MAX_SAVED = 100, NAME_MAX = 40, PER_PAGE = 6;
const savedItem = x => ({ d: x.d, ...(x.q ? { q: x.q } : {}), ...(x.from ? { from: x.from } : {}), ...(x.v ? { v: x.v } : {}), shape: Number.isInteger(x.shape) ? x.shape : -1 });
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The saved sequences that can be read back; anything broken is left out. */
export function cleanSaved(raw) {
  if (!Array.isArray(raw)) return [];
  const bar = x => x && Number.isInteger(x.d) && x.d >= 0 && x.d < 7 && ['q', 'from', 'v'].every(k => x[k] === undefined || typeof x[k] === 'string');
  return raw.filter(e => e && typeof e.name === 'string' && e.name.trim() && (e.field === 'major' || e.field === 'minor')
    && Number.isInteger(e.tonic) && e.tonic >= 0 && e.tonic < 12 && Array.isArray(e.seq) && e.seq.length && e.seq.every(bar))
    .map(e => ({ name: e.name.trim().slice(0, NAME_MAX), field: e.field, tonic: e.tonic, tetrad: e.tetrad !== false, seq: e.seq.slice(0, MAX_SEQ).map(savedItem), at: Number(e.at) || 0 }));
}
/** The list with `entry` first; one with the same name (case aside) is replaced. */
export function putSaved(list, entry) {
  return [entry, ...list.filter(e => !sameName(e.name, entry.name))].slice(0, MAX_SAVED);
}
const readSaved = () => { try { return cleanSaved(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); } catch { return []; } };
const writeSaved = list => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); return true; } catch { return false; } };
const shapeCache = new Map();
const shapesOf = c => { const k = `${c.name}:${c.tones.map(t => t.pc)}`; if (!shapeCache.has(k)) shapeCache.set(k, shapes(c, FRETS)); return shapeCache.get(k); };
/** Lowest and highest pressed fret of a shape (0, 0 when every string is open). */
const span = frets => { const p = frets.filter(f => f > 0); return p.length ? [Math.min(...p), Math.max(...p)] : [0, 0]; };

export class HarmonyView {
  /** hooks: loop(chart) sends a progression to the Looper; sound (web/sound.js) plays chords; tempo() the Looper's bpm. */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.now = null;
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { tonic: 0, field: 'major', tetrad: true, show: 'iv', view: 'shapes', lefty: false, tab: 'next', prog: { major: 'pop', minor: 'andalusian' }, inst: 'guitar', hear: true, ...saved };
    if (!INSTS.includes(this.o.inst)) this.o.inst = 'guitar';
    this.playback = null;            // "Listen": the progression playing once (piano and bass), bar by bar
    const seq = this.o.seq || {};
    this.o.seq = { major: Array.isArray(seq.major) ? seq.major : [], minor: Array.isArray(seq.minor) ? seq.minor : [] };
    const named = this.o.named || {};               // the saved sequence My sequence came from: its name is offered again
    this.o.named = { major: typeof named.major === 'string' ? named.major : '', minor: typeof named.minor === 'string' ? named.minor : '' };
    this.saved = { open: false, page: 0, ask: '', msg: '' };   // the Saved panel: page, the name asked to delete, a message
    this.pick = { from: 'bar', i: 0 };
    this.fieldShape = -1;            // the shape of a chord of the key shown on its own (-1: the nearest to the last one shown)
    this.fieldVar = '';              // and its embellishment or inversion ('' the chord itself)
    this.barShape = {};              // ready progressions: "chart id.bar" → the shape chosen for that bar
    this.shownFrets = null;          // the shape on the neck now: the next chord's shape is the nearest to it
    this.undo = { major: [], minor: [] };
    this.build(); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  build() {
    this.root.innerHTML = `
      <div class="hmbar">
        <label class="hmkey"><span class="ctllabel">Key</span><select data-role="tonic" data-i18n-skip></select></label>
        <div class="hmseg" role="group" aria-label="Field" data-role="field"><button type="button" data-v="major">Major</button><button type="button" data-v="minor">Minor</button></div>
        <div class="hmseg" role="group" aria-label="Chords" data-role="size"><button type="button" data-v="3">Triads</button><button type="button" data-v="4">Tetrads</button></div>
        <span class="ctlgap"></span>
        <div class="hmseg" role="group" aria-label="On the neck" data-role="view"><button type="button" data-v="shapes" title="The ways to play the chord: the chosen one strong, the others faint. Click a faint one to choose it.">Shapes</button><button type="button" data-v="scale" title="The chord's notes over its scale on the whole neck.">Scale</button></div>
        <div class="hmseg" role="group" aria-label="Labels" data-role="show"><button type="button" data-v="iv">Intervals</button><button type="button" data-v="name">Notes</button></div>
        <div class="hmseg" role="group" aria-label="Instrument" data-role="inst"><button type="button" data-v="guitar">Guitar</button><button type="button" data-v="bass" title="A bass's four strings: E A D G">Bass</button><button type="button" data-v="keys" title="A piano keyboard: the chord as the Looper plays it, or its scale">Keys</button></div>
        <button type="button" class="hmtool hmhear" data-role="hear" title="Play each chord you click">♪ <span>Sound</span></button>
        <label class="lpcheck hmlefty"><input type="checkbox" data-role="lefty"> Left-handed</label>
      </div>
      <div class="hmfield" role="group" aria-label="Chords of the key" data-role="chords"></div>
      <div class="hmprog">
        <div class="hmprogs" role="group" aria-label="Progressions" data-role="progs"></div>
        <div class="hmstrip" data-role="strip"></div>
        <button class="btn ghost small hmlisten" type="button" data-role="listen" title="The progression once, piano and bass, at the Looper's tempo">Listen</button>
        <button class="btn primary small hmloop" type="button" data-role="loop" title="Drums and a loop as long as the progression, on the Looper. While it plays, the bar's chord lights up here and on the neck.">Loop it</button>
        <div class="hmsaved" data-role="saved" role="dialog" aria-label="Saved sequences" hidden>
          <form class="hmsaveform" data-role="saveform">
            <input type="text" data-role="savename" maxlength="${NAME_MAX}" placeholder="Name of My sequence" aria-label="Name of My sequence" autocomplete="off" spellcheck="false">
            <button type="submit" class="btn primary small" data-role="savebtn">Save</button>
            <button type="button" class="hmtool" data-role="saveclose" title="Close" aria-label="Close">✕</button>
          </form>
          <div class="hmsavedmsg" data-role="savedmsg" aria-live="polite"></div>
          <div class="hmsavedlist" data-role="savedlist"></div>
          <div class="hmsavedfoot"><span>Kept in this browser.</span><span class="hmsavedpages" data-role="savedpages"></span></div>
        </div>
      </div>
      <div class="hmnext" data-role="next"></div>
      <div class="hmneck" data-role="neck" data-i18n-skip></div>
      <div class="hmguide" data-role="guide"></div>`;
    const tonic = this.q('tonic');
    tonic.onchange = () => { this.o.tonic = Number(tonic.value); this.fieldShape = -1; this.changed(); };
    const seg = (role, key, parse) => this.q(role).querySelectorAll('button').forEach(b => { b.onclick = () => { this.o[key] = parse(b.dataset.v); this.changed(); }; });
    seg('field', 'field', v => v); seg('size', 'tetrad', v => v === '4'); seg('show', 'show', v => v); seg('view', 'view', v => v); seg('inst', 'inst', v => v);
    this.q('hear').onclick = () => { this.o.hear = !this.o.hear; this.changed(); };
    this.q('listen').onclick = () => (this.playback ? this.stopListen() : this.listen());
    this.q('lefty').onchange = e => { this.o.lefty = e.target.checked; this.changed(); };
    this.q('loop').onclick = () => { if (this.bars().length) this.hooks.loop?.(this.chart()); };
    this.q('neck').onclick = e => this.neckClick(e);
    const name = this.q('savename');
    this.q('saveform').onsubmit = e => { e.preventDefault(); this.saveSeq(name.value); };
    name.oninput = () => { this.saved.msg = ''; this.renderSaved(); };
    this.q('saveclose').onclick = () => this.closeSaved();
    document.addEventListener('pointerdown', e => { if (this.saved.open && !e.target.closest?.('[data-role="saved"], [data-saved]')) this.closeSaved(); });
    document.addEventListener('keydown', e => { if (this.saved.open && e.key === 'Escape') this.closeSaved(); });
    globalThis.addEventListener?.('resize', () => this.placeSaved());
  }
  changed() { this.stopListen(true); this.save(); this.render(); }
  /** A key chosen elsewhere (the Study page's circle of fifths): shown here with its chords. */
  setKey(tonic, field) {
    this.o.tonic = ((tonic % 12) + 12) % 12; this.o.field = field === 'minor' ? 'minor' : 'major';
    this.pick = { from: 'field', i: 0 }; this.fieldShape = -1; this.fieldVar = ''; this.changed();
  }
  mine() { return this.o.prog[this.o.field] === MINE; }
  seq() { return this.o.seq[this.o.field]; }
  prog() { const list = PROGRESSIONS[this.o.field]; return list.find(p => p.id === this.o.prog[this.o.field]) || list[0]; }
  /** The bars of the progression shown: [{ spec, base (the chord of the key), chord (embellished or inverted), v }]. */
  bars() {
    const o = this.o;
    if (this.mine()) return this.seq().map(x => { const base = chordOf(o.tonic, o.field, x, o.tetrad), chord = vary(base, x.v); return { spec: spec(x), base, chord, v: chord.v || '' }; });
    const p = this.prog(), chords = progressionChords(o.tonic, o.field, p, o.tetrad);
    return chords.map((chord, i) => ({ spec: p.bars[i], base: chord, chord, v: '' }));
  }
  /** What the Looper gets: the bars' chord names and colours, the drum beat and an id to know it again. */
  chart() {
    const bars = this.bars(), vo = voicings(bars.map(b => b.chord));
    return { id: this.chartId(), beat: this.mine() ? SEQ_BEAT[this.o.field] : this.prog().beat, bars: bars.map((b, i) => ({ name: b.chord.name, color: b.chord.color, notes: vo[i].notes, bass: vo[i].bass })) };
  }
  // ---- sound: a chord heard when clicked; "Listen" plays the progression once, the bar lit as it sounds
  hear(chord) {
    if (!this.o.hear || !this.hooks.sound || !chord) return;
    this.stopListen(true);
    const v = voicing(chord.tones.map(t => t.pc), (chord.bass || chord.root).pc, this.lastHeard);
    this.lastHeard = v.notes; this.hooks.sound.stopAll(); this.hooks.sound.play(chordEvents(v, 0, 1.3)).catch(() => {});
  }
  listen() {
    const bars = this.bars(), sound = this.hooks.sound;
    if (!bars.length || !sound) return;
    this.stopListen(true); sound.stopAll();
    const run = sound.progression(voicings(bars.map(b => b.chord)), { bpm: this.hooks.tempo?.() || 100,
      onBar: i => { if (this.playback === run) { this.pick = { from: 'bar', i }; this.render(); } },
      onEnd: () => { if (this.playback === run) { this.playback = null; this.render(); } } });
    this.playback = run; this.render();
  }
  stopListen(quiet = false) {
    const run = this.playback; if (!run) return;
    this.playback = null; run.stop();
    if (!quiet) this.render();
  }

  chartId() {
    const o = this.o, what = this.mine() ? `${MINE}:${this.seq().map(specId).join(',')}` : this.prog().id;
    return `${o.tonic}.${o.field}.${what}.${o.tetrad ? 4 : 3}`;
  }
  /** The shape of each bar: the one chosen for it, else the one nearest to the bar before (the first bar: the lowest). */
  chain(bars) {
    let prev = null; const mine = this.mine(), seq = this.seq(), id = this.chartId();
    return bars.map((b, i) => {
      const list = shapesOf(b.chord), want = mine ? seq[i].shape ?? -1 : this.barShape[`${id}.${i}`] ?? -1;
      const k = want >= 0 && want < list.length ? want : prev ? nearestShape(list, prev.frets) : 0;
      prev = list[k]; return { list, k };
    });
  }
  /** The Looper's bar: { chart, bar (from 1), of, section } while one of our progressions plays, or null. */
  follow(now) {
    const was = this.now; this.now = now;
    if (now && now.chart.id === this.chartId() && (!was || was.bar !== now.bar || was.chart.id !== now.chart.id)) this.pick = { from: 'bar', i: now.bar - 1 };
    this.render();
  }
  // ---- My sequence: every change can be undone
  editSeq(fn) {
    const f = this.o.field, undo = this.undo[f];
    undo.push(this.seq().map(x => ({ ...x }))); if (undo.length > UNDO) undo.shift();
    this.o.seq = { ...this.o.seq, [f]: fn(this.seq().map(x => ({ ...x }))).slice(0, MAX_SEQ) };
    this.o.prog = { ...this.o.prog, [f]: MINE };
  }
  /** Puts `s` after the selected bar of My sequence; from a ready progression or a chord of the key on its own, starts
   *  a new sequence with the chord shown (and its shape) followed by `s`. */
  addNext(s) {
    const cur = this.current;
    if (this.mine() && this.pick.from === 'bar') {
      if (this.seq().length >= MAX_SEQ) return;
      const at = this.pick.i + 1;
      this.editSeq(l => { l.splice(at, 0, { ...spec(s), shape: -1 }); return l; });
      this.pick = { from: 'bar', i: at };
    } else {
      const head = { ...spec(cur.spec), ...(cur.v ? { v: cur.v } : {}), shape: cur.k }, tail = { ...spec(s), shape: -1 };
      this.editSeq(() => [head, tail]); this.unname();
      this.pick = { from: 'bar', i: 1 };
    }
    this.changed(); this.hear(this.current?.chord);
  }
  fieldClick(i) {
    if (this.mine()) {                                // My sequence: the chords of the key are the palette
      if (this.seq().length >= MAX_SEQ) return;
      const at = this.pick.from === 'bar' && this.seq().length ? this.pick.i + 1 : this.seq().length;
      // The first bar takes the shape nearest to the one on the neck; the others, the nearest to the bar before.
      const shape = at ? -1 : nearestShape(shapesOf(fieldChords(this.o.tonic, this.o.field, this.o.tetrad)[i]), this.shownFrets);
      this.editSeq(l => { l.splice(at, 0, { d: i, shape }); return l; });
      this.pick = { from: 'bar', i: at };
      this.changed(); this.hear(this.current?.chord); return;
    }
    if (this.pick.from !== 'field' || this.pick.i !== i) { this.fieldShape = -1; this.fieldVar = ''; }
    this.pick = { from: 'field', i }; this.stopListen(true); this.render(); this.hear(this.current?.chord);
  }
  tool(act) {
    const f = this.o.field, seq = this.seq();
    if (act === 'save') return this.openSaved(true);
    if (act === 'undo') { const was = this.undo[f].pop(); if (!was) return; this.o.seq = { ...this.o.seq, [f]: was }; }
    else if (act === 'remove') { if (this.pick.from !== 'bar' || !seq.length) return; const i = this.pick.i; this.editSeq(l => { l.splice(i, 1); return l; }); }
    else if (act === 'clear') { if (!seq.length) return; this.editSeq(() => []); this.unname(); }
    const n = this.seq().length;
    this.pick = n ? { from: 'bar', i: Math.min(this.pick.from === 'bar' ? this.pick.i : 0, n - 1) } : { from: 'field', i: 0 };
    this.changed();
  }
  /** An embellishment or inversion for the chord shown (a second click goes back to the chord itself). On a bar of a
   *  ready progression, the progression becomes My sequence with the change on that bar. The hand stays where it is:
   *  the new chord's shape is the nearest to the one on the neck. */
  setVar(v) {
    const cur = this.current; if (!cur) return;
    if (v === cur.v) v = '';
    if (this.pick.from === 'field') { this.fieldVar = v; this.fieldShape = -1; this.render(); this.hear(this.current?.chord); return; }
    const i = this.pick.i, k = nearestShape(shapesOf(vary(cur.base, v)), this.shownFrets);
    const put = x => { const y = { ...x, shape: k }; if (v) y.v = v; else delete y.v; return y; };
    if (this.mine()) this.editSeq(l => { l[i] = put(l[i]); return l; });
    else { const p = this.prog(), was = this.chain(this.bars()); this.editSeq(() => p.bars.map((b, j) => (j === i ? put(spec(b)) : { ...spec(b), shape: was[j].k }))); this.unname(); }
    this.changed(); this.hear(this.current?.chord);
  }
  // ---- Saved sequences: My sequence saved with a name, opened again later (with its key), or deleted
  /** A new My sequence no longer comes from a saved one, so saving it does not offer to replace that one. */
  unname() { this.o.named = { ...this.o.named, [this.o.field]: '' }; }
  defaultName() { return this.bars().map(b => b.chord.name).join(' ').slice(0, NAME_MAX); }
  openSaved(naming) {
    const s = this.saved, name = this.q('savename'), was = s.open;
    if (!was) Object.assign(s, { open: true, page: 0, ask: '', msg: '' });
    if (!was || naming) name.value = this.o.named[this.o.field] || '';
    this.render();
    if (naming && !name.disabled) { name.focus(); name.select(); }
  }
  closeSaved() { if (!this.saved.open) return; Object.assign(this.saved, { open: false, ask: '', msg: '' }); this.render(); }
  saveSeq(text) {
    const o = this.o, f = o.field, seq = this.seq(), s = this.saved;
    if (!this.mine() || !seq.length) return;
    const name = text.trim().slice(0, NAME_MAX) || this.defaultName();
    const ok = writeSaved(putSaved(readSaved(), { name, field: f, tonic: o.tonic, tetrad: o.tetrad, seq: seq.map(savedItem), at: Date.now() }));
    s.msg = ok ? 'My sequence was saved.' : 'It could not be saved in this browser.';
    if (ok) { o.named = { ...o.named, [f]: name }; this.q('savename').value = name; Object.assign(s, { page: 0, ask: '' }); this.save(); }
    this.render();
  }
  /** Opens a saved sequence in My sequence, in its key and chord size; the sequence it replaces can be undone. */
  loadSaved(e) {
    const o = this.o;
    Object.assign(o, { field: e.field, tonic: e.tonic, tetrad: e.tetrad });
    this.editSeq(() => e.seq.map(x => ({ ...x })));
    o.named = { ...o.named, [e.field]: e.name };
    this.pick = { from: 'bar', i: 0 }; this.fieldShape = -1; this.fieldVar = '';
    Object.assign(this.saved, { open: false, ask: '', msg: '' });
    this.changed();
  }
  /** The first click asks, the second deletes. */
  deleteSaved(e) {
    const s = this.saved;
    if (!sameName(s.ask, e.name)) { s.ask = e.name; this.renderSaved(); return; }
    writeSaved(readSaved().filter(x => !sameName(x.name, e.name)));
    Object.assign(s, { ask: '', msg: '' });
    this.render();
  }
  /** The Saved panel, under the progressions beside its button: the name to save My sequence with, then the list. */
  renderSaved() {
    const s = this.saved, panel = this.q('saved');
    panel.hidden = !s.open;
    if (!s.open) return;
    const o = this.o, mine = this.mine(), n = this.seq().length, can = mine && n > 0, list = readSaved();
    const name = this.q('savename'), btn = this.q('savebtn'), typed = name.value.trim() || (can ? this.defaultName() : '');
    name.disabled = !can; btn.disabled = !can;
    const label = can && list.some(e => sameName(e.name, typed)) ? 'Replace' : 'Save';
    if (btn.dataset.label !== label) { btn.dataset.label = label; btn.textContent = label; }
    const msg = !mine ? 'Open My sequence to save it.' : !n ? 'My sequence is empty.' : s.msg;
    const box = this.q('savedmsg'), html = msg ? `<span>${esc(msg)}</span>` : '';
    if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
    // The list, a page at a time; the one My sequence is now is marked.
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE)); s.page = Math.max(0, Math.min(s.page, pages - 1));
    const sig = (field, tonic, tetrad, seq) => JSON.stringify([field, tonic, !!tetrad, seq.map(savedItem)]);
    const now = mine && n ? sig(o.field, o.tonic, o.tetrad, this.seq()) : '';
    const rows = list.slice(s.page * PER_PAGE, (s.page + 1) * PER_PAGE).map((e, j) => {
      const i = s.page * PER_PAGE + j, key = FIELDS[e.field].names[e.tonic] + (e.field === 'minor' ? 'm' : ''), asking = sameName(s.ask, e.name);
      let chords = ''; try { chords = e.seq.map(x => vary(chordOf(e.tonic, e.field, x, e.tetrad), x.v).name).join('  '); } catch { /* left out */ }
      return `<div class="hmsaveditem${now && sig(e.field, e.tonic, e.tetrad, e.seq) === now ? ' cur' : ''}">
        <button type="button" class="hmsavedopen" data-k="${i}" title="Open it in My sequence, in its key"><b data-i18n-skip>${esc(e.name)}</b><small data-i18n-skip>${esc(key)} · ${esc(chords)}</small></button>
        <button type="button" class="hmtool hmsaveddel${asking ? ' ask' : ''}" data-del="${i}" title="Delete" aria-label="Delete">${asking ? 'Delete?' : '✕'}</button></div>`;
    }).join('') || '<div class="hmsavedempty">Nothing saved yet.</div>';
    const pager = pages > 1 ? `<button type="button" class="hmtool" data-page="-1" aria-label="Previous page"${s.page ? '' : ' disabled'}>‹</button><b data-i18n-skip>${s.page + 1}/${pages}</b><button type="button" class="hmtool" data-page="1" aria-label="Next page"${s.page < pages - 1 ? '' : ' disabled'}>›</button>` : '';
    const listBox = this.q('savedlist'), pageBox = this.q('savedpages');
    if (listBox.dataset.html !== rows) {
      listBox.dataset.html = rows; listBox.innerHTML = rows;
      listBox.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { const e = list[Number(b.dataset.k)]; if (e) this.loadSaved(e); }; });
      listBox.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { const e = list[Number(b.dataset.del)]; if (e) this.deleteSaved(e); }; });
    }
    if (pageBox.dataset.html !== pager) {
      pageBox.dataset.html = pager; pageBox.innerHTML = pager;
      pageBox.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => { s.page += Number(b.dataset.page); s.ask = ''; this.renderSaved(); }; });
    }
    this.placeSaved(); requestAnimationFrame(() => this.placeSaved());   // again once the words are translated
  }
  /** The panel under the Saved button, inside the page's width. */
  placeSaved() {
    const panel = this.q('saved'), chip = this.root.querySelector('.hmsavedbtn'), host = panel.parentElement;
    if (panel.hidden || !chip) return;
    panel.style.top = `${chip.offsetTop + chip.offsetHeight + 6}px`;
    panel.style.left = `${Math.max(0, Math.min(chip.offsetLeft, host.clientWidth - panel.offsetWidth))}px`;
  }
  setShape(k) {
    const cur = this.current; if (!cur) return;
    k = (k + cur.list.length) % cur.list.length;
    if (this.pick.from === 'field') this.fieldShape = k;
    else if (this.mine()) { const f = this.o.field; this.o.seq = { ...this.o.seq, [f]: this.seq().map((x, i) => (i === this.pick.i ? { ...x, shape: k } : x)) }; this.save(); }
    else this.barShape[`${this.chartId()}.${this.pick.i}`] = k;
    this.render();
  }
  /** Shapes view: a click on the neck chooses the shape nearest to that fret. */
  neckClick(e) {
    const cur = this.current, svg = this.q('neck').querySelector('svg');
    const key = e.target.closest?.('[data-midi]');                  // the keyboard: a key plays its note
    if (key) { this.hooks.sound?.play([{ at: 0, midi: Number(key.dataset.midi), dur: 0.7, kind: 'keys' }]).catch(() => {}); return; }
    if (this.o.inst !== 'guitar' || this.o.view !== 'shapes' || !cur || !svg || cur.list.length < 2) return;
    const m = svg.getScreenCTM(); if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const g = this.geo, x = this.o.lefty ? g.W - pt.x : pt.x;
    if (pt.y < g.TOP - 16 || pt.y > g.TOP + 5 * g.GAP + 16) return;
    const fret = x < g.OPEN ? 0 : (x - g.OPEN) / g.fw + 0.5;
    let best = cur.k, far = Infinity;
    cur.list.forEach((s, j) => { const [lo, hi] = span(s.frets), mid = s.pos === 0 ? Math.max(1, hi) / 2 : (lo + hi) / 2, d = Math.abs(mid - fret); if (d < far) { far = d; best = j; } });
    if (best !== cur.k) this.setShape(best);
  }
  render() {
    const o = this.o, f = o.field, suffix = f === 'minor' ? 'm' : '', mine = this.mine();
    const tonic = this.q('tonic');
    if (tonic.dataset.field !== f) { tonic.replaceChildren(...FIELDS[f].names.map((n, pc) => new Option(n + suffix, String(pc)))); tonic.dataset.field = f; }
    tonic.value = String(o.tonic);
    const press = (role, v) => this.q(role).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    press('field', f); press('size', o.tetrad ? '4' : '3'); press('show', o.show); press('view', o.view);
    this.q('lefty').checked = !!o.lefty;

    const field = fieldChords(o.tonic, f, o.tetrad), bars = this.bars(), chain = this.chain(bars);
    const playing = this.now && this.now.chart.id === this.chartId() ? this.now : null;
    if (this.pick.from === 'bar' && this.pick.i >= bars.length) this.pick = bars.length ? { from: 'bar', i: 0 } : { from: 'field', i: 0 };
    let cur;
    if (this.pick.from === 'bar') cur = { ...bars[this.pick.i], ...chain[this.pick.i] };
    else {
      const base = field[this.pick.i], chord = vary(base, this.fieldVar), list = shapesOf(chord);
      if (!(this.fieldShape >= 0 && this.fieldShape < list.length)) this.fieldShape = this.shownFrets ? nearestShape(list, this.shownFrets) : 0;
      cur = { spec: { d: this.pick.i }, base, chord, v: chord.v || '', list, k: this.fieldShape };
    }
    cur.voicing = this.pick.from === 'bar' ? voicings(bars.map(b => b.chord))[this.pick.i] : voicing(cur.chord.tones.map(t => t.pc), (cur.chord.bass || cur.chord.root).pc);
    this.current = cur; this.shownFrets = cur.list[cur.k]?.frets || null;
    const chord = cur.chord;

    // The seven chords of the key.
    const fieldSel = i => this.pick.from === 'field' && this.pick.i === i;
    this.q('chords').innerHTML = field.map((c, i) => `
      <button type="button" class="hmchordbtn${fieldSel(i) ? ' sel' : ''}" style="--c:${c.color}" data-i="${i}" aria-pressed="${fieldSel(i)}"${mine ? ' title="Add it after the selected bar"' : ''}>
        <span class="hmdeg" data-i18n-skip>${esc(c.label)}</span><b data-i18n-skip>${esc(c.name)}</b><small>${FUNC[c.func[0]]}</small>
      </button>`).join('');
    this.q('chords').querySelectorAll('button').forEach(b => { b.onclick = () => this.fieldClick(Number(b.dataset.i)); });

    // My sequence and the progressions of the field; the chosen one bar by bar.
    const p = this.prog();
    const nSaved = readSaved().length;
    this.q('progs').innerHTML = `<button type="button" class="hmprogbtn hmmine" data-id="${MINE}" aria-pressed="${mine}">My sequence</button>`
      + `<button type="button" class="hmprogbtn hmsavedbtn" data-saved aria-expanded="${this.saved.open}" title="Saved sequences"><span>Saved</span>${nSaved ? ` <b data-i18n-skip>${nSaved}</b>` : ''} <i aria-hidden="true">▾</i></button>`
      + PROGRESSIONS[f].map(x => `<button type="button" class="hmprogbtn" data-id="${x.id}" aria-pressed="${!mine && x.id === p.id}">${esc(x.name)}</button>`).join('');
    this.q('progs').querySelectorAll('button[data-id]').forEach(b => {
      b.onclick = () => { o.prog = { ...o.prog, [f]: b.dataset.id }; this.pick = this.bars().length ? { from: 'bar', i: 0 } : { from: 'field', i: 0 }; this.changed(); };
    });
    this.q('progs').querySelector('[data-saved]').onclick = () => (this.saved.open ? this.closeSaved() : this.openSaved(false));
    const strip = this.q('strip');
    strip.style.setProperty('--n', Math.max(1, bars.length > 12 ? Math.ceil(bars.length / 2) : bars.length));
    strip.innerHTML = bars.length ? bars.map(({ chord: c }, i) => {
      const cls = ['hmbarbtn', this.pick.from === 'bar' && this.pick.i === i ? 'sel' : '', playing?.bar === i + 1 ? 'now' : '', playing && playing.bar % bars.length === i ? 'next' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${cls}" style="--c:${c.color}" data-i="${i}" aria-label="Bar ${i + 1}"><b data-i18n-skip>${esc(c.name)}</b><small data-i18n-skip>${esc(c.label)}</small></button>`;
    }).join('') : '<span class="hmempty">Click a chord of the key, then the chords that come next.</span>';
    strip.querySelectorAll('button').forEach(b => { b.onclick = () => { this.stopListen(true); this.pick = { from: 'bar', i: Number(b.dataset.i) }; this.render(); this.hear(this.current?.chord); }; });
    strip.title = bars.length ? progressionLabel(bars.map(b => b.chord)) : '';
    this.q('loop').disabled = !bars.length;
    const listen = this.q('listen'); listen.disabled = !bars.length || !this.hooks.sound;
    listen.textContent = this.playback ? 'Stop' : 'Listen'; listen.setAttribute('aria-pressed', String(!!this.playback));
    this.q('hear').setAttribute('aria-pressed', String(!!o.hear));
    press('inst', o.inst);
    this.q('lefty').closest('label').hidden = o.inst === 'keys';

    this.renderNext(cur, mine);
    this.renderNeck(chord, cur);

    // The chord shown: its arpeggio, its shape or its scale and, while the Looper plays it, the bar.
    const shape = cur.list[cur.k];
    const hands = `<span class="hmfact"><span>Left hand</span> <b data-i18n-skip>${midiName(cur.voicing.bass)}</b> · <span>Right hand</span> <b data-i18n-skip>${cur.voicing.notes.map(midiName).join(' ')}</b></span>`;
    const how = o.inst === 'keys' && o.view === 'shapes' ? hands : o.inst === 'bass' && o.view === 'shapes' ? '' : o.view === 'shapes'
      ? (shape ? `<span class="hmshape"><button type="button" class="hmtool" data-act="prev" aria-label="Previous shape"${cur.list.length < 2 ? ' disabled' : ''}>‹</button><span><span>Shape</span> <b data-i18n-skip>${cur.k + 1}/${cur.list.length}</b></span> <b class="hmshapename" data-i18n-skip>${esc(shape.name)}</b><button type="button" class="hmtool" data-act="next" aria-label="Next shape"${cur.list.length < 2 ? ' disabled' : ''}>›</button></span>` : '')
      : `<span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span>${esc(chord.scale.mode)}</span> <b class="hmnotes" data-i18n-skip>${chord.scale.notes.map(n => esc(n.name)).join(' ')}</b></span>`;
    const facts = `
      <span class="hmnow" style="--c:${chord.color}" data-i18n-skip>${esc(chord.name)}</span>
      <span class="hmfact"><span>Degree</span> <b data-i18n-skip>${esc(chord.label)}</b></span>
      <span class="hmfact"><span>Arpeggio</span> <b data-i18n-skip>${chord.tones.map(n => esc(n.name)).join(' ')}</b></span>
      ${how}
      <span class="ctlgap"></span>`;
    const live = playing ? `<span class="hmlive"><span>${esc(`Bar ${playing.bar} of ${playing.of}`)}</span> · <span>next</span> <b data-i18n-skip>${esc(bars[playing.bar % bars.length].chord.name)}</b></span>`
      : this.now ? '<span class="hmlive dim">The Looper is playing the progression you sent before.</span>'
      : '<span class="hmhint">Loop it, then play over it: the neck follows the bar.</span>';
    const guide = this.q('guide');
    guide.innerHTML = facts + live;
    guide.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => this.setShape(cur.k + (b.dataset.act === 'next' ? 1 : -1)); });
    this.renderSaved();
  }
  /** Under the progression, by tab: the chords that usually follow the one shown, with the reason; its embellishments,
   *  with the notes to avoid; or its inversions. In My sequence, the tools to undo, remove and clear. */
  renderNext(cur, mine) {
    const o = this.o, tab = TABS.some(t => t[0] === o.tab) ? o.tab : 'next', n = this.seq().length;
    const tabs = `<div class="hmseg hmtabs" role="group" aria-label="Around this chord">${TABS.map(([v, t]) => `<button type="button" data-tab="${v}" aria-pressed="${tab === v}">${t}</button>`).join('')}</div>`;
    let body = '', next = [];
    if (tab === 'next') {
      next = nextChords(o.tonic, o.field, cur.spec, o.tetrad);
      const full = mine && this.pick.from === 'bar' && n >= MAX_SEQ;
      const where = mine && this.pick.from === 'bar' ? `Add it after bar ${this.pick.i + 1}` : `Start My sequence: ${cur.chord.name} then this chord`;
      body = `<span class="hmnextlabel"><span>After</span> <b data-i18n-skip style="color:color-mix(in srgb, ${cur.chord.color} 70%, #fff)">${esc(cur.chord.name)}</b></span>` + next.map((x, i) => `
        <button type="button" class="hmnextbtn${x.strong ? ' strong' : ''}" style="--c:${x.chord.color}" data-i="${i}"${full ? ' disabled' : ''} title="${esc(full ? 'My sequence is full (16 bars)' : where)}">
          <b data-i18n-skip>${esc(x.chord.name)}</b><small>${x.strong ? '<i aria-hidden="true">★</i> ' : ''}<span>${esc(x.why)}</span></small>
        </button>`).join('');
    } else {
      const list = variations(cur.base).filter(x => x.kind === (tab === 'color' ? 'color' : 'inversion'));
      const chip = (v, c, small, title) => `<button type="button" class="hmnextbtn hmvarbtn" style="--c:${c.color}" data-v="${esc(v)}" aria-pressed="${cur.v === v}" title="${esc(title)}"><b data-i18n-skip>${esc(c.name)}</b><small>${small}</small></button>`;
      const third = cur.base.tones[1];
      const adds = x => `<span data-i18n-skip>${x.adds.map(t => `${esc(t.iv)}: ${esc(t.name)}`).join(' · ')}</span>${x.chord.tones.some(t => t.pc === third.pc) ? '' : ' · <span>no 3rd</span>'}`;
      body = chip('', cur.base, '<span>As in the key</span>', 'The chord as it is in the key') + list.map(x => (tab === 'color'
        ? chip(x.v, x.chord, adds(x), x.chord.tones.map(t => t.name).join(' '))
        : chip(x.v, x.chord, `<span>${IN_BASS[Number(x.v.slice(1))]}</span>`, x.chord.tones.map(t => t.name).join(' ')))).join('');
      if (tab === 'color') {
        const avoid = tensions(cur.base).filter(t => t.avoid);
        if (avoid.length) body += `<span class="hmavoid"><span>Avoid</span> ${avoid.map(t => `<b title="${esc(t.avoid)}"><span data-i18n-skip>${esc(t.note.name)} (${esc(t.note.iv)})</span></b>`).join(' ')}</span>`;
      }
    }
    const tools = mine ? `<span class="hmtools">
      <button type="button" class="hmtool hmclear hmsave" data-act="save" data-saved title="Save My sequence with a name"${n ? '' : ' disabled'}>Save</button>
      <button type="button" class="hmtool" data-act="undo" title="Undo"${this.undo[o.field].length ? '' : ' disabled'}>↶</button>
      <button type="button" class="hmtool" data-act="remove" title="Remove the selected bar"${n && this.pick.from === 'bar' ? '' : ' disabled'}>✕</button>
      <button type="button" class="hmtool hmclear" data-act="clear" title="Clear My sequence"${n ? '' : ' disabled'}>Clear</button></span>` : '';
    const box = this.q('next');
    box.innerHTML = tabs + body + tools;
    box.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { o.tab = b.dataset.tab; this.changed(); }; });
    box.querySelectorAll('.hmnextbtn[data-i]').forEach(b => { b.onclick = () => this.addNext(next[Number(b.dataset.i)].spec); });
    box.querySelectorAll('.hmvarbtn').forEach(b => { b.onclick = () => this.setVar(b.dataset.v); });
    box.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => this.tool(b.dataset.act); });
  }
  /** The keyboard (C2 to B5): Shapes view, the chord as the Looper plays it (left hand the bass, right hand the chord
   *  in close position); Scale view, the chord over its scale in every octave. */
  renderKeys(chord, cur) {
    const info = new Map(neck(chord, 11, [0]).map(p => [p.pc, p])), marks = new Map(), label = p => (this.o.show === 'name' ? p.name : p.iv);
    if (this.o.view === 'shapes') for (const m of [cur.voicing.bass, ...cur.voicing.notes]) { const p = info.get(((m % 12) + 12) % 12); if (p) marks.set(m, { role: p.role, label: label(p) }); }
    else for (let m = 36; m <= 83; m++) { const p = info.get(m % 12); if (p) marks.set(m, { role: p.role, label: label(p) }); }
    const { svg, W, H } = pianoSvg({ from: 36, to: 83, marks, W: 1000, H: 190 });
    const box = this.q('neck');
    box.classList.remove('pickable'); box.classList.add('keys');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${chord.name} on the keyboard`)}" style="--c:${chord.color}">${svg}</svg>`;
  }
  /** Frets 0 to 15, high string on top, the nut on the left (on the right for a left-handed player); six strings, or a
   *  bass's four. Shapes view: the chosen shape strong (× on a muted string), the other shapes faint (on the bass, the
   *  arpeggio over the whole neck); Scale view: the arpeggio over the chord's scale. */
  renderNeck(chord, cur) {
    if (this.o.inst === 'keys') { this.renderKeys(chord, cur); return; }
    const bass = this.o.inst === 'bass', tuning = bass ? BASS_TUNING : TUNING, L = tuning.length - 1;
    const W = 1000, OPEN = 46, TOP = 20, GAP = bass ? 52 : 36, fw = (W - OPEN - 8) / FRETS, H = TOP + L * GAP + 44;
    this.geo = { W, OPEN, TOP, GAP, fw, L };
    const X = x => this.o.lefty ? W - x : x, cx = f => X(f ? OPEN + (f - 0.5) * fw : OPEN / 2), y = s => TOP + (L - s) * GAP;
    const mid = TOP + L / 2 * GAP, parts = [], label = p => (this.o.show === 'name' ? p.name : p.iv);
    parts.push(`<rect x="${Math.min(X(OPEN), X(W - 8))}" y="${TOP - 12}" width="${W - OPEN - 8}" height="${L * GAP + 24}" rx="6" class="hmwood"/>`);
    for (const m of MARKS) parts.push(`<circle cx="${cx(m)}" cy="${mid}" r="7" class="hminlay"/>`);
    parts.push(`<circle cx="${cx(12)}" cy="${mid - GAP / (bass ? 2 : 1)}" r="7" class="hminlay"/><circle cx="${cx(12)}" cy="${mid + GAP / (bass ? 2 : 1)}" r="7" class="hminlay"/>`);
    const shape = this.o.view === 'shapes' && !bass ? cur.list[cur.k] : null;
    if (shape) {                                         // the hand's area for the chosen shape
      const [lo, hi] = span(shape.frets);
      if (hi) { const a = X(OPEN + (lo - 1) * fw), b = X(OPEN + hi * fw); parts.push(`<rect x="${Math.min(a, b)}" y="${TOP - 14}" width="${Math.abs(b - a)}" height="${L * GAP + 28}" rx="10" class="hmspan"/>`); }
    }
    for (let f = 1; f <= FRETS; f++) parts.push(`<line x1="${X(OPEN + f * fw)}" x2="${X(OPEN + f * fw)}" y1="${TOP - 12}" y2="${TOP + L * GAP + 12}" class="hmfret"/>`);
    parts.push(`<line x1="${X(OPEN)}" x2="${X(OPEN)}" y1="${TOP - 12}" y2="${TOP + L * GAP + 12}" class="hmnut"/>`);
    for (let s = 0; s <= L; s++) parts.push(`<line x1="${X(4)}" x2="${X(W - 8)}" y1="${y(s)}" y2="${y(s)}" class="hmstring" style="stroke-width:${(bass ? 4.2 - s * 0.6 : 2.6 - s * 0.32).toFixed(2)}"/>`);
    for (let f = 1; f <= FRETS; f++) parts.push(`<text x="${cx(f)}" y="${H - 8}" class="hmfretno${MARKS.includes(f) || f === 12 ? ' mark' : ''}">${f}</text>`);
    if (shape) {
      const strong = new Set(shape.notes.map(n => `${n.string}.${n.fret}`)), faint = new Map();
      cur.list.forEach((s, j) => { if (j !== cur.k) for (const n of s.notes) { const at = `${n.string}.${n.fret}`; if (!strong.has(at) && !faint.has(at)) faint.set(at, n); } });
      for (const n of faint.values()) parts.push(`<g class="hmdot ghost ${n.role}"><circle cx="${cx(n.fret)}" cy="${y(n.string)}" r="12"/><text x="${cx(n.fret)}" y="${y(n.string)}">${esc(label(n))}</text></g>`);
      shape.frets.forEach((fr, s) => { if (fr < 0) parts.push(`<text x="${cx(0)}" y="${y(s)}" class="hmmute">×</text>`); });
      for (const n of shape.notes) parts.push(`<g class="hmdot ${n.role}"><circle cx="${cx(n.fret)}" cy="${y(n.string)}" r="16"/><text x="${cx(n.fret)}" y="${y(n.string)}">${esc(label(n))}</text></g>`);
    } else {
      for (const p of neck(chord, FRETS, tuning)) {
        if (bass && this.o.view === 'shapes' && p.role === 'scale') continue;   // the bass's Shapes view: the arpeggio
        const r = p.role === 'scale' ? 13 : 16;
        parts.push(`<g class="hmdot ${p.role}"><circle cx="${cx(p.fret)}" cy="${y(p.string)}" r="${r}"/><text x="${cx(p.fret)}" y="${y(p.string)}">${esc(label(p))}</text></g>`);
      }
    }
    const box = this.q('neck');
    box.classList.toggle('pickable', !!shape && cur.list.length > 1); box.classList.remove('keys');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(shape ? `${chord.name} ${shape.name}` : `${chord.name} on the neck`)}" style="--c:${chord.color}">${parts.join('')}</svg>`;
  }
}
