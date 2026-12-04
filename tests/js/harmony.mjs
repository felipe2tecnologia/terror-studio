// The Harmony page's theory (web/harmony.js): the fields in the 12 keys, chord names and degree labels in Brazilian
// notation, the progressions, the scale for each chord and the notes on the neck.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELDS, keyName, scaleOf, chordOf, fieldChords, PROGRESSIONS, progressionChords, progressionLabel, neck, DEGREE_COLORS } from '../../web/harmony.js';

const names = list => list.map(x => x.name);
const pcs = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = name => (pcs[name[0]] + [...name.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : -1), 0) + 12) % 12;

// Every key of both fields: seven letters, each once, the right pitches, never a double sharp or flat in the scale.
for (const field of ['major', 'minor']) for (let t = 0; t < 12; t++) {
  const s = scaleOf(t, field), key = keyName(t, field);
  assert.equal(new Set(s.map(n => n.name[0])).size, 7, `${key} ${field}: one note per letter`);
  assert.deepEqual(s.map(n => n.pc), FIELDS[field].steps.map(x => (t + x) % 12), `${key} ${field}`);
  for (const n of s) { assert.equal(pcOf(n.name), n.pc, n.name); assert.ok(!/##|bb/.test(n.name), `${key} ${field}: ${n.name}`); }
  // The same qualities in every key.
  assert.deepEqual(fieldChords(t, field).map(c => c.quality), fieldChords(0, field).map(c => c.quality), `${key} ${field}`);
  assert.deepEqual(fieldChords(t, field, false).map(c => c.label), fieldChords(0, field, false).map(c => c.label), `${key} ${field}`);
}
assert.deepEqual(names(scaleOf(6, 'major')), ['F#', 'G#', 'A#', 'B', 'C#', 'D#', 'E#']);
assert.deepEqual(names(scaleOf(1, 'major')), ['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
assert.deepEqual(names(scaleOf(3, 'minor')), ['Eb', 'F', 'Gb', 'Ab', 'Bb', 'Cb', 'Db']);
assert.deepEqual(names(scaleOf(8, 'minor')), ['G#', 'A#', 'B', 'C#', 'D#', 'E', 'F#']);

// C major and A minor, tetrads and triads, with the degree labels used in Brazil.
assert.deepEqual(names(fieldChords(0, 'major')), ['C7M', 'Dm7', 'Em7', 'F7M', 'G7', 'Am7', 'Bm7(b5)']);
assert.deepEqual(fieldChords(0, 'major').map(c => c.label), ['I7M', 'IIm7', 'IIIm7', 'IV7M', 'V7', 'VIm7', 'VIIm7(b5)']);
assert.deepEqual(names(fieldChords(0, 'major', false)), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
assert.deepEqual(fieldChords(0, 'major', false).map(c => c.label), ['I', 'IIm', 'IIIm', 'IV', 'V', 'VIm', 'VII°']);
assert.deepEqual(fieldChords(0, 'major').map(c => c.func), ['T', 'S', 'T', 'S', 'D', 'T', 'D']);
assert.deepEqual(names(fieldChords(9, 'minor')), ['Am7', 'Bm7(b5)', 'C7M', 'Dm7', 'Em7', 'F7M', 'G7']);
assert.deepEqual(fieldChords(9, 'minor').map(c => c.label), ['Im7', 'IIm7(b5)', 'bIII7M', 'IVm7', 'Vm7', 'bVI7M', 'bVII7']);
assert.deepEqual(fieldChords(9, 'minor', false).map(c => c.label), ['Im', 'II°', 'bIII', 'IVm', 'Vm', 'bVI', 'bVII']);
assert.deepEqual(names(fieldChords(6, 'major')), ['F#7M', 'G#m7', 'A#m7', 'B7M', 'C#7', 'D#m7', 'E#m7(b5)']);
assert.deepEqual(fieldChords(0, 'major').map(c => c.color), DEGREE_COLORS);

// The scale of each chord of the field is its mode; the tones and the tensions are named from the root.
assert.deepEqual(fieldChords(0, 'major').map(c => c.scale.mode), ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian']);
assert.deepEqual(fieldChords(9, 'minor').map(c => c.scale.mode), ['Aeolian', 'Locrian', 'Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian']);
const dm7 = chordOf(0, 'major', { d: 1 });
assert.deepEqual(names(dm7.tones), ['D', 'F', 'A', 'C']);
assert.deepEqual(dm7.tones.map(n => n.iv), ['1', 'b3', '5', 'b7']);
assert.deepEqual(dm7.scale.notes.map(n => n.iv), ['1', '9', 'b3', '11', '5', '13', 'b7']);
assert.deepEqual(chordOf(0, 'major', { d: 3 }).scale.notes.map(n => n.iv), ['1', '9', '3', '#11', '5', '13', '7']);
assert.deepEqual(chordOf(0, 'major', { d: 6 }).tones.map(n => n.iv), ['1', 'b3', 'b5', 'b7']);
assert.deepEqual(chordOf(0, 'major', { d: 2 }).scale.notes.map(n => n.iv), ['1', 'b9', 'b3', '11', '5', 'b13', 'b7']);

// Chords a progression asks for: the blues' dominants (mixolydian) and the V7 of a minor key (harmonic minor).
const blues = progressionChords(0, 'major', PROGRESSIONS.major.find(p => p.id === 'blues'));
assert.deepEqual(names(blues), ['C7', 'F7', 'C7', 'C7', 'F7', 'F7', 'C7', 'C7', 'G7', 'F7', 'C7', 'G7']);
assert.deepEqual(names(blues[1].tones), ['F', 'A', 'C', 'Eb']);
assert.equal(blues[1].scale.mode, 'Mixolydian');
assert.deepEqual(names(blues[1].scale.notes), ['F', 'G', 'A', 'Bb', 'C', 'D', 'Eb']);
assert.equal(progressionLabel(blues), 'I7–IV7–I7–IV7–I7–V7–IV7–I7–V7');
const e7 = chordOf(9, 'minor', { d: 4, q: '7' });
assert.equal(e7.name, 'E7'); assert.equal(e7.label, 'V7');
assert.deepEqual(names(e7.tones), ['E', 'G#', 'B', 'D']);
assert.equal(e7.scale.mode, 'Phrygian dominant');
assert.deepEqual(names(e7.scale.notes), ['E', 'F', 'G#', 'A', 'B', 'C', 'D']);
assert.equal(chordOf(9, 'minor', { d: 4, q: '7' }, false).name, 'E');
assert.equal(chordOf(8, 'minor', { d: 4, q: '7' }).name, 'D#7');   // G# minor: D# F## A# C#
assert.deepEqual(names(chordOf(8, 'minor', { d: 4, q: '7' }).tones), ['D#', 'F##', 'A#', 'C#']);
const andalusian = progressionChords(9, 'minor', PROGRESSIONS.minor.find(p => p.id === 'andalusian'), false);
assert.deepEqual(names(andalusian), ['Am', 'G', 'F', 'E']);
assert.equal(progressionLabel(andalusian), 'Im–bVII–bVI–V');
const iivim = progressionChords(4, 'minor', PROGRESSIONS.minor.find(p => p.id === 'iivim'));
assert.deepEqual(names(iivim), ['F#m7(b5)', 'B7', 'Em7', 'Em7']);

// Chords borrowed from the parallel minor: their own scale, labelled from the tonic.
const modal = progressionChords(0, 'major', PROGRESSIONS.major.find(p => p.id === 'modal'), false);
assert.deepEqual(names(modal), ['C', 'Bb', 'Ab', 'Bb']);
assert.equal(progressionLabel(modal), 'I–bVII–bVI–bVII');
assert.equal(modal[1].borrowed, true);
assert.deepEqual(names(modal[1].scale.notes), ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'Ab']);
// In Db the parallel minor is written as C# minor: B and A, never Cb and Bbb.
assert.deepEqual(names(progressionChords(1, 'major', PROGRESSIONS.major.find(p => p.id === 'modal'), false)), ['Db', 'B', 'A', 'B']);
assert.equal(progressionLabel(progressionChords(0, 'major', PROGRESSIONS.major[0], false)), 'I–V–VIm–IV');

// Every progression fits a loop length the looper offers, and its beat is one of the looper's ready beats.
const looper = readFileSync(new URL('../../web/looper_view.js', import.meta.url), 'utf8');
const beats = looper.slice(looper.indexOf('const BEATS'), looper.indexOf('};', looper.indexOf('const BEATS')));
for (const [field, list] of Object.entries(PROGRESSIONS)) {
  assert.equal(new Set(list.map(p => p.id)).size, list.length);
  for (const p of list) {
    assert.ok([4, 8, 12, 16].includes(p.bars.length), `${field} ${p.id}: ${p.bars.length} bars`);
    assert.ok(new RegExp(`['\\s]${p.beat}'?:`).test(beats), `${field} ${p.id}: beat ${p.beat}`);
    for (let t = 0; t < 12; t++) for (const c of progressionChords(t, field, p)) assert.ok(!/##|bb/.test(c.root.name), `${keyName(t, field)} ${field} ${p.id}: ${c.name}`);
  }
}

// The neck: C7M from the open strings to fret 15, each note once per string and fret.
const c7m = chordOf(0, 'major', { d: 0 }), spots = neck(c7m);
const at = (s, f) => spots.find(p => p.string === s && p.fret === f);
assert.deepEqual(at(0, 8), { string: 0, fret: 8, pc: 0, name: 'C', iv: '1', role: 'root' });
assert.equal(at(0, 0).iv, '3'); assert.equal(at(0, 0).role, 'chord');
assert.equal(at(5, 1).name, 'F'); assert.equal(at(5, 1).role, 'scale'); assert.equal(at(5, 1).iv, '11');
assert.equal(at(0, 2), undefined);   // F# is not in C major
for (let s = 0; s < 6; s++) { const n = spots.filter(p => p.string === s).length; assert.ok(n >= 9 && n <= 10, `string ${s}: ${n} notes`); }   // 7 in 12 frets, 2–3 more up to 15
assert.ok(spots.every(p => p.fret >= 0 && p.fret <= 15));
const triad = neck(chordOf(0, 'major', { d: 0 }, false));
assert.equal(triad.find(p => p.string === 1 && p.fret === 2).role, 'scale');   // B: the 7th is only a scale note in a triad
console.log('Harmony: 12 keys × 2 fields, chord names and labels, progressions, chord scales and the neck checked.');
