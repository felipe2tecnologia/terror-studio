// Timing practice for the Study page: each hit (a drum pad over MIDI, or a guitar note heard on the GP-5's USB audio)
// against the nearest click of a grid (quarters, eighths, triplets or sixteenths), in milliseconds early (negative)
// or late (positive); the tendency (mean), the steadiness (spread) and a score, per drum and in all; and a detector of
// note attacks for the guitar, light enough for an AudioWorklet (web/onset_worklet.js).
// Plain functions and classes, no DOM: tests/js/study.mjs checks them.

/** Notes per beat. */
export const SUBDIVS = { '1/4': 1, '1/8': 2, '1/8T': 3, '1/16': 4 };
/** General MIDI drums: the note of a pad -> the piece it is (electronic kits such as the Tama/Mapex TDX send these). */
const GM = { kick: [35, 36], snare: [37, 38, 39, 40], hihat: [22, 26, 42, 44, 46], tom: [41, 43, 45, 47, 48, 50], cymbal: [49, 52, 55, 57, 51, 53, 59] };
export const PIECES = ['kick', 'snare', 'hihat', 'tom', 'cymbal', 'other', 'guitar'];
export function pieceOf(note) { for (const [p, list] of Object.entries(GM)) if (list.includes(note)) return p; return 'other'; }

/** The grid point nearest to time t (all in ms): { idx (from 0 at start), err (t minus that point) }. */
export function nearestGrid(t, start, period) {
  const idx = Math.round((t - start) / period);
  return { idx, err: t - (start + idx * period) };
}
/** One hit's verdict: 'on' within ±tol ms, else 'early' or 'late'. */
export const verdict = (err, tol = 10) => (Math.abs(err) <= tol ? 'on' : err < 0 ? 'early' : 'late');

/**
 * Errors (ms) summed up: { n, mean (tendency: − rushes, + drags), sd (spread), abs (mean distance), in10, in20 (share
 * within ±10 and ±20 ms), score 0..100 (100 = every hit dead on; a hit 40 ms off or more counts 0) }.
 */
export function stats(errs) {
  const n = errs.length;
  if (!n) return { n: 0, mean: 0, sd: 0, abs: 0, in10: 0, in20: 0, score: 0 };
  const mean = errs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(errs.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const abs = errs.reduce((a, b) => a + Math.abs(b), 0) / n;
  const within = t => errs.filter(e => Math.abs(e) <= t).length / n;
  const score = Math.round(100 * errs.reduce((a, e) => a + Math.max(0, 1 - Math.abs(e) / 40), 0) / n);
  return { n, mean, sd, abs, in10: within(10), in20: within(20), score };
}
/** The middle value (for calibration: the delay of the computer and the kit, whatever the odd wild hit). */
export function median(xs) { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

/** Hits grouped by piece: { piece: stats } for the pieces played, and 'all'. hits: [{ piece, err }]. */
export function byPiece(hits) {
  const out = { all: stats(hits.map(h => h.err)) };
  for (const p of PIECES) { const e = hits.filter(h => h.piece === p).map(h => h.err); if (e.length) out[p] = stats(e); }
  return out;
}

/** Is the click heard in this bar? 'all': always; 'gap': two bars on, two bars off (the count-in always plays). */
export const clickOn = (bar, mode) => mode !== 'gap' || bar < 0 || bar % 4 < 2;

/** Every note to play in a run, in order: { i, bar, beat (0..beats-1), k (0..sub-1, 0 = on the beat), at (in beats from the start) }. */
export function runNotes(bars, sub, beats = 4) {
  const out = [];
  for (let i = 0, n = bars * beats * sub; i < n; i++) { const b = Math.floor(i / sub); out.push({ i, bar: Math.floor(b / beats), beat: b % beats, k: i % sub, at: i / sub }); }
  return out;
}
/** Each note of a run (0..n-1) with its best hit: an array of 'on' | 'early' | 'late' | 'miss'. Hits carry idx and err (ms). */
export function noteStates(hits, n, tol = 10) {
  const best = new Array(n).fill(null);
  for (const h of hits) if (h.idx >= 0 && h.idx < n && (best[h.idx] === null || Math.abs(h.err) < Math.abs(best[h.idx]))) best[h.idx] = h.err;
  return best.map(e => (e === null ? 'miss' : verdict(e, tol)));
}

/**
 * Note attacks in a stream of samples. The signal with its low end taken off (so the pick's attack stands out) is
 * measured every millisecond as an energy in dB; an attack is a rise of `rise` dB over the lowest value of the last
 * 50 ms, above the floor, and it is placed where that rise began (2 dB over the valley), not where it was noticed.
 * Measured on the owner's guitar (black box of 08/12, 60 bpm eighths, notes ringing into each other): the first finder,
 * a fast envelope against an 80 ms average, missed 18 of 63 notes and marked the rest up to 59 ms late; this one finds
 * all 64. After an attack, a new one is accepted `holdMs` later at the soonest: a ringing note swells again 60-190 ms
 * after its attack, so the page sets this from the tempo (just under half the time between two notes, up to 200 ms).
 * process(samples, firstFrame) returns the frames where notes start.
 */
export class OnsetDetector {
  constructor(rate, { floor = 0.005, rise = 10, holdMs = 70, valleyMs = 50 } = {}) {
    this.rate = rate; this.floor = floor; this.rise = rise; this.holdMs = holdMs;
    this.hop = Math.max(1, Math.round(rate / 1000)); this.k = 1 - Math.exp(-1 / (0.003 * rate));
    this.ring = new Float32Array(Math.max(4, Math.round(valleyMs))).fill(-200); this.ri = 0;
    this.p = 0; this.prev = 0; this.n = 0; this.last = -Infinity; this.frame = 0; this.startF = 0; this.armed = true;
  }
  get hold() { return Math.round(this.holdMs / 1000 * this.rate); }
  process(buf, firstFrame = this.frame) {
    const out = [], floorDb = 20 * Math.log10(this.floor), hold = this.hold;
    for (let i = 0; i < buf.length; i++) {
      const x = buf[i], hp = x - 0.95 * this.prev; this.prev = x;
      this.p += (hp * hp - this.p) * this.k;
      if (++this.n < this.hop) continue;
      this.n = 0;
      const f = firstFrame + i, db = 10 * Math.log10(this.p + 1e-12) + 3;   // +3: the peak of a sine from its power
      let valley = Infinity; for (let j = 0; j < this.ring.length; j++) if (this.ring[j] < valley) valley = this.ring[j];
      if (db <= valley + 2) { this.startF = f; this.armed = true; }          // still in the valley: a rise would start here
      if (this.armed && db >= valley + this.rise && db > floorDb && this.startF - this.last >= hold) { this.last = this.startF; out.push(this.startF); this.armed = false; }
      this.ring[this.ri] = db; this.ri = (this.ri + 1) % this.ring.length;
    }
    this.frame = firstFrame + buf.length;
    return out;
  }
}
