// The EQ curves drawn over the spectrum (web/eq_curve.js) against the DSP's own loops, run here sample by sample on
// sines (copied from effects/dynamics GE-7, effects/cali_eq, effects/eq, effects/highpass, effects/lowpass): the drawn
// curve is what the pedal does, within 0.05 dB. Then the draggable points: where they sit and what a drag writes.
import assert from 'node:assert/strict';
const { responseDb, handlesOf, moveHandle, EQ_TYPES, isEq, FS } = await import('../../web/eq_curve.js?v=1.10.0');

const GE7K = [[-0.999898505, 0.989975845], [-0.999594040, 0.980051172], [-0.998376490, 0.960492438], [-0.993511231, 0.922485230],
  [-0.974129133, 0.850529951], [-0.897855135, 0.720276504], [-0.612287686, 0.499205866]];
const CALIK = [[-0.999935043, 0.986788932], [-0.999415435, 0.960879042], [-0.994296233, 0.882497131], [-0.951276412, 0.687873287], [-0.589512890, 0.241355240]];
const g = db => Math.pow(10, db / 20);
// The DSP loops, one sample at a time (state kept across calls).
function lattice(K, p) {        // GE-7 and CALIEQ: p = slider dB per band, then LEVEL
  const s = K.map(() => [0, 0]), k = p.map(g);
  return x => {
    for (let i = 0; i < K.length; i++) {
      const [k1, k2] = K[i]; const v = x - k2 * s[i][1], u = v - k1 * s[i][0], a = k2 * v + s[i][1];
      s[i][1] = k1 * u + s[i][0]; s[i][0] = u; x = 0.5 * (1 + k[i]) * x + 0.5 * (1 - k[i]) * a;
    }
    return x * k[K.length];
  };
}
function eq3(gains) { let low = 0, hl = 0; return x => { low += 0.034994 * (x - low); hl += 0.29966 * (x - hl); return low * gains[0] + (hl - low) * gains[1] + (x - hl) * gains[2]; }; }
function svf(fc, q, n, high) {
  const ph = fc / FS, c0 = Math.sin(2 * Math.PI * ph) / (1 + Math.cos(2 * Math.PI * ph)), c1 = 1 / q, c2 = 1 / (1 + c0 * (c0 + c1)), z = [0, 0, 0, 0];
  return x => {
    for (let i = 0; i < n; i++) { const o = 2 * i, v1 = (z[o] + c0 * (x - z[o + 1])) * c2, v2 = z[o + 1] + c0 * v1; z[o] = 2 * v1 - z[o]; z[o + 1] = 2 * v2 - z[o + 1]; x = high ? x - c1 * v1 - v2 : v2; }
    return x;
  };
}
/** Gain in dB of a loop at f: a sine run long enough to settle, then the RMS of the output over the input's. */
function measure(make, f) {
  const run = make(), n = Math.round(FS * 1.5), keep = Math.round(FS * 0.5); let si = 0, so = 0;
  for (let t = 0; t < n; t++) { const x = Math.sin(2 * Math.PI * f * t / FS), y = run(x); if (t >= n - keep) { si += x * x; so += y * y; } }
  return 10 * Math.log10(so / si);
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.05, `${what}: curve ${a.toFixed(3)} dB, DSP ${b.toFixed(3)} dB`);
const freqs = [60, 100, 150, 400, 800, 1200, 3200, 5000, 9000];

// EQ-7: a smile with a scoop and +3 dB LEVEL (raw values in tenths of a dB).
const ge7 = [60, 30, -45, -90, 0, 75, 120, 30];
for (const f of freqs) near(responseDb(31, ge7, f), measure(() => lattice(GE7K, ge7.map(v => v / 10)), f), `EQ-7 at ${f} Hz`);
// CALIEQ: the famous "V".
const cali = [80, 20, -100, 30, 90, -20];
for (const f of freqs) near(responseDb(59, cali, f), measure(() => lattice(CALIK, cali.map(v => v / 10)), f), `CALIEQ at ${f} Hz`);
// EQ (three bands, 50 = flat): more bass, less mid, a little more treble.
const eq = [80, 30, 60];
for (const f of freqs) near(responseDb(2, eq, f), measure(() => eq3(eq.map(v => v / 50)), f), `EQ at ${f} Hz`);
assert.ok(Math.abs(responseDb(2, [50, 50, 50], 1000)) < 1e-9, '50, 50, 50 is flat');
// HPF and LPF, 12 and 24 dB, with a resonant Q.
for (const [type, fc, qRaw, slope] of [[37, 120, 71, 0], [37, 300, 150, 1], [38, 4000, 71, 0], [38, 2500, 180, 1]])
  for (const f of freqs) near(responseDb(type, [fc, qRaw, slope], f), measure(() => svf(fc, qRaw / 100, slope ? 2 : 1, type === 37), f), `${EQ_TYPES[type].name} ${fc} Hz Q${qRaw / 100} ${slope ? 24 : 12} dB at ${f} Hz`);

// Points: graphic bands sit at their slider; a drag snaps to the knob's 0.5 dB step and stays in range.
assert.deepEqual(handlesOf(31, ge7).map(h => [h.f, h.db]), [[100, 6], [200, 3], [400, -4.5], [800, -9], [1600, 0], [3200, 7.5], [6400, 12]]);
assert.deepEqual(moveHandle(31, ge7, 3, 777, 4.26).slice(0, 8), [60, 30, -45, 45, 0, 75, 120, 30], 'only band 4 moves, to +4.5 dB');
assert.equal(moveHandle(31, ge7, 0, 100, 40)[0], 150, 'EQ-7 stops at +15 dB'); assert.equal(moveHandle(59, cali, 4, 6600, -40)[4], -120, 'CALIEQ stops at -12 dB');
// Three-band EQ: +6 dB is 100 (the most), -6 dB about 25, and nothing else moves.
assert.deepEqual(moveHandle(2, eq, 0, 70, 6.02), [100, 30, 60]); assert.equal(moveHandle(2, eq, 1, 790, -6.02)[1], 25);
assert.ok(Math.abs(handlesOf(2, [100, 50, 25])[0].db - 6.02) < 0.01 && Math.abs(handlesOf(2, [100, 50, 25])[1].db) < 1e-9);
// HPF/LPF: one point at the corner; along it moves FREQ (in the knob's steps), up and down the Q (the peak there).
const hp = handlesOf(37, [120, 141, 1]); assert.equal(hp.length, 1); assert.equal(hp[0].f, 120); assert.ok(Math.abs(hp[0].db - 2 * 20 * Math.log10(1.41)) < 1e-9);
assert.deepEqual(moveHandle(37, [120, 71, 0], 0, 253, 20 * Math.log10(1.5)), [250, 150, 0]);
assert.deepEqual(moveHandle(38, [8000, 71, 1], 0, 3333, 99), [3300, 200, 1], 'LPF FREQ in steps of 100, Q at most 2');
assert.ok(isEq(31) && isEq(2) && isEq(37) && !isEq(33) && !isEq(0));
console.log('EQ curves: EQ-7, CALIEQ, EQ, HPF and LPF (12 and 24 dB) match the DSP loops within 0.05 dB; points and drags checked');
