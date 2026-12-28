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
// Every chord shows its scale as a mode. "Melody" shows what each note of that scale feels like over the chord (on the
// neck, one colour per feeling), where its 3rd and 7th go in the next chord, the arpeggios of other chords that fit over
// it (Bm7(b5) over G7, the blues classic, and the ones outside its scale), heard alone or over the progression, a phrase over
// the progression (a chord note on each beat 1, an approach into the next one; played over the chords) and a practice:
// the progression goes round and you play the root, the 3rd or the 7th of each chord on its beat 1, heard from the
// GP-5 like the tuner hears it and timed by the Study page's onset detector. The melody's theory is in melody.js.
// "What to play over it" (improv_view.js) puts it all in one place for the chord shown: its function, every scale,
// arpeggio and inversion that fits, from the safest to the most tense, each with the reason. "Training" (train_view.js)
// takes one idea at a time over the progression shown, in a language (jazz, blues, rock and pop, modal), rung by rung.
// Rhythm: a chord of My sequence lasts half a bar, one bar or two; "Comping" chooses how the chords are played (beats
// 1 and 3, quarters, 3-3-2, anticipation, bossa…) here and on the Looper; the phrase moves at a rhythm level (quarters
// up to syncopation and swing). The "Rhythm" view writes the progression as a slash chart and "Sheet music" writes
// the phrase on a staff with its tablature, a line following the beat. Rhythm is in rhythm.js, the drawing in score.js.
import { FIELDS, chordOf, fieldChords, PROGRESSIONS, progressionChords, progressionLabel, neck, shapes, nearestShape, nextChords, vary, variations, tensions, TUNING, BASS_TUNING } from './harmony.js?v=1.14.0';
import { voicing, voicings, chordEvents, chordNoteName } from './keys.js?v=1.14.0';
import { pianoSvg } from './piano.js?v=1.14.0';
import { feelings, guideLines, superArpeggios, superArpeggio, arpeggioLine, phrase, fingering, MODE_INFO, degreeName } from './melody.js?v=1.14.0';
import { hearGuitar } from './guitar.js?v=1.14.0';
import { COMPS, compOf, LEVELS, levelOf, slotsOf, wholeBars, totalBeats, slotAt, compHits, arrange, looperBars, keySignature, TPB, BAR } from './rhythm.js?v=1.14.0';
import { scoreSvg } from './score.js?v=1.14.0';
import { ImprovView } from './improv_view.js?v=1.14.0';
import { neckWidth, keysHeight, mark, settle, onResize } from './fit.js?v=1.14.0';
import { TrainView } from './train_view.js?v=1.14.0';
import { RegionsView } from './regions_view.js?v=1.14.0';

const KEY = 'frost.harmony', MINE = 'mine', MAX_SEQ = 16, UNDO = 40;
const FRETS = 15, MARKS = [3, 5, 7, 9, 15];
const FUNC = { T: 'Tonic', S: 'Subdominant', D: 'Dominant' };
const SEQ_BEAT = { major: 'Pop', minor: 'Rock' };      // the Looper's beat for My sequence
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const spec = x => ({ d: x.d, ...(x.q ? { q: x.q } : {}), ...(x.from ? { from: x.from } : {}) });
const specId = x => `${x.d}${x.q || ''}${x.from ? `/${x.from}` : ''}${x.v ? `~${x.v}` : ''}${x.beats && x.beats !== 4 ? `:${x.beats}` : ''}`;
const TABS = [['next', 'Next chords'], ['color', 'Embellish'], ['inv', 'Inversions'], ['melody', 'Melody'], ['regions', 'Regions']];
const mod = (n, m) => ((n % m) + m) % m;
// Melody: what the neck shows, the note to practise over each chord, and the feelings' names in the legend.
const MVIEWS = [['feel', 'Feel', 'Every note of the scale, one colour per feeling over the chord'], ['arp', 'Arpeggios', 'The arpeggios of other chords you can play over this one, and what each note becomes over it'], ['phrase', 'Phrase', 'The phrase of this bar, in order, and the way into the next bar'], ['score', 'Sheet music', 'The phrase written out: staff, rhythm and tablature']];
// How long a chord of My sequence lasts, in beats (4/4): half a bar, a bar, two bars.
const DURS = [[2, '½', 'Half a bar (2 beats)'], [4, '1', 'One bar'], [8, '2', 'Two bars']];
// The practice: the note on the chord's beat 1, within this many ms of it, is on time.
const ON_TIME_MS = 70;
const AIMS = [['1', 'Root'], ['3', '3rd'], ['7', '7th']];
const FEEL_NAMES = [['rest', 'rests'], ['chord', 'chord'], ['guide', 'leans on'], ['color', 'colour'], ['pull', 'pulls'], ['avoid', 'clashes']];
/** The note to practise over a chord: its root, its 3rd (the root of a sus chord) or its 7th (the scale's, on a triad). */
export function aimOf(chord, aim) {
  if (aim === '3') return chord.tones.find(t => /^[b#]?3$/.test(t.iv)) || chord.root;
  if (aim === '7') return chord.tones.find(t => /^[b#]?7$/.test(t.iv)) || chord.scale.notes[6];
  return chord.root;
}
const step = st => (st === 0 ? '=' : `${st < 0 ? '↓' : '↑'}${{ 1: '½', 2: '1', 3: '1½', 4: '2', 5: '2½', 6: '3' }[Math.abs(st)]}`);
const IN_BASS = ['', '3rd in the bass', '5th in the bass', '7th in the bass'];
const INSTS = ['guitar', 'bass', 'keys'];
// Saved sequences: a list of its own in this browser, newest first, each with its name, key, chord size and bars.
const SAVED_KEY = 'frost.harmony.saved', MAX_SAVED = 100, NAME_MAX = 40, PER_PAGE = 6;
const savedItem = x => ({ d: x.d, ...(x.q ? { q: x.q } : {}), ...(x.from ? { from: x.from } : {}), ...(x.v ? { v: x.v } : {}), ...(x.beats === 2 || x.beats === 8 ? { beats: x.beats } : {}), shape: Number.isInteger(x.shape) ? x.shape : -1 });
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
  /** hooks: loop(chart) sends a progression to the Looper, loopStatus() says whether it is there and playing ({ id,
   *  playing } or null), loopStop() and loopResume() stop it and play it again; sound (web/sound.js) plays chords;
   *  tempo() the Looper's bpm. */
  constructor(root, hooks) {
    this.root = root; this.hooks = hooks; this.now = null;
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* private mode */ }
    this.o = { tonic: 0, field: 'major', tetrad: true, show: 'iv', view: 'shapes', lefty: false, tab: 'next', prog: { major: 'pop', minor: 'andalusian' }, inst: 'guitar', hear: true, mview: 'feel', arp: 'third', aim: '3', comp: 'halves', rlevel: 'quarters', ...saved };
    if (!MVIEWS.some(v => v[0] === this.o.mview)) this.o.mview = 'feel';
    if (!AIMS.some(v => v[0] === this.o.aim)) this.o.aim = '3';
    if (!['shapes', 'scale', 'rhythm'].includes(this.o.view)) this.o.view = 'shapes';
    if (!COMPS.some(c => c.id === this.o.comp)) this.o.comp = 'halves';
    if (!LEVELS.some(l => l.id === this.o.rlevel)) this.o.rlevel = 'quarters';
    this.cursor = null;              // the line that runs over the score while something plays
    this.mseed = 1; this.mcache = null;   // the phrase shown: "New phrase" draws another one
    this.practice = null; this.lastPractice = null;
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
    this.build(); this.improv = new ImprovView(this); this.regions = new RegionsView(this); this.train = new TrainView(this); this.render();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.o)); } catch { /* private mode */ } }
  q(role) { return this.root.querySelector(`[data-role="${role}"]`); }
  /** The neck alone: as last chosen on this device; until then, only where the screen is too short for the rest. */
  isBig() { return typeof this.o.big === 'boolean' ? this.o.big : !!globalThis.matchMedia?.('(max-height: 540px), (pointer: coarse) and (max-height: 620px)').matches; }
  renderBig() {
    const on = this.isBig(), b = this.q('big'), text = on ? 'Show everything' : 'Big neck'; this.root.classList.toggle('big', on);
    if (b.textContent !== text) b.textContent = text; b.title = on ? 'The key, its chords and the progressions again' : 'Only the bars and the neck, as large as the screen lets it';
  }
  build() {
    this.root.innerHTML = `
      <div class="hmbar">
        <label class="hmkey"><span class="ctllabel">Key</span><select data-role="tonic" data-i18n-skip></select></label>
        <div class="hmseg" role="group" aria-label="Field" data-role="field"><button type="button" data-v="major">Major</button><button type="button" data-v="minor">Minor</button></div>
        <div class="hmseg" role="group" aria-label="Chords" data-role="size"><button type="button" data-v="3">Triads</button><button type="button" data-v="4">Tetrads</button></div>
        <span class="ctlgap"></span>
        <div class="hmseg" role="group" aria-label="On the neck" data-role="view"><button type="button" data-v="shapes" title="The ways to play the chord: the chosen one strong, the others faint. Click a faint one to choose it.">Shapes</button><button type="button" data-v="scale" title="The chord's notes over its scale on the whole neck.">Scale</button><button type="button" data-v="rhythm" title="The progression written as a rhythm chart: the chord symbols and, in slashes, when each chord is played (the comping).">Rhythm</button></div>
        <div class="hmseg" role="group" aria-label="Labels" data-role="show"><button type="button" data-v="iv">Intervals</button><button type="button" data-v="name">Notes</button></div>
        <div class="hmseg" role="group" aria-label="Instrument" data-role="inst"><button type="button" data-v="guitar">Guitar</button><button type="button" data-v="bass" title="A bass's four strings: E A D G">Bass</button><button type="button" data-v="keys" title="A piano keyboard: the chord as the Looper plays it, or its scale">Keys</button></div>
        <button type="button" class="hmtool hmhear" data-role="hear" title="Play each chord you click">♪ <span>Sound</span></button>
        <label class="lpcheck hmlefty"><input type="checkbox" data-role="lefty"> Left-handed</label>
      </div>
      <div class="hmfield" role="group" aria-label="Chords of the key" data-role="chords"></div>
      <div class="hmprog">
        <div class="hmprogs" role="group" aria-label="Progressions" data-role="progs"></div>
        <div class="hmstrip" data-role="strip"></div>
        <label class="hmcomp"><span class="ctllabel">Comping</span><select data-role="comp">${COMPS.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
        <button class="btn ghost small hmlisten" type="button" data-role="train" title="One idea at a time over this progression, from one chord alone to all of them, in jazz, blues, rock or modal">Training</button>
        <button class="btn ghost small hmlisten" type="button" data-role="listen" title="The progression once, piano and bass, at the Looper's tempo">Listen</button>
        <button class="btn primary small hmloop" type="button" data-role="loop" title="Drums and a loop as long as the progression, on the Looper. While it plays, the bar's chord lights up here and on the neck.">Loop it</button>
        <button class="btn ghost small hmlisten hmbig" type="button" data-role="big"></button>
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
    this.q('comp').onchange = e => { this.o.comp = e.target.value; this.changed(); };
    this.q('listen').onclick = () => (this.playback ? this.stopListen() : this.listen());
    this.q('train').onclick = () => this.train.show();
    this.q('lefty').onchange = e => { this.o.lefty = e.target.checked; this.changed(); };
    // Loop it, then the same button stops the Looper while it plays the progression, and plays it again once stopped
    // (with whatever was recorded over it: the progression is not placed again).
    this.q('loop').onclick = () => {
      const st = this.hooks.loopStatus?.();
      if (st?.playing) { this.hooks.loopStop?.(); return; }
      if (st && st.id === this.loopId()) { this.hooks.loopResume?.(); return; }
      if (this.bars().length) this.hooks.loop?.(this.chart());
    };
    this.q('neck').onclick = e => this.neckClick(e);
    const name = this.q('savename');
    this.q('saveform').onsubmit = e => { e.preventDefault(); this.saveSeq(name.value); };
    name.oninput = () => { this.saved.msg = ''; this.renderSaved(); };
    this.q('saveclose').onclick = () => this.closeSaved();
    document.addEventListener('pointerdown', e => { if (this.saved.open && !e.target.closest?.('[data-role="saved"], [data-saved]')) this.closeSaved(); });
    document.addEventListener('keydown', e => { if (this.saved.open && e.key === 'Escape') this.closeSaved(); });
    globalThis.addEventListener?.('resize', () => this.placeSaved());
    // The neck, the keyboard and the score are drawn for their box (fit.js), so they are drawn again when the box
    // changes size (the first drawing can come before the page has its final layout, and a tablet can be turned).
    onResize(this.q('neck'), () => this.redraw());
    // Tablets: the neck alone with the bars, or everything (rig.css shows the button only there).
    this.q('big').onclick = () => { this.o.big = !this.isBig(); this.save(); this.renderBig(); };
    globalThis.addEventListener?.('resize', () => this.renderBig()); this.renderBig();
  }
  changed() {
    const was = this.shownId, id = this.loopId();              // on the Looper the progression changes with the page
    this.stopListen(true); this.stopPractice(true); this.train.stop(true); this.regions.quiet(); this.save();
    if (was && was !== id && this.bars().length) this.hooks.loopChanged?.(was, this.chart());
    this.render();
  }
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
    if (this.mine()) return this.seq().map(x => { const base = chordOf(o.tonic, o.field, x, o.tetrad), chord = vary(base, x.v); return { spec: spec(x), base, chord, v: chord.v || '', beats: x.beats === 2 || x.beats === 8 ? x.beats : 4 }; });
    const p = this.prog(), chords = progressionChords(o.tonic, o.field, p, o.tetrad);
    return chords.map((chord, i) => ({ spec: p.bars[i], base: chord, chord, v: '', beats: 4 }));
  }
  /** The chords placed in time (rhythm.js): [{ i, start (beat), beats }]. */
  slots(bars = this.bars()) { return slotsOf(this.lengths(bars)); }
  /** Each chord's length in beats as it is played: the last one lasts to the bar line (rhythm.js wholeBars). */
  lengths(bars = this.bars()) { return wholeBars(bars.map(b => b.beats)); }
  /** What the Looper gets, bar by bar (4/4): the chord's name and colour (two when it changes on beat 3), its notes,
   *  the comping (when each chord is struck), the drum beat and an id to know it again. */
  chart() {
    const bars = this.bars(), vo = voicings(bars.map(b => b.chord)), comp = compOf(this.o.comp);
    const per = looperBars(this.slots(bars), comp);
    return { id: this.loopId(), beat: this.mine() ? SEQ_BEAT[this.o.field] : this.prog().beat, bars: per.map(x => {
      const c = bars[x.i].chord, m = x.mid !== undefined ? bars[x.mid].chord : null;
      return { name: m ? `${c.name} · ${m.name}` : c.name, color: c.color, notes: vo[x.i].notes, bass: vo[x.i].bass, i: x.i,
        ...(m ? { mid: { notes: vo[x.mid].notes, bass: vo[x.mid].bass } } : {}), hits: x.hits, bassHits: x.bassHits };
    }) };
  }
  /** The progression with its comping: what the Looper plays is known again by it. */
  loopId() { return `${this.chartId()}.${this.o.comp}`; }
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
    this.stopListen(true); this.stopPractice(true); sound.stopAll();
    const slots = this.slots(bars), music = arrange({ slots, voicings: voicings(bars.map(b => b.chord)), comp: compOf(this.o.comp), bpm: this.hooks.tempo?.() || 100 });
    const run = sound.sequence(music, {
      onMark: i => { if (this.playback === run) { this.pick = { from: 'bar', i }; this.render(); } },
      onEnd: () => { if (this.playback === run) { this.playback = null; this.render(); } } });
    run.music = music; this.playback = run; this.render(); this.runCursor(run);
  }
  stopListen(quiet = false) {
    const run = this.playback; if (!run) return;
    this.playback = null; run.stop();
    if (!quiet) this.render();
  }
  /** While `run` plays (run.music from arrange; run.ctx and run.t0 once started), a line runs over the score shown. */
  runCursor(run) {
    const frame = () => {
      const live = this.playback === run || this.practice?.run === run;
      const line = this.root.querySelector('[data-role="cursor"]');
      if (!live) { if (line) line.style.display = 'none'; if (!this.playback && !this.practice) this.cursorTick = null; return; }
      requestAnimationFrame(frame);
      if (!run.ctx || !line || !this.score) return;
      const m = run.music, el = run.ctx.currentTime - run.t0; if (el < 0) { line.style.display = 'none'; return; }
      const span = this.score.total, tick = ((el / m.beatS) * TPB) % span, bar = Math.floor(tick / BAR);
      this.cursorTick = tick;
      if (!this.placeCursor(line, tick)) { line.style.display = 'none'; if (this.score.from !== Math.floor(bar / this.score.per) * this.score.per) this.render(); }
    };
    requestAnimationFrame(frame);
  }
  /** The score's now line at a tick, if that bar is on the page shown. */
  placeCursor(line, tick) {
    const bar = Math.floor(tick / BAR), col = this.score?.cols.find(c => c.bar === bar);
    if (!line || !col) return false;
    const x = col.X(tick - bar * BAR).toFixed(1);
    line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('y1', col.top); line.setAttribute('y2', col.bottom); line.style.display = '';
    return true;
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
    if (now && now.chart.id === this.loopId() && (!was || was.bar !== now.bar || was.chart.id !== now.chart.id)) this.pick = { from: 'bar', i: now.now?.i ?? now.bar - 1 };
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
  /** How long the selected bar of My sequence lasts: 2, 4 or 8 beats. */
  setBeats(beats) {
    if (!this.mine() || this.pick.from !== 'bar') return;
    const i = this.pick.i; if (!this.seq()[i] || (this.seq()[i].beats || 4) === beats) return;
    this.editSeq(l => { if (beats === 4) delete l[i].beats; else l[i].beats = beats; return l; });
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
    if (this.score && this.scoreClick(e)) return;                   // the score: a click picks the chord there
    const key = e.target.closest?.('[data-midi]');                  // the keyboard: a key plays its note
    if (key) { this.hooks.sound?.play([{ at: 0, midi: Number(key.dataset.midi), dur: 0.7, kind: 'keys' }]).catch(() => {}); return; }
    const inRegions = this.o.tab === 'regions' && this.o.inst !== 'keys';
    if (!inRegions && (this.o.inst !== 'guitar' || this.o.view !== 'shapes') || !cur || !svg || (!inRegions && cur.list.length < 2)) return;
    const m = svg.getScreenCTM(); if (!m) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const g = this.geo, x = this.o.lefty ? g.W - pt.x : pt.x;
    if (pt.y < g.TOP - 16 || pt.y > g.TOP + g.L * g.GAP + 16) return;
    const fret = x < g.OPEN ? 0 : (x - g.OPEN) / g.fw + 0.5;
    if (inRegions) { this.regions.neckClick(fret); return; }
    let best = cur.k, far = Infinity;
    cur.list.forEach((s, j) => { const [lo, hi] = span(s.frets), mid = s.pos === 0 ? Math.max(1, hi) / 2 : (lo + hi) / 2, d = Math.abs(mid - fret); if (d < far) { far = d; best = j; } });
    if (best !== cur.k) this.setShape(best);
  }
  render() {
    this.shownId = this.loopId();
    const o = this.o, f = o.field, suffix = f === 'minor' ? 'm' : '', mine = this.mine();
    const tonic = this.q('tonic');
    if (tonic.dataset.field !== f) { tonic.replaceChildren(...FIELDS[f].names.map((n, pc) => new Option(n + suffix, String(pc)))); tonic.dataset.field = f; }
    tonic.value = String(o.tonic);
    const press = (role, v) => this.q(role).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    press('field', f); press('size', o.tetrad ? '4' : '3'); press('show', o.show); press('view', o.view);
    this.q('lefty').checked = !!o.lefty;

    const field = fieldChords(o.tonic, f, o.tetrad), bars = this.bars(), chain = this.chain(bars);
    const playing = this.now && this.now.chart.id === this.loopId() ? this.now : null;
    const playI = playing ? playing.now?.i ?? playing.bar - 1 : -1, nextI = playing ? playing.next?.i ?? playing.bar % bars.length : -1;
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
    this.regions.sync(cur);
    const chord = cur.chord;

    // The seven chords of the key.
    const fieldSel = i => this.pick.from === 'field' && this.pick.i === i;
    this.q('chords').innerHTML = field.map((c, i) => `
      <button type="button" class="hmchordbtn${fieldSel(i) ? ' sel' : ''}" style="--c:${c.color}" data-i="${i}" aria-pressed="${fieldSel(i)}"${mine ? ' title="Add it after the selected bar"' : ''}>
        <span class="hmdeg" data-i18n-skip>${esc(c.label)}</span><b data-i18n-skip>${esc(c.name)}</b><small>${FUNC[c.func[0]]}</small><small class="hmmode">${esc(c.scale.mode)}</small>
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
    // a chord as wide as it lasts (half a bar, a bar, two bars), when they fit on one row
    const lens = this.lengths(bars), uneven = bars.length <= 12 && lens.some(b => b !== 4);
    strip.style.gridTemplateColumns = uneven ? lens.map(b => `${b}fr`).join(' ') : '';
    strip.innerHTML = bars.length ? bars.map(({ chord: c }, i) => {
      const cls = ['hmbarbtn', this.pick.from === 'bar' && this.pick.i === i ? 'sel' : '', playI === i ? 'now' : '', nextI === i && playI !== i ? 'next' : ''].filter(Boolean).join(' ');
      const pr = this.barResult(i), beats = lens[i], len = beats === 4 ? '' : beats % 4 ? `${beats > 4 ? (beats - 2) / 4 : ''}½` : `×${beats / 4}`;
      return `<button type="button" class="${cls}" style="--c:${c.color}" data-i="${i}" aria-label="Bar ${i + 1}"${pr ? ` data-pr="${pr}"` : ''}><b data-i18n-skip>${esc(c.name)}${len ? ` <i class="hmlen">${len}</i>` : ''}</b><small><span data-i18n-skip>${esc(c.label)}</span> · <span class="hmmode">${esc(c.scale.mode)}</span></small></button>`;
    }).join('') : '<span class="hmempty">Click a chord of the key, then the chords that come next.</span>';
    strip.querySelectorAll('button').forEach(b => { b.onclick = () => { this.stopListen(true); this.pick = { from: 'bar', i: Number(b.dataset.i) }; this.render(); this.hear(this.current?.chord); }; });
    strip.title = bars.length ? progressionLabel(bars.map(b => b.chord)) : '';
    const ls = this.hooks.loopStatus?.(), loop = this.q('loop'), again = !!ls && !ls.playing && ls.id === this.loopId();
    const say = ls?.playing ? ['■ Stop the looper', 'Stops the drums, the chords and the loops on the Looper'] : again
      ? ['▶ Play it again', 'The progression again on the Looper, from bar 1, with what you recorded over it']
      : ['Loop it', "Drums and a loop as long as the progression, on the Looper. While it plays, the bar's chord lights up here and on the neck."];
    if (loop.dataset.en !== say[0]) { loop.dataset.en = say[0]; loop.textContent = say[0]; loop.title = say[1]; }
    loop.setAttribute('aria-pressed', String(!!ls?.playing)); loop.classList.toggle('stop', !!ls?.playing);
    loop.disabled = !bars.length && !ls?.playing;
    const listen = this.q('listen'); listen.disabled = !bars.length || !this.hooks.sound;
    listen.textContent = this.playback ? 'Stop' : 'Listen'; listen.setAttribute('aria-pressed', String(!!this.playback));
    this.q('hear').setAttribute('aria-pressed', String(!!o.hear));
    const compSel = this.q('comp'); compSel.value = o.comp; compSel.title = compOf(o.comp).text;
    press('inst', o.inst);
    this.q('lefty').closest('label').hidden = o.inst === 'keys';

    this.renderNext(cur, mine);
    this.renderNeck(chord, cur); settle(this.q('neck'), () => this.redraw());

    // The chord shown: its arpeggio, its shape or its scale and, while the Looper plays it, the bar.
    const shape = cur.list[cur.k];
    const spell = m => chordNoteName(m, chord.tones), hands = `<span class="hmfact"><span>Left hand</span> <b data-i18n-skip>${spell(cur.voicing.bass)}</b> · <span>Right hand</span> <b data-i18n-skip>${cur.voicing.notes.map(spell).join(' ')}</b></span>`;
    const how = o.inst === 'keys' && o.view === 'shapes' ? hands : o.inst === 'bass' && o.view === 'shapes' ? '' : o.view === 'shapes'
      ? (shape ? `<span class="hmshape"><button type="button" class="hmtool" data-act="prev" aria-label="Previous shape"${cur.list.length < 2 ? ' disabled' : ''}>‹</button><span><span>Shape</span> <b data-i18n-skip>${cur.k + 1}/${cur.list.length}</b></span> <b class="hmshapename" data-i18n-skip>${esc(shape.name)}</b><button type="button" class="hmtool" data-act="next" aria-label="Next shape"${cur.list.length < 2 ? ' disabled' : ''}>›</button></span>` : '')
      : `<span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span>${esc(chord.scale.mode)}</span> <b class="hmnotes" data-i18n-skip>${chord.scale.notes.map(n => esc(n.name)).join(' ')}</b></span>`;
    const melody = o.tab === 'melody', regions = o.tab === 'regions', info = MODE_INFO[chord.scale.mode], colour = info && chord.scale.notes.find(n => n.iv === info.color);
    const modeFacts = colour ? `<span class="hmfact"><span>Colour note</span> <b data-i18n-skip>${esc(colour.name)} (${esc(degreeName(colour.iv))})</b></span><span class="hmmodetext">${esc(info.text)}</span>` : '';
    const arp = melody && o.mview === 'arp' ? superArpeggio(cur.base, o.arp) : null;
    const arpFacts = arp ? `<span class="hmfact"><b data-i18n-skip>${esc(arp.name)}</b> <span>over</span> <b data-i18n-skip>${esc(cur.base.name)}</b> <span>sounds like</span> <b data-i18n-skip>${esc(arp.sound)}</b></span><span class="hmmodetext">${esc(arp.text)}</span>` : '';
    const lv = levelOf(o.rlevel), cp = compOf(o.comp);
    const rhythmFacts = melody ? `<span class="hmfact"><span>Rhythm</span> <b>${esc(lv.name)}</b></span><span class="hmmodetext">${esc(lv.text)}</span>`
      : `<span class="hmfact"><span>Comping</span> <b>${esc(cp.name)}</b></span><span class="hmmodetext">${esc(cp.text)}</span>`;
    const scoreShown = melody ? o.mview === 'score' : !regions && o.view === 'rhythm';
    const facts = `
      <span class="hmnow" style="--c:${chord.color}" data-i18n-skip>${esc(chord.name)}</span>
      <button type="button" class="btn primary small hmimpbtn" data-act="improv" title="What this chord does, and every scale, arpeggio and inversion that fits over it, with the reason">What to play over it</button>
      ${regions ? this.regions.facts(cur) : ''}${melody || regions || scoreShown ? '' : `<span class="hmfact"><span>Degree</span> <b data-i18n-skip>${esc(chord.label)}</b></span>
      <span class="hmfact"><span>Arpeggio</span> <b data-i18n-skip>${chord.tones.map(n => esc(n.name)).join(' ')}</b></span>`}
      ${regions ? '' : scoreShown ? (melody ? `<span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span class="hmmode">${esc(chord.scale.mode)}</span></span>` : '') + rhythmFacts
        : arp ? arpFacts : melody ? `<span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span class="hmmode">${esc(chord.scale.mode)}</span></span>` + modeFacts : how + (o.view === 'scale' ? '' : `<span class="hmfact"><span>Scale</span> <b data-i18n-skip>${esc(chord.root.name)}</b> <span class="hmmode">${esc(chord.scale.mode)}</span></span>`)}
      <span class="ctlgap"></span>`;
    const live = playing ? `<span class="hmlive"><span>${esc(`Bar ${playing.bar} of ${playing.of}`)}</span> · <span>next</span> <b data-i18n-skip>${esc(bars[playing.bar % bars.length].chord.name)}</b></span>`
      : this.now ? '<span class="hmlive dim">The Looper is playing the progression you sent before.</span>'
      : o.tab === 'melody' ? `<span class="hmlegend${arp ? ' arp' : ''}">${FEEL_NAMES.map(([k, t]) => `<i class="${k}"></i><span>${t}</span>`).join('')}</span>`
      : regions ? this.regions.legend()
      : '<span class="hmhint">Loop it, then play over it: the neck follows the bar.</span>';
    const guide = this.q('guide');
    guide.innerHTML = facts + live;
    guide.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => (b.dataset.act === 'improv' ? this.improv.show() : this.setShape(cur.k + (b.dataset.act === 'next' ? 1 : -1))); });
    this.improv.render(); this.train.render();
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
    } else if (tab === 'melody') {
      body = this.melodyBody(cur);
    } else if (tab === 'regions') {
      if (this.regions.holding && this.q('next').querySelector('[data-rgpick]')) return;
      body = this.regions.body(cur);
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
    const selBeats = mine && this.pick.from === 'bar' && n ? this.bars()[this.pick.i]?.beats ?? 4 : 0;
    const durs = selBeats ? `<span class="hmseg hmdur" role="group" aria-label="How long the chord lasts" title="How long the selected chord lasts, in bars">${DURS.map(([v, t, title]) => `<button type="button" data-dur="${v}" aria-pressed="${selBeats === v}" title="${esc(title)}">${t}</button>`).join('')}</span>` : '';
    const tools = mine ? `<span class="hmtools">${durs}
      <button type="button" class="hmtool hmclear hmsave" data-act="save" data-saved title="Save My sequence with a name"${n ? '' : ' disabled'}>Save</button>
      <button type="button" class="hmtool" data-act="undo" title="Undo"${this.undo[o.field].length ? '' : ' disabled'}>↶</button>
      <button type="button" class="hmtool" data-act="remove" title="Remove the selected bar"${n && this.pick.from === 'bar' ? '' : ' disabled'}>✕</button>
      <button type="button" class="hmtool hmclear" data-act="clear" title="Clear My sequence"${n ? '' : ' disabled'}>Clear</button></span>` : '';
    const box = this.q('next');
    box.innerHTML = tabs + body + tools; this.regions.bind(box);
    box.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { o.tab = b.dataset.tab; this.changed(); }; });
    box.querySelectorAll('.hmnextbtn[data-i]').forEach(b => { b.onclick = () => this.addNext(next[Number(b.dataset.i)].spec); });
    box.querySelectorAll('.hmvarbtn').forEach(b => { b.onclick = () => this.setVar(b.dataset.v); });
    box.querySelectorAll('[data-act]').forEach(b => { b.onclick = () => this.tool(b.dataset.act); });
    box.querySelectorAll('[data-dur]').forEach(b => { b.onclick = () => this.setBeats(Number(b.dataset.dur)); });
    box.querySelectorAll('[data-rlevel]').forEach(s => { s.onchange = () => { o.rlevel = s.value; this.mcache = null; this.lastPractice = null; this.changed(); }; });
    box.querySelectorAll('[data-feel]').forEach(b => { b.onclick = () => this.hearNote(Number(b.dataset.feel)); });
    box.querySelectorAll('[data-mview]').forEach(b => { b.onclick = () => { o.mview = b.dataset.mview; this.save(); this.render(); }; });
    box.querySelectorAll('[data-aim]').forEach(b => { b.onclick = () => { o.aim = b.dataset.aim; this.lastPractice = null; this.changed(); }; });
    box.querySelectorAll('[data-mel]').forEach(b => { b.onclick = () => this.melodyAct(b.dataset.mel); });
    box.querySelectorAll('[data-arp]').forEach(b => { b.onclick = () => { o.arp = b.dataset.arp; this.stopListen(true); this.save(); this.render(); this.hearArpeggio(); }; });
  }
  // ---- Melody: the feelings of the scale's notes, the guide notes, the arpeggio from the 3rd, a phrase and a practice
  /** The chord after the one shown: the next bar (the first after the last), or the strongest move from a chord of the key. */
  nextChord(cur) {
    const bars = this.bars();
    if (this.pick.from === 'bar' && bars.length > 1) return bars[(this.pick.i + 1) % bars.length].chord;
    if (this.pick.from === 'bar') return null;
    return nextChords(this.o.tonic, this.o.field, cur.spec, this.o.tetrad).find(x => x.strong)?.chord || null;
  }
  melodyBody(cur) {
    const o = this.o, base = cur.base, next = this.nextChord(cur), P = this.practice, R = P || this.lastPractice;
    const chips = feelings(base).map(f => `<button type="button" class="hmfeel ${f.kind}${f.colour ? ' colour' : ''}" data-feel="${f.note.pc}" title="${esc(f.text)}"><b data-i18n-skip>${esc(f.note.name)}</b><small data-i18n-skip>${esc(f.deg)}</small></button>`).join('');
    const lines = next ? `<span class="hmmelfact" title="The 3rd and the 7th of this chord and the nearest note of the next one each moves to"><span>Guide notes to</span> <b data-i18n-skip>${esc(next.name)}</b> ${guideLines(base, next).map(g => `<b class="hmgl" data-i18n-skip>${esc(g.from.name)}→${esc(g.to.name)} <small>${step(g.st)}</small></b>`).join(' ')}</span>` : '';
    const seg = (list, key, attr) => `<div class="hmseg">${list.map(([v, t, title]) => `<button type="button" ${attr}="${v}" aria-pressed="${o[key] === v}"${title ? ` title="${esc(title)}"` : ''}>${t}</button>`).join('')}</div>`;
    const playing = this.playback?.phrase, arping = this.playback?.arp;
    let practice;
    if (P) {
      const w = P.want[P.at % P.n], c = P.chords[P.at % P.n];
      practice = P.at < 0 ? '<span class="hmprnow">Get ready…</span>'
        : `<span class="hmprnow">${esc(`Play ${w.name} over ${c.name}, on its beat 1`)}</span>`;
    } else practice = '';
    const tip = r => ({ ok: 'Right note, on time', early: 'Right note, early', late: 'Right note, late', wrong: 'Another note', miss: 'Nothing heard' })[r] || '';
    const res = R ? `<span class="hmprres" aria-label="Results">${R.results.map((r, i) => `<i class="${r || ''}${P && i === P.at ? ' now' : ''}"${r ? ` title="${esc(tip(r))}${R.errs?.[i] !== undefined ? ` (${R.errs[i] > 0 ? '+' : ''}${Math.round(R.errs[i])} ms)` : ''}"` : ''}${i % R.n === 0 && i ? ' style="margin-left:6px"' : ''}></i>`).join('')}</span>${!P ? ` <b data-i18n-skip>${R.results.filter(r => r === 'ok').length}/${R.results.length}</b>` : ''}` : '';
    const lv = levelOf(o.rlevel);
    const rsel = `<label class="hmrlevel" title="${esc(lv.text)}"><span class="hmnextlabel"><span>Rhythm</span></span><select data-rlevel>${LEVELS.map(l => `<option value="${l.id}"${l.id === lv.id ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>`;
    const head = `<span class="hmmel">${chips}</span>${lines}<span class="hmbreak"></span>${seg(MVIEWS, 'mview', 'data-mview')}`;
    if (o.mview === 'arp') {
      const list = superArpeggios(base), on = superArpeggio(base, o.arp), first = list.findIndex(a => a.out);
      return head + `<button type="button" class="hmtool hmmelbtn" data-mel="arp" aria-pressed="${!!arping}" title="The same idea over every chord of the progression, in eighths, once, at the Looper's tempo"${this.hooks.sound ? '' : ' disabled'}>${arping ? 'Stop' : '▶ Arpeggio'}</button>`
        + `<span class="hmarps">${list.map((a, i) => `${i === first ? '<span class="hmnextlabel hmarplabel"><span>Outside the scale</span></span>' : ''}<button type="button" class="hmarp${a.out ? ' out' : ''}" data-arp="${a.id}" aria-pressed="${a === on || a.id === on?.id}" title="${esc(a.text)}"><b data-i18n-skip>${esc(a.name)}</b><small data-i18n-skip>${a.notes.map(n => esc(n.iv)).join(' ')}</small></button>`).join('')}</span>`
        + (P ? `<span class="ctlgap"></span><button type="button" class="hmtool hmmelbtn hmprgo" data-mel="practise" aria-pressed="true">Stop</button>${practice}${res}` : '');
    }
    return head
      + `<button type="button" class="hmtool hmmelbtn" data-mel="new" title="Another phrase over the same chords">New phrase</button>`
      + `<button type="button" class="hmtool hmmelbtn" data-mel="play" aria-pressed="${!!playing}" title="The phrase over the chords, once, at the Looper's tempo"${this.hooks.sound ? '' : ' disabled'}>${playing ? 'Stop' : '▶ Phrase'}</button>`
      + rsel + `<span class="ctlgap"></span><span class="hmnextlabel"><span>Practise</span></span>${seg(AIMS, 'aim', 'data-aim')}`
      + `<button type="button" class="hmtool hmmelbtn hmprgo" data-mel="practise" aria-pressed="${!!P}" title="The progression goes round a few times: play the note chosen over each chord on its beat 1, on the guitar (GP-5 by USB, one note at a time). The note and the time are checked."${this.hooks.sound ? '' : ' disabled'}>${P ? 'Stop' : 'Practise'}</button>`
      + practice + res;
  }
  melodyAct(act) {
    if (act === 'new') { this.mseed++; this.mcache = null; this.render(); }
    else if (act === 'play') this.playPhrase();
    else if (act === 'arp') this.playArpeggio();
    else if (act === 'practise') (this.practice ? this.stopPractice() : this.practise());
  }
  /** The phrase over the bars shown (or over the chord of the key shown, on its own), placed on the neck. */
  phraseNow(cur) {
    const bars = this.bars(), whole = this.pick.from === 'bar' && bars.length, chords = whole ? bars.map(b => b.chord) : [cur.chord];
    const beats = whole ? this.lengths(bars) : [4];
    const key = `${this.chartId()}|${this.pick.from === 'field' ? `f${this.pick.i}~${this.fieldVar}` : 'bars'}|${this.mseed}|${this.o.rlevel}`;
    if (this.mcache?.key !== key) {
      let seed = (this.mseed * 7919) % 2147483646 + 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      this.mcache = { key, chords, beats, slots: slotsOf(beats), notes: fingering(phrase(chords, { rnd, level: this.o.rlevel, beats })) };
    }
    return this.mcache;
  }
  /** A note of the chord's scale heard over the chord: the chord, then the note above it. */
  hearNote(pc) {
    const sound = this.hooks.sound, cur = this.current; if (!sound || !cur) return;
    const v = voicing(cur.chord.tones.map(t => t.pc), (cur.chord.bass || cur.chord.root).pc), top = Math.max(...v.notes), m = top + 1 + mod(pc - top - 1, 12);
    this.stopListen(true); sound.stopAll();
    sound.play([...chordEvents(v, 0, 2.6, 0.6), { at: 0.6, midi: m, dur: 2, kind: 'lead' }]).catch(() => {});
  }
  /** The arpeggio chosen, heard over the chord: the chord, then its notes going up to the octave. */
  hearArpeggio() {
    const sound = this.hooks.sound, cur = this.current, a = cur && superArpeggio(cur.base, this.o.arp); if (!sound || !a) return;
    const v = voicing(cur.chord.tones.map(t => t.pc), (cur.chord.bass || cur.chord.root).pc), root = 60 + mod(a.notes[0].pc, 12);
    const up = [...a.notes.map(n => root + mod(n.pc - a.notes[0].pc, 12)), root + 12];
    sound.stopAll();
    sound.play([...chordEvents(v, 0, 3, 0.5), ...up.map((midi, i) => ({ at: 0.5 + i * 0.24, midi, dur: i === up.length - 1 ? 1.2 : 0.3, kind: 'lead' }))]).catch(() => {});
  }
  /** The same idea over every chord of the progression (or over the chord shown, on its own), with the comping chosen. */
  playArpeggio() { if (this.playback) this.stopListen(); else this.playOver('arp', (bases, beats) => arpeggioLine(bases, beats, this.o.arp)); }
  /** The progression with `line(chords, beats)` over it, the bar lit as it sounds; `tag` marks who plays (the button that
   *  stops it) and `change` may alter each chord (an inversion). */
  playOver(tag, line, change = c => c) {
    const sound = this.hooks.sound; if (!sound) return;
    const bars = this.bars(), follow = this.pick.from === 'bar' && bars.length > 0, beats = follow ? this.lengths(bars) : [4];
    const chords = follow ? bars.map(b => b.chord) : [this.current.chord], bases = follow ? bars.map(b => b.base) : [this.current.base];
    this.stopPractice(true); sound.stopAll();
    const music = arrange({ slots: slotsOf(beats), voicings: voicings(chords.map(change)), comp: compOf(this.o.comp), melody: line(bases, beats), bpm: this.hooks.tempo?.() || 100 });
    const run = sound.sequence(music, {
      onMark: i => { if (this.playback === run && follow) { this.pick = { from: 'bar', i }; this.render(); } },
      onEnd: () => { if (this.playback === run) { this.playback = null; this.render(); } } });
    run[tag] = true; this.playback = run; this.render();
  }
  playPhrase() {
    const sound = this.hooks.sound; if (!sound) return;
    if (this.playback) { this.stopListen(); return; }
    const cur = this.current, { chords, notes, slots } = this.phraseNow(cur), bpm = this.hooks.tempo?.() || 100;
    this.stopPractice(true); sound.stopAll();
    const follow = this.pick.from === 'bar';
    const music = arrange({ slots, voicings: voicings(chords), comp: compOf(this.o.comp), melody: notes, bpm, swing: !!levelOf(this.o.rlevel).swing });
    const run = sound.sequence(music, {
      onMark: i => { if (this.playback === run && follow) { this.pick = { from: 'bar', i }; this.render(); } },
      onEnd: () => { if (this.playback === run) { this.playback = null; this.render(); } } });
    run.phrase = true; run.music = music; this.playback = run; this.render(); this.runCursor(run);
  }
  // The practice: the progression goes round (four times, twice when it is long), with the comping chosen, and the
  // guitar is heard: its pitch (as the tuner hears it) and its attacks (as the Study page's Timing hears them, with
  // that page's calibration). Each chord asks for its note on its beat 1: right and within 70 ms of the beat is on
  // time, else early or late (up to half a beat early still counts for that chord); another note is wrong; none, missed.
  async practise() {
    const sound = this.hooks.sound, bars = this.bars(); if (!sound || this.practice) return;
    if (!bars.length) { this.hooks.toast?.('Choose a progression or build My sequence first.', 'bad'); return; }
    const chords = bars.map(b => b.chord), n = chords.length, laps = n > 8 ? 2 : 4, one = this.slots(bars), round = totalBeats(one);
    const slots = []; for (let l = 0; l < laps; l++) for (const s of one) slots.push({ i: l * n + s.i, start: l * round + s.start, beats: s.beats });
    const vo = voicings(chords), bpm = this.hooks.tempo?.() || 100;
    const music = arrange({ slots, voicings: Array.from({ length: laps }, () => vo).flat(), comp: compOf(this.o.comp), bpm });
    const P = { n, laps, at: -1, chords, want: chords.map(c => aimOf(c, this.o.aim)), results: new Array(n * laps).fill(null), errs: [], music };
    const heard = (m, at) => {
      if (this.practice !== P || !P.run?.ctx) return;
      const rel = at - P.run.t0;
      // the chord it is for: the last one started, or the next one when it starts less than half a beat later
      let j = -1; for (let k = 0; k < music.marks.length && music.marks[k].at <= rel + music.beatS / 2; k++) j = k;
      if (j < 0) return;
      const err = (rel - music.marks[j].at) * 1000, right = mod(m, 12) === P.want[j % n].pc, was = P.results[j];
      if (right) {
        if (was && was !== 'wrong' && Math.abs(P.errs[j]) <= Math.abs(err)) return;     // a better one already
        P.errs[j] = err; P.results[j] = Math.abs(err) <= ON_TIME_MS ? 'ok' : err < 0 ? 'early' : 'late';
      } else if (!was) P.results[j] = 'wrong';
      if (P.results[j] !== was) this.render();
    };
    try { P.ear = await hearGuitar(sound, heard, { holdMs: 0.45 * music.beatS * 1000 }); } catch (e) { this.hooks.toast?.(`The guitar could not be heard: ${e.message || e}`, 'bad'); return; }
    this.stopListen(true); sound.stopAll(); this.practice = P;
    P.run = sound.sequence(music, {
      onMark: i => {
        if (this.practice !== P) return;
        if (!this.root.isConnected || this.root.offsetParent === null) { this.stopPractice(); return; }   // the page was left
        if (P.at >= 0 && !P.results[P.at]) P.results[P.at] = 'miss';
        P.at = i; this.pick = { from: 'bar', i: i % n }; this.render();
      },
      onEnd: () => { if (this.practice === P) this.stopPractice(false, true); } });
    P.run.music = music;
    this.render(); this.runCursor(P.run);
  }
  /** Ends the practice (done: it went to the end, so the score is told). */
  stopPractice(quiet = false, done = false) {
    const P = this.practice; if (!P) return;
    this.practice = null; P.run?.stop(); P.ear.close();
    if (done) {
      if (P.at >= 0 && !P.results[P.at]) P.results[P.at] = 'miss';
      const N = P.results.length, right = P.results.filter(r => r === 'ok' || r === 'early' || r === 'late').length, onTime = P.results.filter(r => r === 'ok').length;
      const errs = P.errs.filter(Number.isFinite), mean = errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : 0;
      this.lastPractice = { n: P.n, results: P.results, chords: P.chords, errs: P.errs };
      const tail = errs.length && Math.abs(mean) >= 10 ? ` On average ${Math.round(Math.abs(mean))} ms ${mean < 0 ? 'early' : 'late'}.` : '';
      this.hooks.toast?.(`Right notes: ${right} of ${N}, on time: ${onTime}.${tail}`, onTime === N ? 'ok' : undefined);
    } else if (P.results.some(Boolean)) this.lastPractice = { n: P.n, results: P.results.map(r => r || 'miss'), chords: P.chords, errs: P.errs };
    if (!quiet) this.render();
  }
  /** The latest practice result of a bar of the progression shown: 'ok', 'wrong', 'miss' or null. */
  barResult(i) {
    if (this.o.tab === 'regions') return this.regions.barResult(i);
    const R = this.practice || this.lastPractice; if (!R || this.o.tab !== 'melody') return null;
    let last = null; for (let k = i; k < R.results.length; k += R.n) if (R.results[k]) last = R.results[k];
    return last;
  }
  /** Melody on the neck. Feel: every note of the scale coloured by what it feels like over the chord (the note being
   *  practised ringed). Arpeggios: the notes of the one chosen, coloured and named by what they are over the chord (its
   *  own root ringed), and the chord's root faint when the arpeggio leaves it out. Phrase: this bar's notes in order, joined, and the next bar's target as a ring. */
  melodyDots(parts, chord, cur, g) {
    const lab = (name, iv) => (this.o.show === 'name' || !iv ? name : degreeName(iv)), P = this.practice;
    const aim = P && P.at >= 0 ? P.want[P.at % P.n].pc : null;
    if (this.o.mview === 'phrase' && !g.bass) {
      const { notes } = this.phraseNow(cur), nb = Math.max(...notes.map(x => x.bar)) + 1, b = this.pick.from === 'bar' ? this.pick.i % nb : 0;
      // this chord's notes, from the one held over from the chord before when it came early (syncopation); the next
      // chord's note, unless it already comes in this bar
      const own = notes.filter(x => x.bar === b && x.string !== undefined);
      const held = own.length && own[0].at > 0 ? notes.find(x => x.bar === (b - 1 + nb) % nb && x.ant && x.string !== undefined) : null;
      const bar = held ? [held, ...own] : own;
      const nextT = own.some(x => x.ant) ? null : notes.find(x => x.bar === (b + 1) % nb && x.at === 0 && x.string !== undefined);
      for (const p of neck(chord, FRETS, g.tuning)) if (p.role !== 'scale') parts.push(`<g class="hmdot ghost ${p.role}"><circle cx="${g.cx(p.fret)}" cy="${g.y(p.string)}" r="10"/></g>`);
      // The way from note to note: one arrow per move, bent to one side then the other, so a line that goes back and
      // forth on one string is still read; the last arrow goes into the next bar's note.
      parts.push('<defs><marker id="hmarrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="hmarrowhead"/></marker></defs>');
      const seq = [...bar, ...(nextT ? [nextT] : [])].map(x => ({ x: g.cx(x.fret), y: g.y(x.string) }));
      for (let i = 1; i < seq.length; i++) {
        const a = seq[i - 1], c = seq[i], dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy);
        if (len < 1) continue;
        const bend = Math.min(24, 10 + len * 0.12) * (i % 2 ? -1 : 1), qx = (a.x + c.x) / 2 - dy / len * bend, qy = (a.y + c.y) / 2 + dx / len * bend;
        const edge = (p, r) => { const ex = qx - p.x, ey = qy - p.y, el = Math.hypot(ex, ey) || 1; return [p.x + ex / el * r, p.y + ey / el * r]; };
        const [sx, sy] = edge(a, 16), [tx, ty] = edge(c, i === seq.length - 1 && nextT ? 21 : 18);
        parts.push(`<path class="hmpath${i === seq.length - 1 && nextT ? ' tonext' : ''}" d="M${sx.toFixed(1)},${sy.toFixed(1)} Q${qx.toFixed(1)},${qy.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}" marker-end="url(#hmarrow)"/>`);
      }
      // One dot per place on the neck; a place played twice in the bar shows both beats ("1·4").
      const at = new Map(); bar.forEach((x, i) => { const k = `${x.string}.${x.fret}`; if (at.has(k)) at.get(k).beats.push(i + 1); else at.set(k, { x, beats: [i + 1] }); });
      for (const { x, beats } of at.values()) parts.push(`<g class="hmdot phr ${x.role}"><circle cx="${g.cx(x.fret)}" cy="${g.y(x.string)}" r="16"/><text x="${g.cx(x.fret)}" y="${g.y(x.string)}">${esc(lab(x.name, x.iv))}</text><text class="hmord" x="${g.cx(x.fret) + 15}" y="${g.y(x.string) - 14}">${beats.join('·')}</text></g>`);
      // The next bar's note on top: a dashed ring, around the dot when the bar already plays that place.
      if (nextT) {
        const nx = g.cx(nextT.fret), ny = g.y(nextT.string), over = at.has(`${nextT.string}.${nextT.fret}`);
        // Its "→" goes in the corner farthest from the bar's dots and their beat numbers.
        const busy = [...at.values()].flatMap(({ x }) => { const cx = g.cx(x.fret), cy = g.y(x.string); return [[cx, cy], [cx + 15, cy - 14]]; });
        const k = over ? 19 : 15, m = over ? 18 : 14;
        const [ox, oy] = [[k, m], [-k, m], [-k, -m], [k, -m]].map(([a, c]) => [a, c, Math.min(...busy.map(([bx, by]) => Math.hypot(nx + a - bx, ny + c - by)))]).sort((p, q) => q[2] - p[2])[0];
        parts.push(`<g class="hmdot phr next${over ? ' over' : ''}"><circle cx="${nx}" cy="${ny}" r="${over ? 22 : 15}"/>${over ? '' : `<text x="${nx}" y="${ny}">${esc(nextT.name)}</text>`}<text class="hmord" x="${nx + ox}" y="${ny + oy}">→</text></g>`);
      }
      return;
    }
    if (this.o.mview === 'arp') {
      const a = superArpeggio(cur.base, this.o.arp), notes = new Map((a?.notes || []).map(n => [n.pc, n])), home = cur.base.root.pc;
      g.tuning.forEach((open, s) => { for (let f = 0; f <= FRETS; f++) {
        const pc = mod(open + f, 12), n = notes.get(pc), x = g.cx(f), y = g.y(s);
        if (n) parts.push(`<g class="hmdot feel ${n.kind}${pc === a.notes[0].pc ? ' arproot' : ''}${aim === pc ? ' aim' : ''}"><circle cx="${x}" cy="${y}" r="${pc === a.notes[0].pc ? 16 : 14.5}"/><text x="${x}" y="${y}">${esc(this.o.show === 'name' ? n.name : n.iv)}</text></g>`);
        else if (pc === home) parts.push(`<g class="hmdot ghost root"><circle cx="${x}" cy="${y}" r="10"/></g>`);
      } });
      return;
    }
    const feel = new Map(feelings(cur.base).map(f => [f.note.pc, f]));
    for (const p of neck(chord, FRETS, g.tuning)) {
      const f = feel.get(p.pc); if (!f) continue;
      const r = f.kind === 'rest' ? 16 : f.kind === 'chord' || f.kind === 'guide' ? 15 : 13;
      parts.push(`<g class="hmdot feel ${f.kind}${f.colour ? ' colour' : ''}${aim === p.pc ? ' aim' : ''}"><circle cx="${g.cx(p.fret)}" cy="${g.y(p.string)}" r="${r}"/><text x="${g.cx(p.fret)}" y="${g.y(p.string)}">${esc(lab(f.note.name, f.iv))}</text></g>`);
    }
  }
  /** The score in the neck's place, a page of four bars a line (two lines when the box is tall enough), the page with
   *  the chord shown or, while it plays, the bar playing: the phrase (staff and, on the guitar, tablature) or, with
   *  slash, the chords' rhythm (the comping) under their symbols. */
  renderScore(cur, slash) {
    const o = this.o, box = this.q('neck'), bars = this.bars(), mineBars = this.pick.from === 'bar' && bars.length;
    let notes, chords, slots;
    if (slash) {
      const list = mineBars ? bars : [{ chord: cur.chord, beats: 4 }];
      slots = slotsOf(mineBars ? this.lengths(bars) : [4]);
      notes = compHits(slots, compOf(o.comp)).map(h => ({ start: h.start, dur: h.dur }));
      chords = slots.map(s => ({ start: s.start * TPB, name: list[s.i].chord.name, color: list[s.i].chord.color }));
    } else {
      const ph = this.phraseNow(cur); slots = ph.slots; notes = ph.notes;
      chords = slots.map(s => ({ start: s.start * TPB, name: ph.chords[s.i].name, color: ph.chords[s.i].color }));
    }
    const total = totalBeats(slots) * TPB, nBars = Math.ceil(total / BAR), sl = mineBars ? slots[this.pick.i] : null;
    const sel = sl ? { start: sl.start * TPB, end: (sl.start + sl.beats) * TPB } : null;
    const per = 4, w = box.clientWidth, h = box.clientHeight; mark(box);
    const live = (this.playback || this.practice) && this.cursorTick != null;
    const focus = live ? this.cursorTick : sel ? sel.start : 0, sig = keySignature(o.tonic, o.field);
    // The layout that can still be read: the tablature and two lines when they fit with a space between the staff's
    // lines of at least 5.5 px (printed music has about 6), else fewer; the tablature goes before the second line.
    const wantTab = !slash && o.inst === 'guitar', tries = [];
    for (const tab of wantTab ? [true, false] : [false]) for (const lines of nBars > per ? [2, 1] : [1]) tries.push({ tab, lines });
    let s, page, from, best = -1;
    for (const t of tries) {
      const pg = per * t.lines, fr = Math.floor(Math.floor(focus / BAR) / pg) * pg;
      const got = scoreSvg({ notes, chords, total, sig, from: fr, perLine: per, lines: t.lines, W: 1000, sel, slash, tab: t.tab });
      const space = w && h ? Math.min(w / got.W, h / got.H) * 8 : 99;
      if (space > best) { s = got; page = pg; from = fr; best = space; }
      if (space >= 5.5) { s = got; page = pg; from = fr; break; }
    }
    this.score = { cols: s.cols, total, from, per: page, slots };
    box.classList.remove('pickable', 'keys'); box.classList.add('score');
    const pages = Math.ceil(nBars / page);
    box.innerHTML = `<svg viewBox="0 0 ${s.W} ${s.H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(slash ? 'The chords\' rhythm' : 'The phrase written out')}">${s.svg}<line class="sccursor" data-role="cursor" style="display:none"/></svg>`
      + (pages > 1 ? `<span class="scpage" data-i18n-skip>${from + 1}–${Math.min(nBars, from + page)} / ${nBars}</span>` : '');
    if (live) this.placeCursor(box.querySelector('[data-role="cursor"]'), this.cursorTick);   // no frame without it
  }
  /** A click on the score picks the chord at that place. */
  scoreClick(e) {
    const svg = this.q('neck').querySelector('svg'); if (!svg || !this.score) return false;
    const m = svg.getScreenCTM?.(); if (!m) return false;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), col = this.score.cols.find(c => p.x >= c.x0 && p.x < c.x1);
    if (!col || !(this.pick.from === 'bar' && this.bars().length)) return true;
    const tick = col.bar * BAR + Math.max(0, Math.min(BAR - 1, ((p.x - col.x0 - 12) / (col.x1 - col.x0 - 22)) * BAR)), i = slotAt(this.score.slots, tick);
    if (i >= 0 && i !== this.pick.i) { this.stopListen(true); this.pick = { from: 'bar', i }; this.render(); this.hear(this.current?.chord); }
    return true;
  }
  /** The keyboard (C2 to B5): Shapes view, the chord as the Looper plays it (left hand the bass, right hand the chord
   *  in close position); Scale view, the chord over its scale in every octave. */
  renderKeys(chord, cur) {
    const info = new Map(neck(chord, 11, [0]).map(p => [p.pc, p])), marks = new Map(), label = p => (this.o.show === 'name' ? p.name : p.iv);
    if (this.o.tab === 'melody') {
      const feel = new Map(feelings(cur.base).map(f => [f.note.pc, f])), as = { rest: 'root', chord: 'chord', guide: 'chord', color: 'tension', pull: 'tension', avoid: 'scale' };
      const arp = this.o.mview === 'arp' ? new Map((superArpeggio(cur.base, this.o.arp)?.notes || []).map(n => [n.pc, n])) : null;
      for (let m = 48; m <= 83; m++) {
        const n = arp?.get(m % 12), f = feel.get(m % 12);
        if (n) marks.set(m, { role: as[n.kind], label: this.o.show === 'name' ? n.name : n.iv });
        else if (!arp && f) marks.set(m, { role: as[f.kind], label: this.o.show === 'name' ? f.note.name : f.deg });
      }
    } else if (this.o.tab === 'regions') for (const [m, x] of this.regions.marks(cur)) marks.set(m, x);
    else if (this.o.view === 'shapes') for (const m of [cur.voicing.bass, ...cur.voicing.notes]) { const p = info.get(((m % 12) + 12) % 12); if (p) marks.set(m, { role: p.role, label: label(p) }); }
    else for (let m = 36; m <= 83; m++) { const p = info.get(m % 12); if (p) marks.set(m, { role: p.role, label: label(p) }); }
    const { svg, W, H } = pianoSvg({ from: 36, to: 83, marks, W: 1000, H: keysHeight(this.q('neck')) });
    const box = this.q('neck');
    box.classList.remove('pickable'); box.classList.add('keys');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`${chord.name} on the keyboard`)}" style="--c:${chord.color}">${svg}</svg>`;
  }
  /** The neck alone, for the size its box ended with (fit.js). */
  redraw() { if (this.current) this.renderNeck(this.current.chord, this.current); }
  /** Frets 0 to 15, high string on top, the nut on the left (on the right for a left-handed player); six strings, or a
   *  bass's four. Shapes view: the chosen shape strong (× on a muted string), the other shapes faint (on the bass, the
   *  arpeggio over the whole neck); Scale view: the arpeggio over the chord's scale. */
  renderNeck(chord, cur) {
    if (this.o.tab === 'melody' ? this.o.mview === 'score' : this.o.tab !== 'regions' && this.o.view === 'rhythm') { this.renderScore(cur, this.o.tab !== 'melody'); return; }
    this.score = null; this.q('neck').classList.remove('score');
    if (this.o.inst === 'keys') { this.renderKeys(chord, cur); return; }
    const bass = this.o.inst === 'bass', tuning = bass ? BASS_TUNING : TUNING, L = tuning.length - 1;
    const OPEN = 46, TOP = 20, GAP = bass ? 52 : 36, H = TOP + L * GAP + 44, W = neckWidth(this.q('neck'), H), fw = (W - OPEN - 8) / FRETS;
    this.geo = { W, OPEN, TOP, GAP, fw, L };
    const X = x => this.o.lefty ? W - x : x, cx = f => X(f ? OPEN + (f - 0.5) * fw : OPEN / 2), y = s => TOP + (L - s) * GAP;
    const mid = TOP + L / 2 * GAP, parts = [], label = p => (this.o.show === 'name' ? p.name : p.iv);
    parts.push(`<rect x="${Math.min(X(OPEN), X(W - 8))}" y="${TOP - 12}" width="${W - OPEN - 8}" height="${L * GAP + 24}" rx="6" class="hmwood"/>`);
    for (const m of MARKS) parts.push(`<circle cx="${cx(m)}" cy="${mid}" r="7" class="hminlay"/>`);
    parts.push(`<circle cx="${cx(12)}" cy="${mid - GAP / (bass ? 2 : 1)}" r="7" class="hminlay"/><circle cx="${cx(12)}" cy="${mid + GAP / (bass ? 2 : 1)}" r="7" class="hminlay"/>`);
    const melody = this.o.tab === 'melody', regions = this.o.tab === 'regions', shape = !melody && !regions && this.o.view === 'shapes' && !bass ? cur.list[cur.k] : null;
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
    } else if (melody) this.melodyDots(parts, chord, cur, { cx, y, tuning, bass });
    else if (regions) this.regions.dots(parts, cur, { X, cx, y, OPEN, TOP, GAP, L, fw });
    else {
      for (const p of neck(chord, FRETS, tuning)) {
        if (bass && this.o.view === 'shapes' && p.role === 'scale') continue;   // the bass's Shapes view: the arpeggio
        const r = p.role === 'scale' ? 13 : 16;
        parts.push(`<g class="hmdot ${p.role}"><circle cx="${cx(p.fret)}" cy="${y(p.string)}" r="${r}"/><text x="${cx(p.fret)}" y="${y(p.string)}">${esc(label(p))}</text></g>`);
      }
    }
    const box = this.q('neck');
    box.classList.toggle('pickable', regions || (!!shape && cur.list.length > 1)); box.classList.remove('keys');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(shape ? `${chord.name} ${shape.name}` : `${chord.name} on the neck`)}" style="--c:${chord.color}">${parts.join('')}</svg>`;
  }
}
