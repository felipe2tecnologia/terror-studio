// Terror: a six-slot preset saved by Terror Studio 0.1.x (ENVPITCH = effect 67, NAM STEREO = parameter 6) reaches a
// nine-slot pedal (Frost 0.2.0) with ENVPITCH as 68, STEREO as parameter 7 and NAM QUALITY at 2X, as the pedal's own
// storage upgrade does it (firmware/controller/preset_store.h, store_terror_v1). Other slots are copied unchanged.
import assert from 'node:assert/strict';
import { convertPreset, terrorSixSlot } from '../../web/store.js?v=1.14.0';
import { crc32 } from '../../web/pedal.js?v=1.14.0';

const old = new Uint8Array(264);
old.set([0x46, 0x50, 1, 0]); old.set(new TextEncoder().encode('TERROR OLD'), 4);
old[20] = 6; old.set([0, 1, 2, 3, 4, 5], 21);
const slot = (s, type, n, values) => {
  const b = 32 + 36 * s, dv = new DataView(old.buffer);
  old.set([type, 1, 0, n], b);
  values.forEach((v, i) => dv.setFloat32(b + 4 + 4 * i, v, true));
};
slot(0, 33, 7, [5, 0.5, 0.6, 0.7, 0.4, 0.3, 1]);    // NAM, STEREO on (dual AMP)
slot(1, 67, 8, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]);   // ENVPITCH
slot(2, 33, 6, [3, 0.5, 0.5, 0.5, 0.5, 0.5]);       // a Frost 0.1.x NAM: untouched
slot(3, 2, 3, [0.2, 0.4, 0.6]);
old[32 + 36 * 4] = 255; old[32 + 36 * 5] = 255;
new DataView(old.buffer).setUint16(248, 7, true); new DataView(old.buffer).setUint16(250, 0xffff, true);
new DataView(old.buffer).setUint32(260, crc32(old.subarray(0, 260)), true);

const out = convertPreset(old, 9), f = (s, p) => new DataView(out.buffer).getFloat32(32 + 36 * s + 4 + 4 * p, true);
assert.equal(out.length, 40 + 36 * 9);
assert.equal(out[32], 33); assert.equal(out[35], 8, 'NAM gets its eighth parameter');
assert.equal(f(0, 6), 0, 'QUALITY starts at 2X'); assert.equal(f(0, 7), 1, 'STEREO moved to parameter 7');
assert.equal(f(0, 0), 5); assert.ok(Math.abs(f(0, 5) - 0.3) < 1e-6);
assert.equal(out[32 + 36], 68, 'ENVPITCH is 68');
assert.ok(Math.abs(f(1, 7) - 0.8) < 1e-6);
assert.equal(out[32 + 72], 33); assert.equal(out[32 + 72 + 3], 6, 'a six-parameter NAM is left alone');
assert.equal(out[32 + 108], 2); assert.ok(Math.abs(f(3, 2) - 0.6) < 1e-6);
for (let s = 4; s < 9; s++) assert.equal(out[32 + 36 * s], 255);
// A nine-slot record is never touched again (67 is WAH there).
const nine = Uint8Array.from(out); nine[32 + 36] = 67; new DataView(nine.buffer).setUint32(nine.length - 4, crc32(nine.subarray(0, nine.length - 4)), true);
assert.deepEqual(convertPreset(nine, 9), nine);
// The fix-up itself only looks at slots 0..5.
const raw = new Uint8Array(40 + 36 * 9); raw[32 + 36 * 6] = 67; terrorSixSlot(raw); assert.equal(raw[32 + 36 * 6], 67);
console.log('Terror six-slot presets reach nine-slot Frost 0.2.0 with ENVPITCH 68 and NAM STEREO 7 (host only).');
