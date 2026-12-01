// Spectrum (web/spectrum.js), the parts that are arithmetic: the log frequency axis, the note names a guitarist reads,
// the analyser bins folded onto the plot's points (no holes at the low end), the peak hold and the peak frequency.
import assert from 'node:assert/strict';
const { xOf, fOf, yOf, noteOf, hz, toPoints, hold, follow, peakOf, pointHz, POINTS, FMIN, FMAX, DB_MIN, DB_MAX, BANDS } = await import('../../web/spectrum.js?v=1.10.0');

// Axis: 20 Hz on the left, 20 kHz on the right, a decade every third of the width; back and forth.
assert.equal(xOf(FMIN, 600), 0); assert.ok(Math.abs(xOf(FMAX, 600) - 600) < 1e-9); assert.ok(Math.abs(xOf(200, 600) - 200) < 1e-9);
for (const f of [31, 82.41, 440, 3150, 12000]) assert.ok(Math.abs(fOf(xOf(f, 777), 777) - f) < 1e-6 * f);
assert.equal(yOf(DB_MAX, 300), 0); assert.equal(yOf(DB_MIN, 300), 300); assert.equal(yOf(-500, 300), 300, 'clamped'); assert.equal(yOf(20, 300), 0);
// Notes and frequencies as shown.
assert.equal(noteOf(440), 'A4'); assert.equal(noteOf(82.41), 'E2'); assert.equal(noteOf(261.63), 'C4'); assert.equal(noteOf(329.6), 'E4'); assert.equal(noteOf(1318.5), 'E6');
assert.equal(hz(82.4), '82 Hz'); assert.equal(hz(1234), '1.2 kHz'); assert.equal(hz(12500), '13 kHz');
assert.deepEqual(BANDS.map(b => b[0]), ['Lows', 'Mids', 'Highs', 'Air']);

// Bins onto points: 48 kHz, 4096 bins (5.86 Hz each). A tone at 1 kHz lands on the point that holds 1 kHz, and the
// low points (narrower than a bin) take the bin under them instead of leaving holes.
const rate = 48000, n = 4096, binHz = rate / 2 / n, bins = new Float32Array(n).fill(-110);
const k1k = Math.round(1000 / binHz); bins[k1k] = -12; bins[k1k - 1] = bins[k1k + 1] = -30;
const pts = toPoints(bins, rate);
assert.equal(pts.length, POINTS); assert.ok(pts.every(v => v >= DB_MIN && Number.isFinite(v)), 'no holes, nothing under the floor');
const top = pts.indexOf(Math.max(...pts)); assert.ok(Math.abs(pointHz(top) - 1000) / 1000 < 0.03, `the 1 kHz point (${pointHz(top)})`);
bins[Math.round(82.41 / binHz)] = -20; const low = toPoints(bins, rate);
assert.ok(low.filter(v => v === -20).length >= 2, 'a low bin shows on every narrow point over it');

// Peak hold: up at once, down slowly.
const held = Float32Array.from([-60, -60]); hold(held, Float32Array.from([-30, -90]), 5); assert.deepEqual([...held], [-30, -65]);
// Freeze's curve: starts at the first measure (not at the floor), and follows by time, not by frames.
let avg = follow(null, Float32Array.from([-40, -60]), 0); assert.deepEqual([...avg], [-40, -60], 'starts where the guitar is');
follow(avg, Float32Array.from([-30, -60]), 0.35); assert.ok(Math.abs(avg[0] - (-40 + 10 * (1 - Math.exp(-1)))) < 1e-4);
const slow = follow(null, Float32Array.from([-40]), 0), fast = follow(null, Float32Array.from([-40]), 0);
follow(slow, Float32Array.from([-20]), 0.5); for (let i = 0; i < 30; i++) follow(fast, Float32Array.from([-20]), 0.5 / 30);
assert.ok(Math.abs(slow[0] - fast[0]) < 1e-3, 'the same after half a second at 2 or at 60 frames a second');
// The peak: between bins, from 60 Hz up, nothing when quiet.
const b2 = new Float32Array(n).fill(-110), f0 = 246.94, kk = Math.floor(f0 / binHz), frac = f0 / binHz - kk;
b2[kk] = -20 - 6 * frac; b2[kk + 1] = -20 - 6 * (1 - frac); b2[kk - 1] = -40; b2[kk + 2] = -40;
const p = peakOf(b2, rate); assert.ok(p && Math.abs(p.f - f0) < binHz / 2, `the peak frequency (${p?.f})`); assert.equal(noteOf(p.f), 'B3');
const hum = new Float32Array(n).fill(-110); hum[Math.round(50 / binHz)] = -10; hum[Math.round(500 / binHz)] = -40;
assert.ok(Math.abs(peakOf(hum, rate).f - 500) < binHz, 'mains hum under 60 Hz is not the peak');
assert.equal(peakOf(new Float32Array(n).fill(-110), rate), null, 'nothing played');
console.log('Spectrum: log axis, notes, bins onto points (no holes), peak hold and the peak between bins checked');
