// Looper engine: the audio part of the website's looper, without Web Audio, so it runs in an AudioWorklet and in tests.
//
// Time is counted in frames. The guitarist plays a note at "played time" p; it reaches this engine inLatency frames
// later (USB in), and what the engine outputs at frame t is heard outLatency frames later (USB out). In a section, the
// tracks share one base length (len) and one anchor: played time p belongs to loop position (p - anchor) mod length,
// and the output at frame t reads position (t - anchor + outLatency). So what is heard lines up with what is played,
// and an overdub lands where it was played, whatever the latency. A track can be 1, 2, 4 or 8 times the base length.
//
// Each pass of recording is a layer kept on its own (unlimited undo and redo per track); a track plays the sum of its
// layers. Every recorded edge fades over about 2 ms, so the loop seam does not click.
//
// Sections (A, B, C, like verse, chorus and bridge) each hold their own tracks, length and drum pattern; a change of
// section waits for the end of the playing loop. Tempo (optional): a count-in before the first recording, the first
// loop rounded to whole bars, new tracks starting on the next bar, a metronome. The drum machine plays a pattern of
// drums (16 steps a bar) with the loop: a recorded acoustic kit (web/drums), synthesized drums until it loads; in drum mode the footswitches play and record it. Clicks and drums
// go to the outputs only: the GP-5 does not send the computer's playback back, so they are never recorded.
// Chords (a progression sent from the Harmony page): a soft electric piano and a bass play the chord of each bar with
// the section's loop (web/keys.js), on beats 1 and 3; like the drums they go to the outputs only.
import { Voice } from './keys.js?v=1.14.0';
export const TRACKS = 4, SECTIONS = 3, MULTS = [1, 2, 4, 8];
export const PIECES = ['Kick', 'Snare', 'Hi-hat', 'Open hat', 'Clap', 'Crash', 'Low tom', 'High tom', 'Rim'];
export const DRUM_PAGES = [[0, 1, 2], [3, 4, 5], [6, 7, 8]];
const MAX_STEPS = 128, FADE = 96, MIN_LOOP_S = 0.25, MAX_LOOP_S = 600;
// The page's output never goes past LIMIT: past full scale the browser cuts the peaks flat and it crackles (measured:
// the drums alone peaked at +2.8 dBFS on Metal and +2.5 on Disco, before any loop was added on top).
const LIMIT = 0.97, LIMIT_RELEASE_S = 0.12;
// The acoustic kit's level per piece (each sound is stored with its peak at -1 dBFS), so the kick and snare lead and the
// cymbals sit under them, near the synthesized kit's balance.
export const KIT_GAIN = [1, 0.85, 0.5, 0.42, 0.6, 0.45, 0.75, 0.7, 0.6];
const mod = (a, n) => ((a % n) + n) % n;

// The mixer: vol (linear, 0 to 2 = +6 dB), pan (-1 left to 1 right, a balance) and solo; a soloed track (or the drums)
// silences everything that is not soloed, drums and chords too.
function emptyTrack() {
  return { layers: [], redo: [], mix: null, writer: null, tails: [], playing: false, muted: false, reversed: false, half: false,
    cut: 1, lp: [0, 0], mult: 1, gain: 0, slow: false, peak: 0, armed: 0, vol: 1, pan: 0, solo: false };
}
// swing: where the "and" of each beat falls, from 0.5 (straight eighths) to 0.75; 0.66 is the triplet shuffle of a blues.
function emptyDrum() { return { bars: 1, pat: new Uint8Array(PIECES.length * MAX_STEPS), play: false, vol: 0.8, swing: 0.5, lastStep: -1, skip: [], muted: false, solo: false, g: 1 }; }
// edit: the section as it was before the last cut or move (one step back), until something new is recorded.
function emptySection(tracks) { return { len: 0, anchor: 0, first: null, tracks: Array.from({ length: tracks }, emptyTrack), drum: emptyDrum(), chords: null, edit: null }; }
/** The chords of a section: one per bar, { notes: MIDI numbers, bass: MIDI number, mid (the chord from beat 3, when it
 *  changes there), hits and bassHits (the comping: [tick (12 a beat), length (ticks), level, which (0 the bar's chord,
 *  1 the one from beat 3, 2 the next bar's: an anticipation), afterPush (left out when the bar before pushed into it)]) };
 *  null with nothing usable. */
function cleanChords(bars) {
  if (!Array.isArray(bars)) return null;
  const ok = m => Number.isFinite(m) && m >= 24 && m <= 96;
  const chord = b => ({ notes: (Array.isArray(b?.notes) ? b.notes : []).filter(ok).slice(0, 7), bass: ok(b?.bass) ? b.bass : null });
  const hit = h => (Array.isArray(h) && [h[0], h[1], h[2]].every(Number.isFinite) && h[0] >= 0 && h[0] < 48 && h[1] > 0
    ? [h[0] | 0, Math.min(96, h[1] | 0), Math.max(0, Math.min(1.2, h[2])), [1, 2].includes(h[3]) ? h[3] : 0, h[4] ? 1 : 0] : null);
  const hits = l => (Array.isArray(l) ? l.slice(0, 16).map(hit).filter(Boolean).sort((a, b) => a[0] - b[0]) : null);
  const out = bars.slice(0, 32).map(b => {
    const c = chord(b), mid = b?.mid ? chord(b.mid) : null, h = hits(b?.hits), bh = hits(b?.bassHits);
    return { ...c, ...(mid && (mid.notes.length || mid.bass !== null) ? { mid } : {}), ...(h?.length ? { hits: h } : {}), ...(bh?.length ? { bassHits: bh } : {}) };
  });
  return out.length && out.some(b => b.notes.length || b.bass !== null) ? out : null;
}
const tlen = (S, k) => S.len * k.mult;

export class LoopEngine {
  constructor(rate, channels = 2, tracks = TRACKS) {
    this.rate = rate; this.ch = channels; this.t = 0; this.inLat = 0; this.outLat = 0;
    this.sections = Array.from({ length: SECTIONS }, () => emptySection(tracks)); this.cur = 0; this.nextSec = -1;
    this.bpm = 0; this.beats = 4; this.countBars = 0; this.quantize = false; this.metro = false; this.clickGain = 0.3;
    this.qstart = false; this.decay = 1; this.fadeStop = false; this.fixedBars = 0;
    this.recGain = 1;                                  // the recording level, linear (the page sets it in dB)
    this.diag = null;                                  // the black box, when the page turns it on
    this.clicks = []; this.taps = []; this.voices = []; this.noise = 22222; this.limGain = 1; this.kit = null;
    this.chordsOn = true; this.chordGain = 0.6; this.keyVoices = []; this.chordBeat = -1; this.cBar = null; this.cHits = []; this.cNext = 0;
  }
  // The current section's state, as plain properties (the page and the tests read these).
  get sec() { return this.sections[this.cur]; }
  get len() { return this.sec.len; } set len(v) { this.sec.len = v; }
  get anchor() { return this.sec.anchor; } set anchor(v) { this.sec.anchor = v; }
  get first() { return this.sec.first; } set first(v) { this.sec.first = v; }
  get tracks() { return this.sec.tracks; } set tracks(v) { this.sec.tracks = v; }
  get drum() { return this.sec.drum; }

  setTempo({ bpm, beats, countBars, quantize, metro, clickGain, qstart, decay, fadeStop, fixedBars, recGain, chords, chordGain } = {}) {
    if (chords !== undefined) this.chordsOn = !!chords;
    if (chordGain !== undefined) this.chordGain = Math.max(0, Math.min(1, Number(chordGain)));
    if (bpm !== undefined) this.bpm = bpm ? Math.max(40, Math.min(240, Number(bpm))) : 0;
    if (beats !== undefined) this.beats = Math.max(1, Math.min(12, beats | 0));
    if (countBars !== undefined) this.countBars = Math.max(0, Math.min(4, countBars | 0));
    if (quantize !== undefined) this.quantize = !!quantize;
    if (metro !== undefined) this.metro = !!metro;
    if (clickGain !== undefined) this.clickGain = Math.max(0, Math.min(1, Number(clickGain)));
    if (qstart !== undefined) this.qstart = !!qstart;
    if (decay !== undefined) this.decay = Math.max(0, Math.min(1, Number(decay)));
    if (fadeStop !== undefined) this.fadeStop = !!fadeStop;
    if (fixedBars !== undefined) this.fixedBars = Math.max(0, Math.min(32, fixedBars | 0));   // 0: the first loop closes on the press
    // Recording level in dB (0 to +24): the GP-5 sends the guitar to the computer before its VOL knob, about 20 dB
    // under full scale (measured 04/12: peaks of -21 dBFS), so a loop at unity was far quieter than the drums.
    if (recGain !== undefined) this.recGain = 10 ** (Math.max(0, Math.min(24, Number(recGain) || 0)) / 20);
  }
  beatFrames() { return this.bpm ? Math.round(60 / this.bpm * this.rate) : 0; }
  barFrames() { return this.beatFrames() * this.beats; }
  /** Tap tempo: the average of the last taps (a pause over 2 s starts over). Returns the tempo, or 0 after one tap. */
  tap(at = this.t) {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && at - last > 2 * this.rate) this.taps = [];
    this.taps.push(at); if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length < 2) return 0;
    const avg = (this.taps[this.taps.length - 1] - this.taps[0]) / (this.taps.length - 1);
    this.bpm = Math.max(40, Math.min(240, Math.round(60 * this.rate / avg)));
    return this.bpm;
  }
  emptyTrack() { return emptyTrack(); }
  setLatency(inFrames, outFrames) { this.inLat = Math.max(0, Math.round(inFrames)); this.outLat = Math.max(0, Math.round(outFrames)); }

  // ---- what the page shows
  trackState(i, S = this.sec) {
    const k = S.tracks[i];
    if (S.first?.track === i) return this.t < S.first.start ? 'count' : 'rec';
    if (k.writer) return this.t < k.writer.start ? 'arm' : k.writer.kind;
    if (!k.layers.length) return 'empty';
    return k.playing ? 'play' : 'stop';
  }
  snapshot() {
    const S = this.sec, d = S.drum, steps = this.drumSteps(S), loopSteps = this.drumLoopSteps(S);
    const heard = S.len ? mod(this.t - S.anchor, S.len) / S.len : 0;
    // Bars for the page's guide: the bar being recorded (first loop) and the bar playing, both from 1.
    const bar = this.barFrames(), into = S.first ? this.t - this.inLat - S.first.start : -1, loopBars = S.len && bar ? Math.max(1, Math.round(S.len / bar)) : 0;
    return {
      len: S.len / this.rate, pos: heard, recording: S.first ? Math.max(0, this.t - this.inLat - S.first.start) / this.rate : 0,
      bpm: this.bpm, beats: this.beats, count: this.countNow(), section: this.cur, next: this.nextSec,
      fixedBars: this.fixedBars, grid: !!(this.quantize && this.bpm && this.gridHeard(S)), recBar: into >= 0 && bar ? Math.floor(into / bar) + 1 : 0, loopBars, playBar: loopBars && !S.first ? Math.min(loopBars, Math.floor(heard * loopBars) + 1) : 0,
      sections: this.sections.map(s => ({ len: s.len / this.rate, used: !!(s.len || s.first) })),
      tracks: S.tracks.map((k, i) => ({ state: this.trackState(i), layers: k.layers.length, redo: k.redo.length, muted: k.muted, reversed: k.reversed,
        half: k.half, cut: k.cut, mult: k.mult, peak: k.peak, pos: S.len ? mod(this.t - S.anchor, tlen(S, k)) / tlen(S, k) : 0, vol: k.vol, pan: k.pan, solo: k.solo })),
      chords: S.chords ? S.chords.length : 0, solo: this.anySolo(S), canUndoEdit: !!S.edit, rate: this.rate, lenFrames: S.len, barFrames: bar,
      drum: { play: d.play, bars: d.bars, vol: d.vol, swing: d.swing, muted: d.muted, solo: d.solo, peak: d.peak || 0, kit: !!this.kit, steps, loopSteps, step: d.play && S.len && steps ? Math.floor(mod(this.t - S.anchor, S.len) / (S.len / loopSteps)) % steps : -1,
        pat: Array.from({ length: PIECES.length }, (_, p) => Array.from(d.pat.subarray(p * MAX_STEPS, p * MAX_STEPS + steps)).join('')).join('|') },
    };
  }
  countNow() {                                         // during a count-in: { beat: 1.., of: beats in the count-in }
    const f = this.first, bf = this.beatFrames();
    if (!f || !f.countBeats || !bf || this.t >= f.start) return null;
    return { beat: Math.min(f.countBeats, Math.floor((this.t - f.clickFrom) / bf) + 1), of: f.countBeats, bar: this.beats };
  }
  /** Drums playing on a section with no recording yet: the next recording is still the first loop. */
  drumsOnly(S = this.sec) { return !!S.len && !S.first && !S.tracks.some(k => k.layers.length || k.writer); }
  anyPlaying(S = this.sec) { return S.tracks.some(k => k.playing && k.layers.length) || (S.drum.play && S.len > 0); }

  // ---- commands (at: the frame of the footswitch press; the default is now)
  // REC -> PLAY -> DUB -> PLAY on one footswitch: closing a recording plays it, and the next press overdubs. Before
  // (04/12) closing went straight to overdub, so whatever was played after the close was recorded over the loop.
  record(i, at = this.t) {
    const k = this.tracks[i], s = this.trackState(i);
    if (s === 'count') { this.first = null; return; }   // a press during the count-in cancels it
    if (s === 'arm') { this.undo(i); return; }           // a press while waiting for the bar cancels it
    if (s === 'rec' || s === 'dub') { this.close(i, at); return; }
    if (s === 'play') { if (k.half) k.half = false; this.openLayer(i, at, 'dub'); return; }
    if (s === 'stop') { this.play(i, at); return; }
    if (!this.len || this.drumsOnly()) {               // the first loop sets the base length of the section
      if (this.first) return;
      const bf = this.beatFrames(), countBeats = this.countBars && bf ? this.countBars * this.beats : 0;
      // The clicks start now and are heard outLatency later; the recording starts on the beat after the last click.
      const start = countBeats ? at + this.outLat + countBeats * bf : at;
      this.first = { track: i, start, data: Array.from({ length: this.ch }, () => new Float32Array(this.rate * 4)), count: 0, clickFrom: at, countBeats };
      this.sec.edit = null;                            // a new recording: the cut or move before it can no longer be undone
      if (this.len) this.anchor = start;                 // over drums alone: their bar 1 comes with the recording (the count-in is their last bar)
      return;
    }
    // A new track over a loop: it may start on the next bar, and its length is rounded to 1, 2, 4 or 8 loops on close.
    if (!this.anyPlaying()) this.reanchor(at);
    const start = this.qstart ? this.nextBoundary(at) : at;
    k.mult = MULTS[MULTS.length - 1]; k.playing = true; this.openLayer(i, start, 'rec'); k.writer.grow = true;
  }
  /** The bar is heard while recording: the metronome is on, or the section's drums play a pattern. */
  gridHeard(S = this.sec) { return this.metro || (S.drum.play && this.drumHits(S)); }
  /** The next bar (with a tempo, on a loop of whole bars) or loop start (otherwise) at or after played time `at`. A loop
   *  closed on the press is not whole bars of the tempo, so its own start is the boundary. */
  nextBoundary(at) {
    const bar = this.barFrames(), unit = this.bpm && this.quantize && bar && this.len % bar === 0 ? bar : this.len;
    if (!unit) return at;
    const into = mod(at - this.anchor, unit);
    return into < FADE ? at - into : at + unit - into;
  }
  openLayer(i, at, kind) {
    const k = this.tracks[i], layer = Array.from({ length: this.ch }, () => new Float32Array(tlen(this.sec, k)));
    this.sec.edit = null; layer.g = 1; k.layers.push(layer); k.redo = []; k.writer = { kind, layer, start: at, end: Infinity, last: -1 }; k.playing = true; k.slow = false;
  }
  close(i, at = this.t) {
    const S = this.sec, k = S.tracks[i];
    if (S.first?.track === i) {
      const f = S.first, bf = this.beatFrames();
      let len = at - f.start;
      S.first = null;
      if (len < MIN_LOOP_S * this.rate) return;        // a slip of the foot (or a press during the count-in): nothing recorded
      // Whole bars only while the bar is heard (the drums or the metronome play). With neither, the guitarist plays to no
      // grid and the rounding cut or stretched what was played: 04/12, at a tempo of 53 left from before, 6.46 s
      // played became a 4.53 s loop that started playing from the middle of the phrase.
      if (this.quantize && bf && this.gridHeard(S)) { const bar = bf * this.beats; len = Math.max(1, Math.round(len / bar)) * bar; }
      S.len = len; S.anchor = f.start;
      const layer = Array.from({ length: this.ch }, (_, c) => { const d = new Float32Array(len); d.set(f.data[c].subarray(0, Math.min(f.count, len))); return d; });
      layer.g = 1;
      const n = Math.min(f.count, len);                // fade in what is already there; the rest arrives as a tail
      for (let j = 0; j < Math.min(FADE, n); j++) for (let c = 0; c < this.ch; c++) layer[c][j] *= j / FADE;
      for (const kk of S.tracks) kk.mix = null;
      k.mult = 1; k.layers = [layer]; k.redo = []; k.playing = true; k.slow = false;
      k.tails.push({ kind: 'rec', layer, start: f.start, end: f.start + len, from: f.start + n });
      this.remix(i);
      return f.start + len;                            // when the loop really ends (later than the press if rounded up)
    }
    if (!k.writer) return;
    const w = k.writer; k.writer = null;
    if (at <= w.start) { k.layers.splice(k.layers.indexOf(w.layer), 1); if (w.grow) k.mult = 1; this.remix(i); return; }   // opened and closed at once
    if (w.grow) {                                      // a new track: 1, 2, 4 or 8 loops, folded from the 8-loop buffer
      const want = (at - w.start) / S.len, m = MULTS.reduce((b, x) => (Math.abs(Math.log2(x / want)) < Math.abs(Math.log2(b / want)) ? x : b), 1);
      const size = S.len * m, big = w.layer, small = Array.from({ length: this.ch }, (_, c) => {
        const d = new Float32Array(size); for (let j = 0; j < big[c].length; j++) d[j % size] += big[c][j]; return d;
      });
      small.g = 1; k.layers[k.layers.indexOf(big)] = small; w.layer = small; k.mult = m; w.grow = false;
      w.end = w.start + size; k.tails.push(w); this.remix(i);
      return w.end;
    }
    w.end = at; k.tails.push(w);
  }
  reanchor(at) { this.anchor = at + this.outLat; }     // the loop starts over: position 0 is heard right after the press
  play(i, at = this.t) {
    const k = this.tracks[i];
    if (!k.layers.length) return;
    if (!this.anyPlaying()) this.reanchor(at);
    k.playing = true; k.slow = false;
  }
  stop(i, at = this.t) { const k = this.tracks[i]; if (k.writer || this.first?.track === i) this.close(i, at); k.playing = false; k.slow = this.fadeStop; }
  stopAll(at = this.t) { this.tracks.forEach((k, i) => { if (k.writer || this.first?.track === i) this.close(i, at); k.playing = false; k.slow = true; }); this.drum.play = false; }
  playAll(at = this.t) {
    if (!this.anyPlaying()) this.reanchor(at);
    for (const k of this.tracks) if (k.layers.length) { k.playing = true; k.slow = false; }
    if (this.drumHits()) this.drum.play = true;
  }
  /** Undo: a pass being recorded is dropped; otherwise the last layer goes to the redo list. */
  undo(i) {
    const k = this.tracks[i];
    if (this.first?.track === i) { this.first = null; return; }
    let layer;
    if (k.writer) { layer = k.writer.layer; if (k.writer.grow) k.mult = 1; k.writer = null; k.layers.splice(k.layers.indexOf(layer), 1); }
    else if (k.layers.length) { layer = k.layers.pop(); k.redo.push(layer); }
    else return;
    k.tails = k.tails.filter(w => w.layer !== layer);
    if (!k.layers.length && !k.redo.length) k.mult = 1;
    this.remix(i); this.forgetIfEmpty();
  }
  redo(i) {
    const k = this.tracks[i];
    if (!k.redo.length || k.writer) return;
    const wasEmpty = !k.layers.length;
    k.layers.push(k.redo.pop()); this.remix(i);
    if (wasEmpty) { if (!this.anyPlaying()) this.reanchor(this.t); k.playing = true; }   // a stopped track stays stopped
  }
  clear(i) {
    const keep = this.tracks[i];
    if (this.first?.track === i) this.first = null;
    this.tracks[i] = emptyTrack(); Object.assign(this.tracks[i], { muted: keep.muted, vol: keep.vol, pan: keep.pan, solo: keep.solo }); this.sec.edit = null; this.forgetIfEmpty();
  }
  clearAll() { this.sections[this.cur] = emptySection(this.tracks.length); if (this.nextSec === this.cur) this.nextSec = -1; }
  reverse(i) { this.tracks[i].reversed = !this.tracks[i].reversed; }
  mute(i) { this.tracks[i].muted = !this.tracks[i].muted; }
  half(i) { const k = this.tracks[i]; if (!k.writer) k.half = !k.half; }
  setCut(i, v) { this.tracks[i].cut = Math.max(0, Math.min(1, Number(v))); }
  // ---- the mixer
  setVol(i, v) { const k = this.tracks[i]; if (k) k.vol = Math.max(0, Math.min(2, Number(v) || 0)); }
  setPan(i, v) { const k = this.tracks[i]; if (k) k.pan = Math.max(-1, Math.min(1, Number(v) || 0)); }
  solo(i) { const k = this.tracks[i]; if (k) k.solo = !k.solo; }
  drumMute() { this.drum.muted = !this.drum.muted; }
  drumSolo() { this.drum.solo = !this.drum.solo; }
  /** Something is soloed in the section: only what is soloed is heard. */
  anySolo(S = this.sec) { return S.drum.solo || S.tracks.some(k => k.solo && k.layers.length); }

  // ---- editing a section: cut it to [from, to) and/or move where it starts, in frames of the loop (0 = its start)
  /** Cuts the section to positions [from, to) of its loop and moves its start `shift` frames later in the recording, on
   *  every track at once (a track of 2, 4 or 8 loops loses the same part of each loop). What is heard goes on without a
   *  jump: the loop's start moves with the cut, so the drums and the chords keep their place against the guitar after a
   *  cut, and after a move they are what moves against it (their bar 1 lands where the new start is). A cut seam fades
   *  over about 2 ms. The section as it was is kept for undoEdit until something new is recorded. False: nothing to
   *  edit, a recording is running, or the cut would leave less than a quarter of a second. */
  editSection({ from = 0, to, shift = 0 } = {}, S = this.sec) {
    const len = S.len; if (!len || S.first || S.tracks.some(k => k.writer)) return false;
    from = Math.max(0, Math.round(Number(from) || 0)); to = Math.min(len, Math.round(to === undefined ? len : Number(to)));
    shift = Math.round(Number(shift) || 0);
    const L = to - from; if (L < MIN_LOOP_S * this.rate || (L === len && mod(shift, len) === 0)) return false;
    const bar = this.barFrames(), oldBars = this.drumLoopBars(S), oldSteps = this.drumSteps(S), oldLoop = this.drumLoopSteps(S);
    S.edit = { len, anchor: S.anchor, pat: S.drum.pat.slice(), chords: S.chords, tracks: S.tracks.map(k => ({ layers: k.layers, redo: k.redo, mult: k.mult })) };
    const cut = L < len;
    S.tracks.forEach((k, i) => {
      k.tails = []; if (!k.layers.length) { k.redo = []; return; }
      if (!k.mix || k.mix[0].length !== tlen(S, k)) this.remix(i, S);
      const m = k.mult, all = len * m, src = k.mix;
      const layer = src.map(d => {
        const out = new Float32Array(L * m);
        for (let c = 0; c < m; c++) for (let j = 0; j < L; j++) out[c * L + j] = d[mod(c * len + from + j + shift, all)];
        if (cut) for (let c = 0; c < m; c++) for (let j = 0; j < Math.min(FADE, L >> 1); j++) { const f = j / FADE; out[c * L + j] *= f; out[c * L + L - 1 - j] *= f; }
        return out;
      });
      layer.g = 1; k.layers = [layer]; k.redo = []; k.mix = null;
    });
    S.len = L; S.anchor += from + shift;
    // The drums keep their place against the guitar after a cut: the step at `from` becomes step 0.
    const newSteps = this.drumSteps(S), stepsFrom = oldLoop ? Math.round(from / (len / oldLoop)) : 0, pat = S.edit.pat;
    if (stepsFrom % oldSteps || newSteps !== oldSteps) {
      for (let p = 0; p < PIECES.length; p++) for (let j = 0; j < MAX_STEPS; j++) S.drum.pat[p * MAX_STEPS + j] = j < newSteps ? pat[p * MAX_STEPS + (j + stepsFrom) % oldSteps] : 0;
    }
    // The chords: one a bar, from the bar the cut starts on.
    if (S.chords && bar) {
      const C = S.edit.chords, fromBars = Math.round(from / bar), n = Math.min(32, this.drumLoopBars(S));
      if (fromBars || n !== oldBars) S.chords = Array.from({ length: n }, (_, b) => C[(b + fromBars) % C.length]);
    }
    this.chordBeat = -1; this.cBar = null; S.drum.lastStep = -1;
    S.tracks.forEach((k, i) => { if (k.layers.length) this.remix(i, S); });
    return true;
  }
  /** Back to the section as it was before the last cut or move. */
  undoEdit(S = this.sec) {
    const E = S.edit; if (!E || S.first || S.tracks.some(k => k.writer)) return false;
    S.len = E.len; S.anchor = E.anchor; S.drum.pat.set(E.pat); S.chords = E.chords; S.edit = null;
    S.tracks.forEach((k, i) => { const o = E.tracks[i]; k.layers = o.layers; k.redo = o.redo; k.mult = o.mult; k.tails = []; k.mix = null; if (k.layers.length) this.remix(i, S); });
    this.chordBeat = -1; this.cBar = null; S.drum.lastStep = -1;
    return true;
  }
  /** The section's waveforms for the page's editor: for each track, the lowest and highest sample in each of `n` equal
   *  parts of one loop (a track of several loops folded over one), read every few samples so it costs little on the
   *  audio thread. */
  peaks(n = 600, S = this.sec) {
    const len = S.len; n = Math.max(16, Math.min(2000, n | 0));
    const tracks = S.tracks.map((k, i) => {
      if (!len || !k.layers.length) return null;
      if (!k.mix || k.mix[0].length !== tlen(S, k)) this.remix(i, S);
      const lo = new Float32Array(n), hi = new Float32Array(n), m = k.mult, stride = Math.max(1, Math.floor(len / (n * 48)));
      for (let c = 0; c < k.mix.length; c++) {
        const d = k.mix[c];
        for (let j = 0; j < len * m; j += stride) { const b = Math.min(n - 1, Math.floor((j % len) / len * n)), v = d[j]; if (v < lo[b]) lo[b] = v; if (v > hi[b]) hi[b] = v; }
      }
      return { lo, hi, mult: m, vol: k.vol };
    });
    return { n, len, rate: this.rate, bpm: this.bpm, beats: this.beats, bar: this.barFrames(), loopBars: this.drumLoopBars(S), section: this.sections.indexOf(S), tracks };
  }
  forgetIfEmpty() {                                    // nothing left: the next recording sets a new length
    const S = this.sec;
    if (S.first || S.tracks.some(k => k.layers.length || k.writer) || this.drumHits(S)) return;
    S.len = 0; for (const k of S.tracks) { k.redo = []; k.mix = null; k.playing = false; k.mult = 1; }
    S.drum.play = false;
  }
  remix(i, S = this.sec) {
    const k = S.tracks[i], size = tlen(S, k);
    k.mix = Array.from({ length: this.ch }, () => new Float32Array(size));
    for (const layer of k.layers) {
      const g = layer.g ?? 1;
      for (let c = 0; c < this.ch; c++) { const m = k.mix[c], d = layer[c]; for (let j = 0; j < size && j < d.length; j++) m[j] += d[j] * g; }
    }
  }

  // ---- sections: A, B, C; a change waits for the end of the playing loop
  section(i, at = this.t) {
    if (i < 0 || i >= this.sections.length || i === this.cur) { this.nextSec = -1; return; }
    if (this.len && this.anyPlaying()) { this.nextSec = i; return; }
    this.switchTo(i, at + this.outLat);
  }
  switchTo(i, playedAt) {
    const old = this.sec;
    old.tracks.forEach((k, j) => { if (old.first?.track === j) old.first = null; if (k.writer) { const w = k.writer; k.writer = null; w.end = Math.max(w.start, playedAt); k.tails.push(w); } });
    this.cur = i; this.nextSec = -1;
    const S = this.sec;
    if (S.len) { S.anchor = playedAt; for (const k of S.tracks) { k.gain = 0; if (k.layers.length && !k.muted) k.playing = true; } if (this.drumHits(S)) S.drum.play = true; S.drum.lastStep = -1; }
  }

  // ---- drums: 16 steps a bar over the section's loop; drum mode records hits on the nearest step
  /** Bars in one pass of the loop (before there is a loop: the pattern's own bars). */
  drumLoopBars(S = this.sec) {
    const bar = this.barFrames();
    return S.len && bar ? Math.max(1, Math.round(S.len / bar)) : S.drum.bars;
  }
  /** Steps of the pattern (the grid): the whole loop up to 8 bars. A longer loop repeats a pattern that divides it
   *  evenly (12 bars: 4 bars three times), so the drums keep the tempo: before, a 12-bar blues stretched 8 bars of
   *  pattern over its 12 and the drums played at two thirds of the tempo. */
  drumSteps(S = this.sec) {
    const n = this.drumLoopBars(S);
    return Math.min(MAX_STEPS, 16 * (n <= 8 ? n : [8, 4, 2, 1].find(b => n % b === 0)));
  }
  /** Steps in one pass of the loop: the pattern's, or a whole number of patterns in a loop longer than 8 bars. */
  drumLoopSteps(S = this.sec) { const n = this.drumLoopBars(S); return n <= 8 ? this.drumSteps(S) : 16 * n; }
  drumHits(S = this.sec) { return S.drum.pat.some(v => v); }
  /** Start the drums: without a loop yet, the section gets a length of its bars at the tempo (100 bpm if none is set). */
  drumStart(at = this.t) {
    const S = this.sec;
    if (!S.len && !S.first) { if (!this.bpm) this.bpm = 100; S.len = (this.fixedBars || S.drum.bars) * this.barFrames(); S.anchor = at + this.outLat; }
    S.drum.play = true; S.drum.lastStep = -1;
  }
  drumStop() { this.drum.play = false; }
  drumToggle(piece, step) { const d = this.drum, i = piece * MAX_STEPS + step; if (piece >= 0 && piece < PIECES.length && step >= 0 && step < MAX_STEPS) d.pat[i] = d.pat[i] ? 0 : 1; }
  drumClear(piece = -1) { const d = this.drum; if (piece < 0) d.pat.fill(0); else d.pat.fill(0, piece * MAX_STEPS, (piece + 1) * MAX_STEPS); this.forgetIfEmpty(); }
  drumPreset(rows, swing = 0.5) { const d = this.drum, steps = this.drumSteps(); d.pat.fill(0); d.swing = swing; rows.forEach((row, p) => { for (let s = 0; s < steps && row.length; s++) if (row[s % row.length] === 'x') d.pat[p * MAX_STEPS + s] = 1; }); }
  setSwing(v) { this.drum.swing = Math.max(0.5, Math.min(0.75, Number(v) || 0.5)); }
  /** When step j sounds, in frames from the loop start: the "and" of each beat (step 2 of 4) moves later with swing. */
  stepTime(j, stepF, d = this.drum) { return j * stepF + (j % 4 === 2 ? (d.swing - 0.5) * 4 * stepF : 0); }
  /** A hit from the footswitch: heard now, and written on the nearest step of the pattern. */
  drumHit(piece, at = this.t) {
    const S = this.sec, d = S.drum;
    this.voices.push({ p: piece, n: 0, ph: 0, hp: 0, at });
    if (!S.len) this.drumStart(at);
    const steps = this.drumSteps(S), loop = this.drumLoopSteps(S), stepF = S.len / loop, pos = mod(at - S.anchor, S.len), guess = Math.round(pos / stepF);
    let step = 0, best = Infinity;                       // the nearest step on the swung grid (a step of the loop)
    for (let j = guess - 1; j <= guess + 1; j++) { const jj = mod(j, loop), dist = Math.abs(mod(pos - this.stepTime(jj, stepF, d) + S.len / 2, S.len) - S.len / 2); if (dist < best) { best = dist; step = jj; } }
    d.pat[piece * MAX_STEPS + step % steps] = 1; d.play = true;   // written on the pattern (the grid)
    // Pressed a little early: the step has not played yet in this pass, so do not play it again right after the hit.
    if (mod(this.stepTime(step, stepF, d) - pos, S.len) < stepF) d.skip.push({ p: piece, step });
  }
  drumSeq(S, t) {
    const d = S.drum; if (!d.play || !S.len) return;
    const steps = this.drumSteps(S), stepF = S.len / this.drumLoopSteps(S), step = Math.floor(mod(t + this.outLat - S.anchor, S.len) / stepF);
    if (step === d.lastStep) return;
    d.lastStep = step;
    const late = step % 4 === 2 ? Math.round((d.swing - 0.5) * 4 * stepF) : 0;   // swing: the "and" sounds later
    for (let p = 0; p < PIECES.length; p++) {
      if (!d.pat[p * MAX_STEPS + step % steps]) continue;
      const sk = d.skip.findIndex(x => x.p === p && x.step === step);
      if (sk >= 0) { d.skip.splice(sk, 1); continue; }
      this.voices.push({ p, n: 0, ph: 0, hp: 0, at: t + late });
    }
  }
  rand() { this.noise = (this.noise * 1103515245 + 12345) & 0x7fffffff; return this.noise / 0x3fffffff - 1; }
  /** The recorded kit: one hit per piece (PIECES order) at the engine's rate; null (or a missing piece) plays synthesized. */
  setKit(pieces) { this.kit = Array.isArray(pieces) && pieces.length === PIECES.length ? pieces.map(p => (p instanceof Float32Array && p.length ? p : null)) : null; }
  /** One sample of a drum voice, recorded or synthesized (null when it has finished). */
  voice(v) {
    const hit = this.kit?.[v.p];
    if (hit) { const n = v.n++; return n < hit.length ? hit[n] * KIT_GAIN[v.p] : null; }
    const r = this.rate, n = v.n++, tt = n / r;
    const tone = f => { v.ph += 2 * Math.PI * f / r; return Math.sin(v.ph); };
    const hiss = () => { const x = this.rand(), y = x - v.hp; v.hp = x; return y; };
    switch (v.p) {
      case 0: return tt > 0.5 ? null : tone(48 + 110 * Math.exp(-tt / 0.03)) * Math.exp(-tt / 0.16) * 1.1;
      case 1: return tt > 0.3 ? null : (this.rand() * 0.55 * Math.exp(-tt / 0.08) + tone(185) * 0.45 * Math.exp(-tt / 0.05));
      case 2: return tt > 0.08 ? null : hiss() * 0.45 * Math.exp(-tt / 0.018);
      case 3: return tt > 0.45 ? null : hiss() * 0.4 * Math.exp(-tt / 0.14);
      case 4: { if (tt > 0.3) return null; const burst = tt < 0.03 ? Math.exp(-(tt % 0.01) / 0.003) : Math.exp(-(tt - 0.03) / 0.08); return this.rand() * 0.6 * burst; }
      case 5: return tt > 1.6 ? null : hiss() * 0.35 * Math.exp(-tt / 0.5);
      case 6: return tt > 0.5 ? null : tone(95 + 40 * Math.exp(-tt / 0.05)) * 0.8 * Math.exp(-tt / 0.18);
      case 7: return tt > 0.4 ? null : tone(160 + 60 * Math.exp(-tt / 0.04)) * 0.7 * Math.exp(-tt / 0.14);
      case 8: return tt > 0.05 ? null : (tone(1600) * 0.4 + this.rand() * 0.3) * Math.exp(-tt / 0.008);
    }
    return null;
  }

  // ---- export and sessions
  /** The tracks of the current section as plain sample arrays (for WAV files). */
  exportTracks() {
    const S = this.sec;
    return { rate: this.rate, base: S.len, tracks: S.tracks.map(k => (k.layers.length ? { mix: (k.mix || (this.remix(S.tracks.indexOf(k)), k.mix)).map(c => c.slice()), muted: k.muted, mult: k.mult } : null)) };
  }
  /** Everything needed to rebuild the session (each track flattened to one layer). */
  serialize() {
    return { rate: this.rate, bpm: this.bpm, beats: this.beats, cur: this.cur, sections: this.sections.map((S, si) => ({
      len: S.len, drum: { bars: S.drum.bars, vol: S.drum.vol, swing: S.drum.swing, pat: Array.from(S.drum.pat), muted: S.drum.muted, solo: S.drum.solo }, ...(S.chords ? { chords: S.chords } : {}),
      tracks: S.tracks.map((k, i) => (k.layers.length ? { mix: (k.mix || (this.remix(i, S), k.mix)).map(c => c.slice()), mult: k.mult, muted: k.muted, reversed: k.reversed, half: k.half, cut: k.cut, vol: k.vol, pan: k.pan, solo: k.solo } : null)),
    })) };
  }
  restore(o) {
    if (!o || o.rate !== this.rate) return false;
    if (o.bpm) this.bpm = o.bpm; if (o.beats) this.beats = o.beats;
    this.sections = o.sections.map(s => {
      const S = emptySection(this.tracks.length); S.len = s.len; S.drum.bars = s.drum?.bars || 1; S.drum.vol = s.drum?.vol ?? 0.8; S.drum.swing = s.drum?.swing ?? 0.5;
      if (s.drum?.pat) S.drum.pat.set(s.drum.pat.slice(0, S.drum.pat.length));
      S.drum.muted = !!s.drum?.muted; S.drum.solo = !!s.drum?.solo;
      S.chords = cleanChords(s.chords);
      s.tracks.forEach((t, i) => {
        if (!t || i >= S.tracks.length) return;
        const k = S.tracks[i], layer = t.mix.map(c => Float32Array.from(c)); layer.g = 1;
        Object.assign(k, { layers: [layer], mult: t.mult || 1, muted: !!t.muted, reversed: !!t.reversed, half: !!t.half, cut: t.cut ?? 1,
          vol: Number.isFinite(t.vol) ? Math.max(0, Math.min(2, t.vol)) : 1, pan: Number.isFinite(t.pan) ? Math.max(-1, Math.min(1, t.pan)) : 0, solo: !!t.solo });
      });
      return S;
    });
    this.cur = Math.min(o.cur || 0, this.sections.length - 1); this.nextSec = -1;
    this.sections.forEach(S => S.tracks.forEach((k, i) => { if (k.layers.length) this.remix(i, S); }));
    return true;
  }

  // ---- audio: input and output are arrays of channels (Float32Array), n frames each; output is overwritten
  process(input, output, n) {
    const ch = this.ch, inC = c => input[Math.min(c, input.length - 1)], G = this.recGain;
    for (const o of output) o.fill(0, 0, n);
    const F = this.first;
    if (F && input.length) {
      for (let s = 0; s < n; s++) {
        const p = this.t + s - this.inLat;
        if (p < F.start) continue;
        if (F.count >= MAX_LOOP_S * this.rate) break;
        if (F.count >= F.data[0].length) F.data = F.data.map(d => { const b = new Float32Array(d.length * 2); b.set(d); return b; });
        for (let c = 0; c < ch; c++) F.data[c][F.count] = inC(c)[s] * G;
        F.count++;
      }
    }
    // A fixed length: the first loop closes by itself at the end of its last bar, and plays.
    if (F && this.fixedBars && this.barFrames() && this.t + n - this.inLat >= F.start + this.fixedBars * this.barFrames()) this.close(F.track, F.start + this.fixedBars * this.barFrames());
    if (input.length) for (const S of this.sections) if (S.len) this.writeInput(S, inC, n);
    this.clickTick(output, n);
    // The section change waits for the playing loop's end: the block is split there.
    let from = 0;
    if (this.nextSec >= 0 && this.len) {
      const left = mod(this.anchor - this.t - this.outLat, this.len);
      if (left < n) { this.play_(output, 0, left); this.switchTo(this.nextSec, this.t + left + this.outLat); from = left; }
    }
    this.play_(output, from, n);
    this.drumOut(output, n);
    this.chordOut(output, n);
    this.limit(output, n);
    const D = this.diag;
    if (D) for (let s = 0; s < n; s++) { const j = (this.t + s) % D.size; D.in[j] = input.length ? inC(0)[s] : 0; D.out[j] = output[0]?.[s] ?? 0; }
    this.t += n;
  }

  // ---- black box (a diagnosis, off unless the page asks): the last seconds of what came in from the GP-5 and what went
  // out to it, frame by frame, and every command with the looper's state before and after, so a session that went wrong
  // can be measured afterwards (the guitar's notes against the drums and clicks, the presses against the bar, the
  // latency the page assumed against the one heard). The input is the raw guitar, before the recording level.
  diagStart(seconds = 120) {
    const size = Math.round(Math.max(10, Math.min(300, seconds)) * this.rate);
    this.diag = { size, in: new Float32Array(size), out: new Float32Array(size), events: [], key: '' };
  }
  diagLog(ev) { const D = this.diag; if (!D) return; if (D.events.length >= 5000) D.events.shift(); D.events.push({ t: this.t, ...ev }); }
  diagState() {
    const S = this.sec;
    return { sec: this.cur, len: S.len, anchor: S.anchor, first: S.first ? S.first.start : null, tracks: S.tracks.map((k, i) => this.trackState(i)).join(','),
      writers: S.tracks.map(k => (k.writer ? `${k.writer.kind}@${k.writer.start}` : '')).join(','), mult: S.tracks.map(k => k.mult).join(','), drum: S.drum.play, bpm: this.bpm };
  }
  /** Logs the state when it changed on its own (a count-in ending, a fixed length closing, a section change). */
  diagWatch() {
    const D = this.diag; if (!D) return;
    const st = this.diagState(), key = JSON.stringify(st);
    if (key !== D.key) { if (D.key) this.diagLog({ auto: st }); D.key = key; }
  }
  diagExport() {
    const D = this.diag; if (!D) return null;
    const n = Math.min(this.t, D.size), from = this.t - n, inp = new Float32Array(n), out = new Float32Array(n);
    for (let s = 0; s < n; s++) { const j = (from + s) % D.size; inp[s] = D.in[j]; out[s] = D.out[j]; }
    return { rate: this.rate, from, to: this.t, in: inp, out, events: D.events.slice(), inLat: this.inLat, outLat: this.outLat, bpm: this.bpm, beats: this.beats,
      countBars: this.countBars, quantize: this.quantize, qstart: this.qstart, fixedBars: this.fixedBars, recGain: this.recGain, state: this.diagState() };
  }
  writeInput(S, inC, n) {
    for (let i = 0; i < S.tracks.length; i++) {
      const k = S.tracks[i], writers = k.writer ? [k.writer, ...k.tails] : k.tails;
      if (!writers.length) continue;
      if (!k.mix) this.remix(i, S);
      for (const w of writers) {
        const size = w.layer[0].length;
        for (let s = 0; s < n; s++) {
          const p = this.t + s - this.inLat;
          if (p < w.start || p >= w.end || (w.from !== undefined && p < w.from)) continue;
          const idx = mod(p - S.anchor, size);
          // Decay: each time an overdub goes round, the older layers get quieter (the pass being recorded stays).
          if (w.kind === 'dub' && w.end === Infinity && this.decay < 1 && w.last >= 0 && idx < w.last) this.decayLayers(S, i, w.layer);
          w.last = idx;
          const g = Math.min(1, (p - w.start) / FADE, (w.end - p) / FADE) * this.recGain;
          const sameSize = k.mix[0].length === size;
          for (let c = 0; c < this.ch; c++) { const x = inC(c)[s] * g; w.layer[c][idx] += x; if (sameSize) k.mix[c][idx] += x; }
        }
      }
      k.tails = k.tails.filter(w => this.t + n - this.inLat < w.end);
      if (k.writer?.grow && k.mix[0].length !== k.writer.layer[0].length) this.remix(i, S);
    }
  }
  decayLayers(S, i, current) {
    const k = S.tracks[i], dk = this.decay;
    for (const layer of k.layers) if (layer !== current) layer.g = (layer.g ?? 1) * dk;
    for (let c = 0; c < this.ch; c++) { const m = k.mix[c], cur = current[c]; for (let j = 0; j < m.length; j++) m[j] = (m[j] - cur[j]) * dk + cur[j]; }
  }
  play_(output, from, to) {
    const S = this.sec; if (!S.len || from >= to) return;
    const step = 1 / (0.005 * this.rate), slow = 1 / (0.25 * this.rate), solo = this.anySolo(S);
    for (let i = 0; i < S.tracks.length; i++) {
      const k = S.tracks[i];
      if (!k.mix || !k.layers.length) { k.peak = 0; continue; }
      const target = k.playing && !k.muted && (!solo || k.solo) ? 1 : 0;
      const vol = k.vol ?? 1, pan = k.pan ?? 0, side = [vol * (pan > 0 ? 1 - pan : 1), vol * (pan < 0 ? 1 + pan : 1)];
      if (k.gain === 0 && target === 0) { k.peak = 0; continue; }
      const size = k.mix[0].length, a = k.cut >= 1 ? 1 : 1 - Math.exp(-2 * Math.PI * 200 * Math.pow(2, k.cut * 6.6) / this.rate);
      let peak = 0;
      for (let s = from; s < to; s++) {
        k.gain += Math.max(-(k.slow ? slow : step), Math.min(step, target - k.gain));
        const at = this.t + s - S.anchor + this.outLat;
        let pos = k.half ? Math.floor(mod(at, 2 * size) / 2) : mod(at, size);
        if (k.reversed) pos = size - 1 - pos;
        for (let c = 0; c < output.length; c++) {
          let v = k.mix[Math.min(c, this.ch - 1)][pos] * k.gain;
          if (a < 1) { const lp = k.lp; const cc = Math.min(c, 1); lp[cc] += a * (v - lp[cc]); v = lp[cc]; }
          v *= side[Math.min(c, 1)];
          output[c][s] += v; if (Math.abs(v) > peak) peak = Math.abs(v);
        }
      }
      k.peak = peak;
    }
  }
  drumOut(output, n) {
    const S = this.sec, d = S.drum, vol = d.vol, target = !d.muted && (!this.anySolo(S) || d.solo) ? 1 : 0, step = 1 / (0.005 * this.rate);
    let peak = 0;
    for (let s = 0; s < n; s++) {
      d.g += Math.max(-step, Math.min(step, target - d.g));
      this.drumSeq(S, this.t + s);
      if (!this.voices.length) continue;
      let v = 0;
      for (let j = this.voices.length - 1; j >= 0; j--) {
        const voice = this.voices[j];
        if (voice.at > this.t + s) continue;
        const x = this.voice(voice);
        if (x === null) this.voices.splice(j, 1); else v += x;
      }
      v *= vol * 0.3 * d.g;   // 0.6 before: at the default volume the drums alone peaked at −1 to +2.8 dBFS and buried the guitar
      if (Math.abs(v) > peak) peak = Math.abs(v);
      for (const o of output) o[s] += v;
    }
    d.peak = peak;
  }
  // ---- chords of a progression, played the way the Harmony page sends (its comping); without that, the bar's chord on
  // beat 1 and softer on beat 3 (in 4/4), the bass on both
  /** The section's chords, one a bar (from the Harmony page); null or [] takes them away. */
  setChords(bars) { this.sec.chords = cleanChords(bars); this.chordBeat = -1; this.cBar = null; }
  /** The hits of a bar: [tick, length, level, which, afterPush, bass]. */
  barHits(c) {
    if (this.beats === 4 && c.hits) return [...c.hits.map(h => [...h, 0]), ...(c.bassHits || []).map(h => [...h, 1])].sort((a, b) => a[0] - b[0]);
    if (this.beats !== 4) return [[0, 48, 1, 0, 0, 0], [0, 48, 1, 0, 0, 1]];
    const m = c.mid ? 1 : 0;
    return [[0, 24, 1, 0, 0, 0], [0, 24, 1, 0, 0, 1], [24, 24, 0.55, m, 0, 0], [24, 24, 0.8, m, 0, 1]];
  }
  strike(h, c, next, beatF) {
    const [, len, gain, which, , bass] = h, ch = which === 2 ? (next?.notes ? next : c) : which === 1 && c.mid ? c.mid : c;
    for (const x of this.keyVoices) if (x.bass === !!bass) x.v.release(0.05);
    const left = Math.round(len / 12 * beatF);
    if (bass) { if (ch.bass !== null) this.keyVoices.push({ v: new Voice(ch.bass, this.rate, { kind: 'bass', gain: gain }), left, bass: true }); }
    else for (const m of ch.notes) this.keyVoices.push({ v: new Voice(m, this.rate, { kind: 'keys', gain }), left, bass: false });
  }
  chordOut(output, n) {
    const S = this.sec, C = S.chords, bf = this.beatFrames(), soloOut = this.anySolo(S);
    const on = !!(C && this.chordsOn && S.len && bf && (S.drum.play || S.tracks.some(k => k.playing && k.layers.length)));
    if (!on) { if (this.keyVoices.length) for (const x of this.keyVoices) x.v.release(0.08); this.chordBeat = -1; this.cBar = null; }
    if (!on && !this.keyVoices.length) return;
    const bars = on ? Math.max(1, this.drumLoopBars(S)) : 1, barF = on ? S.len / bars : 1, beatF = barF / this.beats, sw = S.drum.swing;
    const at = t => (Math.floor(t / 12) + (t % 12 === 6 ? sw : (t % 12) / 12)) * beatF;   // a tick in frames, with the drums' swing
    for (let s = 0; s < n; s++) {
      if (on) {
        const pos = mod(this.t + s + this.outLat - S.anchor, S.len), bar = Math.floor(pos / barF), inBar = pos - bar * barF;
        const serial = Math.floor((this.t + s + this.outLat - S.anchor) / barF);   // changes every bar, a one-bar loop too
        if (serial !== this.cBar) {
          const first = this.chordBeat < 0, c = C[bar % C.length];
          this.cBar = serial; this.cHits = this.barHits(c); this.cNext = 0; this.chordBeat = bar;
          if (first) {                                   // starting mid-bar: what sounds now, at once
            let k = 0; while (k < this.cHits.length && at(this.cHits[k][0]) <= inBar) k++;
            const keys = this.cHits.slice(0, k).filter(h => !h[5]).pop(), bass = this.cHits.slice(0, k).filter(h => h[5]).pop();
            for (const h of [keys, bass]) if (h) this.strike(h, c, C[(bar + 1) % C.length], beatF);
            this.cNext = k;
          }
        }
        while (this.cNext < this.cHits.length && at(this.cHits[this.cNext][0]) <= inBar) {
          const h = this.cHits[this.cNext++];
          if (h[4]) continue;                            // held over from the anticipation at the end of the bar before
          this.strike(h, C[bar % C.length], C[(bar + 1) % C.length], beatF);
        }
      }
      let v = 0;
      for (let j = this.keyVoices.length - 1; j >= 0; j--) {
        const x = this.keyVoices[j];
        if (x.left > 0 && --x.left === 0) x.v.release(0.05);
        const y = x.v.next(); if (y === null) this.keyVoices.splice(j, 1); else v += y;
      }
      v *= this.chordGain * (soloOut ? 0 : 1);
      for (const o of output) o[s] += v;
    }
  }
  /** A peak over LIMIT turns the whole output down at once, so it never clips; the level comes back over 120 ms. */
  limit(output, n) {
    const rel = 1 - Math.exp(-1 / (LIMIT_RELEASE_S * this.rate));
    let g = this.limGain;
    for (let s = 0; s < n; s++) {
      let peak = 0; for (const o of output) { const a = Math.abs(o[s]); if (a > peak) peak = a; }
      g = Math.min(peak > LIMIT ? LIMIT / peak : 1, g + (1 - g) * rel);
      if (g < 1) for (const o of output) o[s] *= g;
    }
    this.limGain = g;
  }
  /** Count-in and metronome clicks, added to the output (beat 1 higher). Each click is timed to be heard on the beat. */
  clickTick(output, n) {
    const bf = this.beatFrames(), f = this.first;
    if (bf) for (let s = 0; s < n; s++) {
      const t = this.t + s; let k = -1;
      if (f && f.countBeats && t >= f.clickFrom && t < f.clickFrom + f.countBeats * bf) { if ((t - f.clickFrom) % bf === 0) k = ((t - f.clickFrom) / bf) % this.beats; }
      else if (this.metro && f && t + this.outLat >= f.start) { const p = t + this.outLat - f.start; if (p % bf === 0) k = (p / bf) % this.beats; }
      else if (this.metro && !f && this.len && this.anyPlaying()) { const p = mod(t + this.outLat - this.anchor, this.len); if (p % bf === 0) k = (p / bf) % this.beats; }
      if (k >= 0) this.clicks.push({ at: t, f: k === 0 ? 1760 : 1175 });
    }
    if (!this.clicks.length) return;
    const L = Math.round(0.03 * this.rate), tau = 0.006 * this.rate;
    for (const c of this.clicks) {
      for (let s = Math.max(0, c.at - this.t); s < n; s++) {
        const j = this.t + s - c.at; if (j >= L) break;
        const v = this.clickGain * Math.sin(2 * Math.PI * c.f * j / this.rate) * Math.exp(-j / tau);
        for (const o of output) o[s] += v;
      }
    }
    this.clicks = this.clicks.filter(c => this.t + n - c.at < L);
  }
}

// ---- footswitch gestures for the looper, decided on the page: the press acts at once (no wait for a double press);
// a second press within 0.4 s or a 2-second hold first takes back what the press did, then does its own action.
export const DOUBLE_MS = 400, HOLD_MS = 2000;
export class FootGestures {
  /** actions: { press(sw) -> undo function or null, double(sw), hold(sw) }; now() in ms. */
  constructor(actions, now = () => Date.now()) { this.actions = actions; this.now = now; this.last = []; }
  press(sw) {
    const t = this.now(), prev = this.last[sw];
    if (prev && !prev.used && t - prev.t <= DOUBLE_MS) {
      prev.used = true; prev.down = true; prev.undo?.(); this.actions.double(sw); return 'double';
    }
    this.last[sw] = { t, down: true, used: false, undo: this.actions.press(sw) };
    return 'press';
  }
  release(sw) { const p = this.last[sw]; if (p) p.down = false; }
  tick() {
    const t = this.now();
    this.last.forEach((p, sw) => {
      if (p && p.down && !p.used && t - p.t >= HOLD_MS) { p.used = true; p.undo?.(); this.actions.hold(sw); }
    });
  }
}

// ---- the looper's footswitch map, on the engine's own clock.
// Loop mode:
//   A  press: record -> overdub -> play      double: stop the track       hold: undo (stopped: clear the track)
//   B  press: previous track                 double: stop all / play all  hold: redo
//   C  press: next track                     double: reverse the track    hold: clear the track
//   D  press: tap tempo (no loop yet) / mute  double: next section       hold: drum mode
// Drum mode: A, B and C play three drums at once (and write them on the pattern); D press: the next three drums,
// double: clear the pattern, hold: back to Loop mode.
export const FOOT_MAP = [
  ['Record / overdub / play', 'Stop the track', 'Undo (stopped: clear the track)'],
  ['Previous track', 'Stop all / play all', 'Redo'],
  ['Next track', 'Reverse the track', 'Clear the track'],
  ['Tap tempo (before the first loop), then mute the track', 'Next section (at the end of the loop)', 'Drum mode'],
];
/** FOOT_MAP as the looper stands now (s: the worklet's state), for the controller drawn on the Looper page. The gestures
 * whose action depends on the moment (A's press and hold, B's double press, D before and after the first loop) say what
 * a press does now; the others keep FOOT_MAP's words. Kept here so a gesture change edits one file. */
export function footMapNow(s) {
  const k = s?.tracks?.[s.sel ?? 0], st = k?.state || 'empty', loopYet = !!s?.len;
  const playing = !!s?.tracks?.some(t => t.state === 'play' || t.state === 'dub');
  const m = FOOT_MAP.map(row => row.slice());
  m[0][0] = { empty: 'Record', count: 'Cancel the count-in', arm: 'Cancel', rec: 'Close the loop and play', dub: 'Stop overdubbing', play: 'Overdub', stop: 'Play' }[st] || 'Record';
  m[0][2] = st === 'stop' || st === 'empty' ? 'Clear the track' : 'Undo';
  m[1][1] = playing ? 'Stop all' : 'Play all';
  m[3][0] = loopYet ? (k?.muted ? 'Unmute the track' : 'Mute the track') : 'Tap tempo';
  m[3][1] = loopYet ? 'Next section' : 'Tap tempo';
  return m;
}
export const DRUM_MAP = [
  ['First drum of the set', '', ''],
  ['Second drum of the set', '', ''],
  ['Third drum of the set', '', ''],
  ['Next set of drums', 'Clear the pattern', 'Back to Loop mode'],
];
export class LoopController {
  constructor(engine, onevent = () => {}) {
    this.e = engine; this.sel = 0; this.onevent = onevent; this.drum = false; this.page = 0;
    const e = engine, sel = () => this.sel, n = engine.tracks.length;
    this.gestures = new FootGestures({
      press: sw => {
        const i = sel();
        if (this.drum) { if (sw === 3) { const p = this.page; this.page = (p + 1) % DRUM_PAGES.length; return () => { this.page = p; }; } return null; }
        if (sw === 0) {
          const before = e.trackState(i); e.record(i); const after = e.trackState(i);
          if (before === 'stop' && after === 'play') return () => e.stop(i);
          if (['rec', 'dub', 'count', 'arm'].includes(after) && before !== after) return () => e.undo(i);
          return null;
        }
        if (sw === 1) { this.sel = (i + n - 1) % n; return () => { this.sel = i; }; }
        if (sw === 2) { this.sel = (i + 1) % n; return () => { this.sel = i; }; }
        if (sw === 3) {
          if (!e.len && !e.first) { e.tap(); this.onevent('bpm'); return null; }   // no loop yet: tap the tempo
          e.mute(i); return () => e.mute(i);
        }
        return null;
      },
      double: sw => {
        const i = sel(); e.diagLog({ gesture: 'double', sw });
        if (this.drum) { if (sw === 3) e.drumClear(); return; }
        if (sw === 0) e.stop(i);
        if (sw === 1) { if (e.anyPlaying()) e.stopAll(); else e.playAll(); }
        if (sw === 2) e.reverse(i);
        if (sw === 3 && !e.len && !e.first) { e.tap(); this.onevent('bpm'); return; }   // fast taps are taps, not a double
        if (sw === 3) e.section((e.cur + 1) % e.sections.length);
      },
      hold: sw => {
        const i = sel(), s = e.trackState(i); e.diagLog({ gesture: 'hold', sw });
        if (sw === 3) { this.drum = !this.drum; if (this.drum) e.drumStart(); this.onevent('drum'); return; }
        if (this.drum) return;
        if (sw === 0) { if (s === 'stop' || s === 'empty') e.clear(i); else e.undo(i); }
        if (sw === 1) e.redo(i);
        if (sw === 2) e.clear(i);
      },
    }, () => engine.t / engine.rate * 1000);
  }
  /** In drum mode A, B and C are drums: they sound at once, with no double press or hold to wait for. */
  press(sw) { if (this.drum && sw < 3) { this.e.drumHit(DRUM_PAGES[this.page][sw]); return 'hit'; } return this.gestures.press(sw); }
  release(sw) { if (!(this.drum && sw < 3)) this.gestures.release(sw); }
  tick() { this.gestures.tick(); }
}
