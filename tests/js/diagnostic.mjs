// "Send a diagnostic" (web/diagnostic.js): the MIDI log read from a pedal answering 7E 22 as the firmware does
// (slot_editor.h), page by page; MIDI in words; a part that fails does not stop the rest.
import assert from 'node:assert/strict';
globalThis.location = { origin: 'http://localhost:8095', hash: '#about' };
globalThis.document = { documentElement: { lang: 'pt-BR', dataset: { skin: 'terror' } } };
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'test', requestMIDIAccess: () => {} }, configurable: true });
globalThis.addEventListener = () => {};
const { collect, midiText } = await import('../../web/diagnostic.js?v=1.10.0');

assert.equal(midiText([0x0c, 0xc0, 0, 0]), 'PC 0 ch1 (preset 01)');
assert.equal(midiText([0x0b, 0xbf, 28, 1]), 'CC 28 = 1 ch16');
assert.equal(midiText([0x1b, 0xb3, 7, 100]), 'CC 7 = 100 ch4 (cable 1)');
assert.equal(midiText([0x09, 0x90, 60, 100]), 'note on C4 100 ch1');

// A pedal with 20 messages in its log, as 7E 22 i answers (header 15 bytes, then 8 bytes a message, 8 at most).
const log = Array.from({ length: 20 }, (_, i) => ({ ms: 1000 + i, self: i === 5, p: i === 3 ? [0x0c, 0xc0, 0, 0] : [0x0b, 0xbf, 16 + (i % 12), i] }));
const le = x => [x & 255, (x >>> 8) & 255, (x >>> 16) & 255, (x >>> 24) & 255];
const pedal = { asked: [], async ask(q) {
  this.asked.push(Array.from(q));
  if (q[1] === 0x1e) return new Uint8Array([0x7e, 0x1e, 1, ...new TextEncoder().encode('FROST_FW:0.1.1'), 0]);
  if (q[1] === 0x1c) return new Uint8Array([0x7e, 0x1c, 1, 0, 255, 0, 0, 0, 100, 1]);
  if (q[1] === 0x18) throw new Error('timeout');
  if (q[1] === 0x22) {
    const first = q[2], n = Math.max(0, Math.min(8, log.length - first)), r = [0x7e, 0x22, 1, ...le(log.length), ...le(7), log.length, first, n, 0];
    for (const e of log.slice(first, first + n)) r.push(...le((e.ms | (e.self ? 0x80000000 : 0)) >>> 0), ...e.p);
    return new Uint8Array(r);
  }
  if (q[1] === 0x21) return new Uint8Array([0x7e, 0x21, 1, 0]);
  return null;
} };
const rep = await collect({ pedal: () => pedal, mode: () => 'frost', controller: () => ({ found: true }), looper: () => ({ mode: 'effects' }) }, 'every press goes back to preset 01');
assert.equal(rep.format, 'terror-diagnostic'); assert.equal(rep.note, 'every press goes back to preset 01');
assert.equal(rep.pedal.firmware, 'FROST_FW:0.1.1'); assert.deepEqual(rep.pedal.status, { preset: 1, pending: null, busy: false, error: 0, bypass: false, volume: 100, ready: true });
assert.deepEqual(rep.pedal.chain, { error: 'timeout' }, 'a part that fails is noted');
assert.equal(rep.pedal.midi.total, 20); assert.equal(rep.pedal.midi.clock, 7); assert.equal(rep.pedal.midi.entries.length, 20);
assert.equal(rep.pedal.midi.entries[3].text, 'PC 0 ch1 (preset 01)'); assert.equal(rep.pedal.midi.entries[5].self, true); assert.equal(rep.pedal.midi.entries[19].ms, 1019);
assert.deepEqual(pedal.asked.filter(q => q[1] === 0x22).map(q => q[2]), [0, 8, 16], 'read 8 at a time');
assert.deepEqual(pedal.asked.find(q => q[1] === 0x21), [0x7e, 0x21], 'media status: only the 2-byte read');
assert.equal(rep.site.version, '1.10.0'); assert.deepEqual(rep.controller, { found: true });
// An older firmware without the log: said so, the rest still comes.
const old = { async ask(q) { return q[1] === 0x22 ? new Uint8Array([0x7e, 0x22, 0]) : null; } };
const r2 = await collect({ pedal: () => old, mode: () => 'frost' });
assert.match(r2.pedal.midi.unsupported, /no MIDI log/);
console.log('Diagnostic: MIDI log read page by page as the firmware answers it, MIDI in words, failing parts noted.');
