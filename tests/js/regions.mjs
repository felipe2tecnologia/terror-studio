// The neck in regions (web/regions.js): the five boxes of every pentatonic on the guitar and on the bass, the scales and
// arpeggios inside them, the ways between them and the steps of the study.
import assert from 'node:assert/strict';
import { chordOf, progressionChords, PROGRESSIONS } from '../../web/harmony.js';
import { scalesFor, arpeggiosFor } from '../../web/improv.js';
import { makeTranslator } from '../../web/i18n.js';
import pt from '../../web/lang/pt-BR.js';
import { GUITAR, BASS, STEPS, pentatonic, regionsOf, regionAt, placed, ways, wayLine, layers, chosen, goal, doneKey, cleanDone } from '../../web/regions.js';

const mod = (n, m) => ((n % m) + m) % m, kindsOf = l => new Map([...l].map(([pc, n]) => [pc, n.kind]));
const Cm = chordOf(0, 'minor', { d: 0 }), pent = pentatonic(Cm), R = regionsOf(pent);
assert.equal(pent.id, 'minpent'); assert.equal(pent.home, 0); assert.ok(!pent.major);

// C minor, the box every guitarist knows: frets 8 to 11.
const box = R.find(r => r.shape === 1); assert.deepEqual(box.strings, [[8, 11], [8, 10], [8, 10], [8, 10], [8, 11], [8, 11]]);
assert.deepEqual([box.lo, box.hi], [8, 11]);
assert.deepEqual(R.map(r => r.shape), [...R.map(r => r.shape)].map((_, i) => mod(R[0].shape - 1 + i, 5) + 1), 'the drawings follow one another');
// C major has the drawing of A minor, with the same number.
const CM = pentatonic(chordOf(0, 'major', { d: 0 })); assert.ok(CM.major); assert.equal(CM.home, 9); assert.deepEqual(regionsOf(CM).find(r => r.shape === 1).strings[0], [5, 8]);

// Inside the box: Dorian adds D and A, Aeolian D and Ab, the blues Gb; D on the 3rd string is one fret below the hand.
const frets = (id, r = box) => { const s = scalesFor(Cm).find(x => x.id === id), l = layers(pent, s); return placed([...l].filter(([, n]) => n.add).map(([pc]) => pc), r).map(n => `${n.string}.${n.fret}`); };
assert.deepEqual(frets('blues').length, 2); assert.ok(frets('mode').includes('3.7')); assert.ok(frets('mode').every(x => { const f = Number(x.split('.')[1]); return f >= 7 && f <= 12; }));
const dor = chordOf(0, 'major', { d: 1 }); assert.equal(layers(pentatonic(dor), scalesFor(dor).find(x => x.id === 'mode')).size, 7);
// A scale without a note of the pentatonic says so.
const G7 = chordOf(0, 'major', { d: 4 }), alt = scalesFor(G7, { next: chordOf(0, 'major', { d: 0 }) }).find(x => x.id === 'altered'); assert.ok([...layers(pentatonic(G7), alt).values()].some(n => n.gone));
{ const harm = scalesFor(Cm, { field: 'minor' }).find(x => x.id === 'harm'); assert.ok(layers(pent, harm).get(10).gone); assert.ok(!layers(pent, harm, arpeggiosFor(Cm)[0]).get(10).gone, 'a note of the arpeggio chosen is never faint'); }
// The key's pentatonic does not move with the chord, and its notes are named over each chord.
const key = { tonic: 0, field: 'minor' }; for (const c of progressionChords(0, 'minor', PROGRESSIONS.minor[0])) assert.deepEqual(pentatonic(c, { key }).notes.map(n => n.pc), [0, 3, 5, 7, 10]);
assert.equal(pentatonic(chordOf(0, 'minor', { d: 6 }), { key }).notes[0].iv, '9', 'C over Bb7'); assert.equal(pentatonic(chordOf(0, 'major', { d: 0, q: '7' }), { key: { tonic: 0, field: 'major', blues: true } }).name, 'Minor pentatonic');

// Every chord of every ready progression, in every key, on both instruments.
let chords = 0;
for (const field of ['major', 'minor']) for (const p of PROGRESSIONS[field]) for (let t = 0; t < 12; t++) for (const blues of [null, { tonic: t, field, blues: false }]) for (const c of progressionChords(t, field, p)) for (const open of [GUITAR, BASS]) {
  const P = pentatonic(c, { key: blues, field }), list = regionsOf(P, open); chords++;
  assert.ok(P && list.length >= 4, `${c.name}: at least four regions`);
  const shown = layers(P, scalesFor(c, { field }).find(x => x.id === 'mode'), arpeggiosFor(c)[0]), kinds = kindsOf(shown);
  for (const [pc, n] of shown) assert.ok(n.name && n.iv && n.kind, `${c.name}: the note ${pc} has a name and a role`);
  list.forEach((r, i) => {
    assert.ok(r.hi - r.lo <= 4, `${c.name}: one hand (${r.lo}-${r.hi})`); assert.ok(r.notes.every((n, j) => !j || n.midi > r.notes[j - 1].midi)); assert.ok(r.notes.every(n => P.notes.some(x => x.pc === n.pc)));
    const all = placed([...shown.keys()], r, open), from = r.notes[0].midi, to = r.notes[r.notes.length - 1].midi;
    assert.equal(new Set(all.map(n => n.midi)).size, all.length); assert.ok(all.every(n => n.fret >= r.lo - 1 && n.fret <= r.hi + 1 && open[n.string] + n.fret === n.midi));
    for (let m = from; m <= to; m++) if (shown.has(mod(m, 12)) && !(r.lo === 0 || r.hi === 15)) assert.ok(all.some(n => n.midi === m), `${c.name} ${r.lo}-${r.hi}: no gap at ${m}`);
    for (const dir of [1, -1]) {
      const other = list[i + dir], w = ways(r, other, kinds, dir); assert.equal(w.length, other ? 2 : 0);
      for (const x of w) {
        assert.equal(Math.sign(x.to - x.from), dir); assert.ok(Math.abs(x.to - x.from) <= 3); assert.equal(open[x.string] + x.to, x.midi);
        const { notes, slide } = wayLine(r, other, x, kinds, dir); assert.ok(notes.every((n, j) => !j || Math.sign(n.midi - notes[j - 1].midi) === dir), 'a line in one direction');
        assert.equal(notes[slide].fret, x.to); assert.equal(notes[slide].string, x.string); assert.equal(notes[slide - 1].fret, x.from); assert.equal(notes[slide - 1].string, x.string);
      }
    }
  });
}
assert.ok(chords > 2000);

// The hand stays: from Cm7 at the 8th fret, each chord of the progression is found less than three frets away.
let at = box.mid; for (const c of progressionChords(0, 'minor', PROGRESSIONS.minor[0])) { const l = regionsOf(pentatonic(c, { field: 'minor' })), r = l[regionAt(l, at)]; assert.ok(Math.abs(r.mid - at) < 2.6, `${c.name} at ${r.lo}-${r.hi}`); }

// The steps: what has to be heard in each.
const pick = i => chosen(Cm, STEPS[i], { field: 'minor' }), up = R[R.indexOf(box) + 1], want = i => { const c = pick(i); return goal(i, box, up, layers(pent, c.scale, c.arp)); };
assert.equal(want(0).size, 12); assert.ok(want(1).size >= 7 && [...want(1)].every(m => [0, 3, 7, 10].includes(mod(m, 12)))); assert.ok(want(2).size > 16); assert.equal(want(3).size, 13); assert.equal(want(4).size, 0);
assert.equal(chosen(chordOf(0, 'major', { d: 0 }), { sc: 'harm', arp: 'x' }).scale.id, 'mode', 'a scale this chord does not take'); assert.equal(chosen(Cm, { sc: '', arp: '' }).scale, null);
assert.equal(doneKey(pent, box, 1), 'm1.2'); assert.deepEqual(cleanDone({ 'm1.2': 20000, 'm9.1': 1, x: 2, 'M5.5': 'a' }), { 'm1.2': 20000 }); assert.deepEqual(cleanDone(null), {});
// Every text of the study has its Portuguese.
const tr = makeTranslator(pt); for (const x of STEPS) for (const t of [x.name, x.text]) assert.ok(tr(t), t); assert.ok(tr(pentatonic(Cm, { key }).text)); assert.equal(tr('Step 3 done on this drawing.'), 'Passo 3 feito neste desenho.');
console.log(`Regions: ${chords} chords on guitar and bass, their boxes, layers, ways and steps checked.`);
