// The site's own instrument: a soft electric-piano voice and a bass voice, built sample by sample from a few sine
// partials, so the same sound plays in the Looper's AudioWorklet (under the drums, the chords of a progression from the
// Harmony page), on the Harmony page (a chord or a progression heard) and in the ear training of the Study page.
// Plain functions and classes, no Web Audio: tests/js/study.mjs checks them.

const mod = (n, m) => ((n % m) + m) % m;
export const hz = midi => 440 * 2 ** ((midi - 69) / 12);
/** Half steps added to every note made here, for a device that plays the sound at another speed (audio_speed.js). */
let tuning = 0;
export const retune = by => { tuning = Number.isFinite(by) ? by : 0; };
export const tunedBy = () => tuning;
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
/** "C4", "F#3": a MIDI note's name with its octave (middle C is C4). */
export const midiName = m => `${NAMES[mod(m, 12)]}${Math.floor(m / 12) - 1}`;
/** The same, spelled as the chord spells it (tones: [{ pc, name }]): the 7th of A7M is G#4, not Ab4. */
export function chordNoteName(m, tones) {
  const name = tones.find(t => mod(t.pc, 12) === mod(m, 12))?.name; if (!name) return midiName(m);
  let acc = 0; for (const c of name.slice(1)) acc += c === '#' ? 1 : c === 'b' ? -1 : 0;   // B#3 is the key of C4, Cb4 that of B3
  return `${name}${Math.floor((m - acc) / 12) - 1}`;
}

// Each voice: partials as [ratio to the fundamental, level, how long it lasts against the voice's decay].
const KINDS = {
  keys: { partials: [[1, 1, 1], [2, 0.32, 0.5], [3, 0.1, 0.28], [4, 0.05, 0.16], [7, 0.025, 0.05]], attack: 0.004, decay: 1.9, gain: 0.2 },
  bass: { partials: [[1, 1, 1], [2, 0.5, 0.55], [3, 0.16, 0.3]], attack: 0.006, decay: 1.2, gain: 0.42 },
  // the melody over the chords (Harmony's phrases): brighter and longer, so it stands out from the piano
  lead: { partials: [[1, 1, 1], [2, 0.5, 0.9], [3, 0.32, 0.8], [4, 0.14, 0.6], [5, 0.08, 0.5]], attack: 0.01, decay: 3.2, gain: 0.26 },
};
export const VOICE_KINDS = Object.keys(KINDS);

/** One note: next() gives its samples one by one and null once it has died away or been released. */
export class Voice {
  constructor(midi, rate, { kind = 'keys', gain = 1 } = {}) {
    const k = KINDS[kind] || KINDS.keys, f0 = hz(midi + tuning);
    this.rate = rate; this.n = 0; this.rel = -1; this.relLen = 1;
    this.attack = Math.max(1, Math.round(k.attack * rate));
    // Higher notes die away sooner, as on a real piano; partials past 5 kHz are left out (no harsh top).
    const decay = k.decay * Math.min(1.4, Math.max(0.45, 220 / f0) ** 0.35);
    this.parts = k.partials.filter(([r]) => f0 * r < 5000).map(([r, a, d]) => ({ inc: 2 * Math.PI * f0 * r / rate, a, k: Math.exp(-1 / (decay * d * rate)), env: a, ph: 0 }));
    this.gain = k.gain * gain; this.end = Math.round(decay * 4 * rate);
  }
  /** Let go: a short fade (60 ms), so a new chord does not click against the old one. */
  release(seconds = 0.06) { if (this.rel < 0) { this.rel = this.n; this.relLen = Math.max(1, Math.round(seconds * this.rate)); } }
  next() {
    const n = this.n++;
    if (n >= this.end) return null;
    let env = n < this.attack ? n / this.attack : 1;
    if (this.rel >= 0) { const k = (n - this.rel) / this.relLen; if (k >= 1) return null; env *= 1 - k; }
    let s = 0;
    for (const p of this.parts) { s += p.env * Math.sin(p.ph); p.ph += p.inc; if (p.ph > 6.283185307179586) p.ph -= 6.283185307179586; p.env *= p.k; }
    return s * env * this.gain;
  }
}

/**
 * Notes to play for a chord: the chord tones (pitch classes, root first) in close position around middle C, and the
 * bass (its root, or the inversion's bass note) an octave and more below. With `prev` (the notes of the chord before),
 * the position nearest to it is chosen, so the hand moves little from chord to chord, as a pianist plays it.
 * Returns { notes: ascending MIDI numbers, bass: MIDI number }.
 */
export function voicing(pcs, bassPc = pcs[0], prev = null) {
  const set = [...new Set(pcs.map(p => mod(p, 12)))];
  const centre = prev?.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 62;
  let best = null;
  for (let r = 0; r < set.length; r++) {
    const order = [...set.slice(r), ...set.slice(0, r)], notes = [];
    for (const pc of order) {
      let m = notes.length ? notes[notes.length - 1] + mod(pc - notes[notes.length - 1], 12) : 52 + mod(pc - 52, 12);
      if (notes.length && m === notes[notes.length - 1]) m += 12;
      notes.push(m);
    }
    for (const shift of [-12, 0, 12]) {
      const n = notes.map(x => x + shift);
      if (n[0] < 50 || n[n.length - 1] > 79) continue;
      const mid = n.reduce((a, b) => a + b, 0) / n.length;
      const cost = Math.abs(mid - centre) + 0.5 * Math.abs(mid - 62) + 0.05 * (n[n.length - 1] - n[0]);
      if (!best || cost < best.cost) best = { notes: n, cost };
    }
  }
  return { notes: best ? best.notes : set.map(pc => 60 + pc), bass: 36 + mod(bassPc - 36, 12) };
}

/** The notes of each chord of a progression (chords with tones, root and maybe bass, as harmony.js makes them), each
 *  position the nearest to the one before. */
export function voicings(chords) { let prev = null; return chords.map(c => { const v = voicing(c.tones.map(t => t.pc), (c.bass || c.root).pc, prev); prev = v.notes; return v; }); }

/**
 * Notes rendered into one buffer of samples: events [{ at (seconds), midi, dur (seconds held), kind, gain }]. Used by
 * the page for short things (a chord, an interval, a cadence); the Looper plays its voices live instead.
 */
export function render(events, rate, seconds) {
  const out = new Float32Array(Math.max(1, Math.round(seconds * rate)));
  for (const ev of events) {
    const v = new Voice(ev.midi, rate, { kind: ev.kind, gain: ev.gain ?? 1 }), start = Math.round(ev.at * rate), stop = ev.dur != null ? start + Math.round(ev.dur * rate) : Infinity;
    for (let i = start; i < out.length; i++) {
      if (i === stop) v.release(0.12);
      const x = v.next(); if (x === null) break;
      out[i] += x;
    }
  }
  let peak = 0; for (const x of out) if (Math.abs(x) > peak) peak = Math.abs(x);
  if (peak > 0.9) { const g = 0.9 / peak; for (let i = 0; i < out.length; i++) out[i] *= g; }
  return out;
}

/** The notes of a chord as events: a light strum upwards (15 ms a string) over the bass. */
export function chordEvents(v, at = 0, dur = 1.6, gain = 1) {
  return [{ at, midi: v.bass, dur, kind: 'bass', gain: 0.8 * gain }, ...v.notes.map((m, i) => ({ at: at + 0.015 * i, midi: m, dur, kind: 'keys', gain }))];
}
