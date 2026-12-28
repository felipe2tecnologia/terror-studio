// The sound's speed on this device (web/audio_speed.js): two clocks in, the speed and the half steps out.
import assert from 'node:assert/strict';
import { SpeedMeter, shiftFor } from '../../web/audio_speed.js';
import { render, retune, tunedBy, hz } from '../../web/keys.js';

// A sound clock that moves in whole buffers, read every 100 ms (a little late now and then, as a page's timer is).
function run(speedAt, { ms = 20000, buffer = 0.04, seed = 7 } = {}) {
  const m = new SpeedMeter(); let r = seed, t = 0, last = 0, first = null; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let now = 0; now < ms; now += 100 + rnd() * 12) { t += (now - last) / 1000 * speedAt(now); last = now; m.add(now, Math.floor(t / buffer) * buffer); if (first === null && m.speed !== null) first = now; }
  return { speed: m.speed, first };
}
for (const seed of [3, 7, 11, 99, 1234]) {
  const right = run(() => 1, { seed }), slow = run(() => 44100 / 48000, { seed }), fast = run(() => 48000 / 44100, { seed });
  assert.equal(right.speed, 1); assert.ok(right.first < 3600, 'right: told in under four seconds');
  assert.equal(slow.speed, 44100 / 48000); assert.equal(fast.speed, 48000 / 44100);
  assert.ok(slow.first >= 7900 && slow.first < 16000, 'a correction only after the whole window, and lasting');
  assert.equal(run(() => 1.004, { seed }).speed, 1, 'two crystals never agree exactly');
  let k = seed; const busy = run(now => { k = (k * 16807) % 2147483647; return now % 2400 < 700 ? 0.7 : 1; }, { seed }); assert.ok(busy.speed === null || busy.speed === 1, `a busy tablet that loses time in bursts is not a slow one (${busy.speed})`);
}
{ const m = new SpeedMeter(); for (let i = 0; i < 40; i++) m.add(i * 100, i / 10); assert.equal(m.speed, 1); m.add(9000, 4.1); assert.equal(m.speed, null, 'after a sleep it starts again'); }
assert.equal(shiftFor(1), 0); assert.ok(Math.abs(shiftFor(44100 / 48000) - 1.467) < 0.001); assert.ok(Math.abs(shiftFor(48000 / 44100) + 1.467) < 0.001);

// The notes: with the correction, what a slow device lets out is the note asked for.
const crossings = x => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n; };
const heard = (speed, by) => { retune(by); const x = render([{ at: 0, midi: 45, dur: 2, kind: 'bass' }], 44100, 1); retune(0); return crossings(x) * speed; };
assert.equal(tunedBy(), 0); const plain = heard(1, 0); assert.ok(Math.abs(plain - hz(45)) <= 1);
assert.ok(heard(44100 / 48000, 0) < 102, 'without it: about a half step and a half low'); assert.ok(Math.abs(heard(44100 / 48000, shiftFor(44100 / 48000)) - 110) <= 1);
console.log('Audio speed: measured against the device\'s clock, a busy device told apart, and the notes corrected.');
