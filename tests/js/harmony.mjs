// The Harmony page's theory (web/harmony.js): the fields in the 12 keys, chord names and degree labels in Brazilian
// notation, the progressions, the scale for each chord and the notes on the neck.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIELDS, keyName, scaleOf, chordOf, fieldChords, PROGRESSIONS, progressionChords, progressionLabel, neck, DEGREE_COLORS, shapes, shapeName, nearestShape, nextChords, REASONS, TUNING, tensions, variations, vary } from '../../web/harmony.js';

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

// Shapes: the usual ones are found, and every shape of every chord of every key is playable and complete.
const shapesOf = (t, field, spec, tetrad) => shapes(chordOf(t, field, spec, tetrad)).map(s => s.name);
const has = (list, ...want) => { for (const w of want) assert.ok(list.includes(w), `${w} in ${list.join(' ')}`); };
has(shapesOf(0, 'major', { d: 0 }, false), 'x32010', 'x35553', '8-10-10-9-8-8');        // C: open, A shape, E shape
has(shapesOf(9, 'minor', { d: 0 }, false), 'x02210', '577555');                          // Am
has(shapesOf(9, 'minor', { d: 0 }), 'x02010');                                           // Am7
has(shapesOf(0, 'major', { d: 4 }), '320001', '353433');                                 // G7
has(shapesOf(7, 'major', { d: 0 }, false), '320003', '355433');                          // G
has(shapesOf(2, 'major', { d: 0 }, false), 'xx0232');                                    // D
has(shapesOf(4, 'major', { d: 0 }, false), '022100');                                    // E
has(shapesOf(5, 'major', { d: 0 }, false), '133211');                                    // F
has(shapesOf(11, 'minor', { d: 0 }, false), 'x24432');                                   // Bm
assert.equal(shapeName([-1, 3, 2, 0, 1, 0]), 'x32010'); assert.equal(shapeName([8, 10, 10, 9, 8, 8]), '8-10-10-9-8-8');
for (const field of ['major', 'minor']) for (let t = 0; t < 12; t++) for (const tetrad of [false, true]) for (const c of fieldChords(t, field, tetrad)) {
  const list = shapes(c), what = `${keyName(t, field)} ${field} ${c.name}`;
  assert.ok(list.length >= 3, `${what}: ${list.length} shapes`);
  for (const s of list) {
    const on = s.frets.map((f, i) => [f, i]).filter(([f]) => f >= 0), pressed = on.filter(([f]) => f > 0).map(([f]) => f);
    assert.ok(on.length >= 4, `${what} ${s.name}: strings`);
    assert.equal((TUNING[on[0][1]] + on[0][0]) % 12, c.root.pc, `${what} ${s.name}: root in the bass`);
    assert.ok(!pressed.length || Math.max(...pressed) - Math.min(...pressed) <= 3, `${what} ${s.name}: span`);
    const got = new Set(s.notes.map(n => n.pc));
    for (const n of c.tones) assert.ok(got.has(n.pc) || n.iv === '5', `${what} ${s.name}: ${n.name}`);
    assert.ok(s.notes.every(n => c.tones.some(x => x.pc === n.pc)), `${what} ${s.name}: only chord notes`);
    assert.ok(s.frets.every(f => f >= -1 && f <= 15));
  }
  for (let i = 1; i < list.length; i++) assert.ok(list[i].pos > list[i - 1].pos, `${what}: from low to high`);
}
// Voice leading: from the C barre at the 3rd fret the hand goes to the G barre at the 3rd fret, not to the open G.
const cShapes = shapes(chordOf(0, 'major', { d: 0 }, false)), gShapes = shapes(chordOf(0, 'major', { d: 4 }, false));
assert.equal(gShapes[nearestShape(gShapes, cShapes.find(s => s.name === 'x35553').frets)].name, '355433');
assert.equal(gShapes[nearestShape(gShapes, cShapes.find(s => s.name === 'x32010').frets)].name, '320003');

// Next chords: the classic moves, each with a reason.
const next = (t, field, spec) => nextChords(t, field, spec).map(x => `${x.chord.name}${x.strong ? '*' : ''}`);
assert.deepEqual(next(0, 'major', { d: 4 }), ['C7M*', 'Am7', 'F7M']);                     // G7 → home, deceptive, rock
assert.deepEqual(next(0, 'major', { d: 1 }).slice(0, 1), ['G7*']);                       // Dm7 → G7
assert.deepEqual(next(9, 'minor', { d: 4, q: '7' }).slice(0, 1), ['Am7*']);              // E7 → Am7
assert.ok(next(9, 'minor', { d: 0 }).includes('E7*'));                                   // Am7 → E7 (the minor key's V7)
assert.deepEqual(next(0, 'major', { d: 5, from: 'minor' }).slice(0, 1), ['Bb7*']);       // Ab7M (borrowed) → Bb7
for (const field of ['major', 'minor']) for (let d = 0; d < 7; d++) for (const x of nextChords(4, field, { d })) {
  assert.ok(Object.values(REASONS).includes(x.why), x.why); assert.ok(x.chord.name);
}
// Embellishments: the tensions each scale allows, the notes to avoid, and the chords they make.
const C = (t, field, spec, tetrad = true) => chordOf(t, field, spec, tetrad);
const avoided = c => tensions(c).filter(x => x.avoid).map(x => `${x.note.name} ${x.note.iv}`);
assert.deepEqual(avoided(C(0, 'major', { d: 0 })), ['F 11']);                 // C7M: the 11 over the 3rd
assert.deepEqual(avoided(C(0, 'major', { d: 1 })), []);                       // Dm7 (Dorian): nothing
assert.deepEqual(avoided(C(0, 'major', { d: 2 })), ['F b9', 'C b13']);        // Em7 (Phrygian)
assert.deepEqual(avoided(C(0, 'major', { d: 3 })), []);                       // F7M (Lydian): the #11 is free
assert.deepEqual(avoided(C(0, 'major', { d: 4 })), ['C 11']);                 // G7
assert.deepEqual(avoided(C(0, 'major', { d: 6 })), ['C b9']);                 // Bm7(b5)
assert.deepEqual(avoided(C(9, 'minor', { d: 4, q: '7' })), ['A 11']);         // E7 of A minor keeps its b9 and b13
const colors = (...a) => variations(C(...a)).filter(x => x.kind === 'color').map(x => x.chord.name);
assert.deepEqual(colors(0, 'major', { d: 0 }), ['C(add9)', 'C6', 'C6(9)', 'Csus2', 'Csus4', 'C7M(9)']);
assert.deepEqual(colors(0, 'major', { d: 0 }, false), ['C7M', 'C(add9)', 'C6', 'C6(9)', 'Csus2', 'Csus4', 'C7M(9)']);
assert.deepEqual(colors(0, 'major', { d: 3 }), ['F(add9)', 'F6', 'F6(9)', 'Fsus2', 'F7M(9)', 'F7M(#11)']);   // no Fsus4 in Lydian
assert.deepEqual(colors(0, 'major', { d: 4 }), ['Gsus4', 'G7(9)', 'G7(13)', 'G7(9,13)', 'G7sus4']);
assert.deepEqual(colors(9, 'minor', { d: 4, q: '7' }), ['Esus4', 'E7(b9)', 'E7(b13)', 'E7(b9,b13)', 'E7sus4']);
assert.ok(colors(0, 'major', { d: 1 }).includes('Dm6') && colors(0, 'major', { d: 1 }).includes('Dm7(11)'));
assert.ok(!colors(0, 'major', { d: 5 }).includes('Am6'), 'Aeolian has a b13: no m6');
assert.ok(colors(4, 'major', { d: 0, q: '7' }).includes('E7(#9)'), 'a blues dominant has the blue #9');
assert.ok(!colors(0, 'major', { d: 4 }).some(n => n.includes('#9')), 'a plain V7 has not');
const e7s9 = variations(C(4, 'major', { d: 0, q: '7' })).find(x => x.chord.name === 'E7(#9)').chord;
assert.deepEqual(e7s9.tones.map(t => `${t.name}:${t.iv}`), ['E:1', 'G#:3', 'B:5', 'D:b7', 'G:#9']);
const c6 = variations(C(0, 'major', { d: 0 })).find(x => x.chord.name === 'C6').chord;
assert.deepEqual(c6.tones.map(t => t.iv), ['1', '3', '5', '6']); assert.equal(c6.label, 'I6');
const sus4 = variations(C(0, 'major', { d: 0 })).find(x => x.chord.name === 'Csus4').chord;
assert.deepEqual(sus4.tones.map(t => `${t.name}:${t.iv}`), ['C:1', 'F:4', 'G:5']);
// Inversions: the 3rd, 5th and (a tetrad) 7th in the bass, and shapes with that note lowest.
const invs = c => variations(c).filter(x => x.kind === 'inversion').map(x => `${x.chord.name} ${x.chord.label}`);
assert.deepEqual(invs(C(0, 'major', { d: 0 })), ['C7M/E I7M/3', 'C7M/G I7M/5', 'C7M/B I7M/7']);
assert.deepEqual(invs(C(0, 'major', { d: 0 }, false)), ['C/E I/3', 'C/G I/5']);
assert.deepEqual(invs(C(0, 'major', { d: 1 })), ['Dm7/F IIm7/3', 'Dm7/A IIm7/5', 'Dm7/C IIm7/7']);
has(shapes(vary(C(0, 'major', { d: 0 }, false), '/1')).map(x => x.name), '032010');      // C/E
has(shapes(vary(C(0, 'major', { d: 0 }, false), '/2')).map(x => x.name), '332010');      // C/G
has(shapes(vary(C(0, 'major', { d: 0 }), '/3')).map(x => x.name), 'x22010');            // C7M/B
has(shapes(vary(C(0, 'major', { d: 4 }), '0.2.4.6.5')).map(x => x.name), '323000');     // G7(13)
has(shapes(vary(C(4, 'major', { d: 0, q: '7' }), '0.2.4.6.9')).map(x => x.name), 'x7678x');   // E7(#9)
const plain = C(0, 'major', { d: 0 }); assert.equal(vary(plain, ''), plain); assert.equal(vary(plain, '/9'), plain); assert.equal(vary(plain, '0.2.4.6'), plain);
// Every embellishment and inversion of every chord of every key: playable shapes, the right bass, named again by vary.
for (const field of ['major', 'minor']) for (let t = 0; t < 12; t++) for (const tetrad of [false, true]) {
  const specs = [0, 1, 2, 3, 4, 5, 6].map(d => ({ d })).concat([{ d: 4, q: '7' }, { d: 0, q: '7' }, { d: 3, q: '7' }]);
  for (const sp of specs) {
    const c = C(t, field, sp, tetrad);
    for (const x of variations(c)) {
      const what = `${keyName(t, field)} ${field} ${x.chord.name}`, list = shapes(x.chord), low = (x.chord.bass || x.chord.root).pc;
      assert.ok(list.length >= 1, `${what}: no shape`);
      for (const sh of list) { const first = sh.frets.findIndex(f => f >= 0); assert.equal((TUNING[first] + sh.frets[first]) % 12, low, `${what} ${sh.name}: bass`); }
      assert.equal(vary(c, x.v).name, x.chord.name, what);
      assert.ok(x.chord.tones.every(n => n.iv), what);
    }
  }
}

// Saved sequences: what is read back from the browser, and saving with a name that exists replaces it.
{
  const { cleanSaved, putSaved } = await import('../../web/harmony_view.js');
  const fm = { name: ' Minha em Fm ', field: 'minor', tonic: 5, tetrad: true, at: 1, seq: [{ shape: 2, v: '/1', d: 0 }, { d: 4, q: '7', shape: -1 }, { d: 5, v: '0.2.4.1' }, { d: 0, v: '0.1.4', shape: 3 }] };
  const clean = cleanSaved([fm, null, { ...fm, name: '  ' }, { ...fm, field: 'dorian' }, { ...fm, tonic: 12 }, { ...fm, seq: [] }, { ...fm, seq: [{ d: 7 }] }, { ...fm, seq: [{ d: 1, v: 3 }] }, 'x']);
  assert.equal(clean.length, 1, 'only the good entry is kept');
  assert.deepEqual(clean[0], { name: 'Minha em Fm', field: 'minor', tonic: 5, tetrad: true, at: 1,
    seq: [{ d: 0, v: '/1', shape: 2 }, { d: 4, q: '7', shape: -1 }, { d: 5, v: '0.2.4.1', shape: -1 }, { d: 0, v: '0.1.4', shape: 3 }] });
  assert.deepEqual(cleanSaved({}), []);
  assert.equal(cleanSaved([{ ...fm, tetrad: undefined }])[0].tetrad, true, 'tetrads unless it says triads');
  assert.equal(cleanSaved([{ ...fm, name: 'x'.repeat(60) }])[0].name.length, 40);
  assert.equal(cleanSaved([{ ...fm, seq: Array.from({ length: 20 }, () => ({ d: 1 })) }])[0].seq.length, 16);
  // The bars read back name the same chords: Fm7/Ab, C7/G... come back as they were saved.
  const names = e => e.seq.map(x => vary(chordOf(e.tonic, e.field, x, e.tetrad), x.v).name);
  assert.deepEqual(names(clean[0]), ['Fm7/Ab', 'C7', 'Db(add9)', 'Fsus2']);
  const a = { ...clean[0], name: 'A' }, b = { ...clean[0], name: 'B' };
  let list = putSaved(putSaved([], a), b);
  assert.deepEqual(list.map(e => e.name), ['B', 'A'], 'newest first');
  list = putSaved(list, { ...a, name: 'a', tonic: 0 });
  assert.deepEqual(list.map(e => [e.name, e.tonic]), [['a', 0], ['B', 5]], 'the same name (case aside) is replaced');
  for (let i = 0; i < 120; i++) list = putSaved(list, { ...a, name: `n${i}` });
  assert.equal(list.length, 100, 'at most 100');
}

console.log('Harmony: 12 keys × 2 fields, chord names and labels, progressions, chord scales, the neck, chord shapes, next chords, embellishments, inversions and saved sequences checked.');
