// The response of the Editor's EQ-type blocks, from the same filters the DSP runs, for the curve drawn over the
// spectrum and its draggable points: EQ-7 (effects/dynamics: Regalia-Mitra sections over a lattice allpass), CALIEQ
// (effects/cali_eq, the same sections), EQ (effects/eq: a one-pole split at about 250 Hz and 2.5 kHz) and HPF/LPF
// (effects/highpass, effects/lowpass: a TPT state-variable filter, 12 or 24 dB). At 44.1 kHz, as the DSP.
// tests/js/eq_curve.mjs checks every curve against those loops run sample by sample.

export const FS = 44100;
const GE7 = { f: [100, 200, 400, 800, 1600, 3200, 6400], k: [[-0.999898505, 0.989975845], [-0.999594040, 0.980051172], [-0.998376490, 0.960492438],
  [-0.993511231, 0.922485230], [-0.974129133, 0.850529951], [-0.897855135, 0.720276504], [-0.612287686, 0.499205866]] };
const CALI = { f: [80, 240, 750, 2200, 6600], k: [[-0.999935043, 0.986788932], [-0.999415435, 0.960879042], [-0.994296233, 0.882497131],
  [-0.951276412, 0.687873287], [-0.589512890, 0.241355240]] };
const EQ3_LOW = 0.034994, EQ3_HIGH = 0.29966;
/** Where the three-band EQ's points sit: the middle (on the log scale) of each band of its split. */
const EQ3_AT = [70, 790, 7000];

/** The EQ-type blocks, by effect type (web/effects.json). bands: raw is the slider's raw range, in tenths of a dB. */
export const EQ_TYPES = {
  31: { name: 'EQ-7', bands: GE7, raw: [-150, 150], step: 5 },
  59: { name: 'CALIEQ', bands: CALI, raw: [-120, 120], step: 5 },
  2: { name: 'EQ', three: true },
  37: { name: 'HPF', pass: 'high', fstep: 10 },
  38: { name: 'LPF', pass: 'low', fstep: 100 },
};
export const isEq = type => Object.prototype.hasOwnProperty.call(EQ_TYPES, type);
const dbOf = g => 20 * Math.log10(Math.max(g, 1e-9));
const gainOf = db => Math.pow(10, db / 20);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** |H| of one band at w (radians a sample): H = (1+K)/2 + (1-K)/2 * A, A = (k2 + b z^-1 + z^-2) / (1 + b z^-1 + k2 z^-2),
 *  b = k1 (1 + k2): the allpass of the DSP's lattice loop. */
function band(w, k1, k2, K) {
  const b = k1 * (1 + k2), c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const nr = k2 + b * c1 + c2, ni = -(b * s1 + s2), dr = 1 + b * c1 + k2 * c2, di = -(b * s1 + k2 * s2), den = dr * dr + di * di;
  const ar = (nr * dr + ni * di) / den, ai = (ni * dr - nr * di) / den;
  return Math.hypot(0.5 * (1 + K) + 0.5 * (1 - K) * ar, 0.5 * (1 - K) * ai);
}
/** One pole y += a (x - y) at w, as a complex number [re, im]. */
function onePole(w, a) { const r = 1 - (1 - a) * Math.cos(w), i = (1 - a) * Math.sin(w), d = r * r + i * i; return [a * r / d, -a * i / d]; }

/** The block's gain in dB at f Hz, from its raw values (as the knobs hold them). */
export function responseDb(type, values, f) {
  const t = EQ_TYPES[type], w = 2 * Math.PI * f / FS, v = i => Number(values[i] ?? 0);
  if (!t) return 0;
  if (t.bands) {
    let g = gainOf(v(t.bands.f.length) / 10);                         // LEVEL
    t.bands.k.forEach(([k1, k2], i) => { g *= band(w, k1, k2, gainOf(v(i) / 10)); });
    return dbOf(g);
  }
  if (t.three) {
    const [lr, li] = onePole(w, EQ3_LOW), [hr, hi] = onePole(w, EQ3_HIGH), g = [0, 1, 2].map(i => v(i) / 50);
    return dbOf(Math.hypot(g[0] * lr + g[1] * (hr - lr) + g[2] * (1 - hr), g[0] * li + g[1] * (hi - li) - g[2] * hi));
  }
  // The TPT state-variable filter is the bilinear transform of the analog one at g = tan(pi fc / fs): its magnitude
  // is the analog one at the warped frequency.
  const fc = clamp(v(0), 20, 18000), q = clamp(v(1) / 100, 0.5, 2), n = v(2) > 0.5 ? 2 : 1;
  const W = Math.tan(Math.PI * Math.min(f, FS / 2 - 1) / FS) / Math.tan(Math.PI * fc / FS), den = Math.hypot(1 - W * W, W / q);
  return n * dbOf(t.pass === 'high' ? W * W / den : 1 / den);
}

/** The points to drag: where each sits (f Hz, dB on the EQ's own scale) and a name for the screen reader. */
export function handlesOf(type, values) {
  const t = EQ_TYPES[type], v = i => Number(values[i] ?? 0);
  if (!t) return [];
  if (t.bands) return t.bands.f.map((f, i) => ({ f, db: v(i) / 10, label: `${f >= 1000 ? f / 1000 + 'k' : f} Hz` }));
  if (t.three) return EQ3_AT.map((f, i) => ({ f, db: Math.max(-24, dbOf(v(i) / 50)), label: ['BASS', 'MID', 'TREBLE'][i] }));
  const fc = clamp(v(0), 20, 18000), n = v(2) > 0.5 ? 2 : 1;
  return [{ f: fc, db: n * dbOf(clamp(v(1) / 100, 0.5, 2)), label: 'FREQ / Q' }];
}

/** The raw values after point i is dragged to (f Hz, dB): only that point's own controls change, snapped to the knobs'
 *  steps and ranges. Graphic bands and the three-band EQ move up and down; HPF/LPF move along (FREQ) and up and down
 *  (Q: the peak at the corner). */
export function moveHandle(type, values, i, f, db) {
  const t = EQ_TYPES[type], out = values.map(Number);
  if (!t) return out;
  if (t.bands) out[i] = clamp(Math.round(db * 10 / t.step) * t.step, t.raw[0], t.raw[1]);
  else if (t.three) out[i] = clamp(Math.round(50 * gainOf(Math.min(db, 6.03))), 0, 100);
  else {
    const n = out[2] > 0.5 ? 2 : 1;
    out[0] = clamp(Math.round(f / t.fstep) * t.fstep, 20, 18000);
    out[1] = clamp(Math.round(100 * gainOf(db / n)), 50, 200);
  }
  return out;
}
