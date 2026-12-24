// What to play over a chord and why (web/improv.js): the scales by chord and by what follows it, the function with the
// notes that make it so, the arpeggios, the inversions and their bass, the line over a progression, and that every
// text the panel can show has its Portuguese.
import assert from 'node:assert/strict';
import { chordOf, progressionChords, PROGRESSIONS } from '../../web/harmony.js';
import { FEEL_KINDS } from '../../web/melody.js';
import { SCALES, LEVEL_NAMES, scalesFor, arpeggiosFor, inversionsOf, functionOf, resolves, scaleLine, formula } from '../../web/improv.js';
import { makeTranslator } from '../../web/i18n.js';
import pt from '../../web/lang/pt-BR.js';

const mod = (n, m) => ((n % m) + m) % m, tr = makeTranslator(pt);
const C = (d, q, field = 'major', tonic = 0) => chordOf(tonic, field, { d, ...(q ? { q } : {}) });
const ids = l => l.map(s => s.id), said = s => s.notes.map(n => `${n.name}:${n.iv}`).join(' ');
const get = (c, id, next = null, field = 'major') => scalesFor(c, { next, field }).find(s => s.id === id);

assert.equal(formula(SCALES.minPent), '1 b3 4 5 b7'); assert.equal(formula(SCALES.altered), '1 b2 b3 3 b5 b6 b7'); assert.equal(formula(SCALES.majBlues), '1 2 b3 3 5 6');

// Over C7M: safe first, the chord's mode, and E minor pentatonic heard as 3 5 13 7 9.
const I = C(0), V = C(4), II = C(1);
assert.deepEqual(ids(scalesFor(I)), ['majpent', 'pent3', 'mode', 'majblues', 'lydian']);
assert.equal(said(get(I, 'pent3')), 'E:3 G:5 A:13 B:7 D:9'); assert.equal(get(I, 'pent3').root, 'E');
assert.equal(get(I, 'mode').notes[3].kind, 'avoid', 'the 4th over a 7M is passed through'); assert.equal(get(I, 'lydian').out, true);
// A dominant that resolves takes the altered; one that stays, the Lydian dominant.
assert.ok(resolves(V, I) && !resolves(V, V) && resolves(V, null));
assert.ok(get(V, 'altered', I) && !get(V, 'lyddom', I)); assert.ok(get(V, 'lyddom', V) && !get(V, 'altered', V));
assert.equal(said(get(V, 'altered', I)), 'G:1 Ab:b9 Bb:#9 B:3 Db:#11 Eb:b13 F:b7');
// The blues in A, over A7: the minor pentatonic's C is the blue note (#9), the blues scale adds Eb (b5).
const A7 = C(0, '7', 'major', 9), D7 = C(3, '7', 'major', 9);
assert.equal(said(get(A7, 'minpent')), 'A:1 C:#9 D:11 E:5 G:b7'); assert.ok(said(get(A7, 'blues')).includes('Eb:b5'));
// The V7 of A minor takes its harmonic minor (Phrygian dominant) and the key's own minor pentatonic; over the IIm7(b5)
// of a minor key that harmonic minor is offered too.
const E7 = C(4, '7', 'minor', 9), Am = C(0, '', 'minor', 9);
assert.equal(get(E7, 'mode', Am, 'minor').name, 'Phrygian dominant'); assert.equal(get(E7, 'keypent', Am, 'minor').root, 'A');
assert.equal(get(C(1, '', 'minor', 9), 'harm', E7, 'minor').root, 'A'); assert.equal(get(C(6), 'harm'), undefined);

// Functions, with the notes that make them so.
const fn = (c, tonic = 0, field = 'major') => functionOf(c, tonic, field);
assert.equal(fn(V).func, 'D'); assert.ok(fn(V).text.includes('B and F are three whole steps apart') && fn(V).text.includes('B goes up to C and F goes down to E'));
assert.ok(fn(E7, 9, 'minor').text.includes('G# goes up to A and D goes down to C'));
assert.ok(fn(C(2)).text.includes('E, G, B with C7M')); assert.ok(fn(C(5)).text.includes('C, E, G with C7M'));
assert.ok(fn(II).text.includes('it has F, the 4th of the key, but not B')); assert.ok(fn(C(6)).text.includes('G7 (B and F)'));
assert.ok(fn(A7, 9).text.startsWith('In the blues the I')); assert.ok(fn(D7, 9).text.startsWith('The IV of the blues'));
assert.ok(fn(C(4, '', 'minor', 9), 9, 'minor').text.includes('(G#)')); assert.ok(fn(C(5, '7', 'minor', 9), 9, 'minor').text.includes('onto E7'));

// Inversions: C/E walks a half step into F; the root moves by a leap.
const inv = inversionsOf(I, C(3));
assert.deepEqual(inv.map(x => x.bass.name), ['C', 'E', 'G', 'B']); assert.deepEqual([inv[1].chord.name, inv[1].move.st, inv[1].smooth, inv[0].smooth], ['C7M/E', 1, true, false]);
assert.equal(inversionsOf(chordOf(0, 'major', { d: 0 }, false)).length, 3, 'a triad has three'); assert.equal(inversionsOf(I)[0].move, null);

// Every key, every chord of the page, whatever follows: intervals and names right, out said truly, the safe ones never
// clash nor leave the scale, one of each idea, the mode always there, and everything has its Portuguese.
const SEMI = { 1: 0, b9: 1, 9: 2, '#9': 3, b3: 3, 3: 4, 11: 5, '#11': 6, b5: 6, 5: 7, b13: 8, 13: 9, b7: 10, 7: 11 }, PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = n => mod(PC[n[0]] + [...n.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : -1), 0), 12);
const texts = new Set(); let count = 0;
for (const field of ['major', 'minor']) for (let tonic = 0; tonic < 12; tonic++) {
  const key = [0, 1, 2, 3, 4, 5, 6].map(d => chordOf(tonic, field, { d })), prog = PROGRESSIONS[field].map(p => progressionChords(tonic, field, p));
  const cases = [...key.flatMap(c => [[c, null], ...key.map(n => [c, n])]), ...prog.flatMap(p => p.map((c, i) => [c, p[(i + 1) % p.length]]))];
  for (const [c, next] of cases) {
    const list = scalesFor(c, { next, field }), scale = new Set(c.scale.notes.map(n => n.pc)), tag = `${c.name} in ${tonic} ${field}`;
    assert.ok(list.length >= 3 && list.some(s => s.id === 'mode' && !s.out), tag); assert.equal(new Set(ids(list)).size, list.length, tag);
    list.forEach((s, i) => {
      if (i) assert.ok(s.lv >= list[i - 1].lv); assert.equal(s.out, s.notes.some(n => !scale.has(n.pc)), `${tag} ${s.name}: out`);
      assert.equal(new Set(s.notes.map(n => n.pc)).size, s.notes.length);
      for (const n of s.notes) { assert.equal(mod(n.pc - c.root.pc, 12), SEMI[n.iv], `${tag} ${s.name}: ${n.name} ${n.iv}`); assert.equal(pcOf(n.name), n.pc, `${tag} ${s.name}: ${n.name}`); assert.ok(FEEL_KINDS.includes(n.kind)); }
      if (s.lv === 1) assert.ok(!s.out && s.notes.every(n => n.kind !== 'avoid'), `${tag} ${s.name}: safe`);
      texts.add(s.text); texts.add(s.name); count++;
    });
    const arps = arpeggiosFor(c); assert.equal(arps[0].id, 'own'); assert.equal(arps[0].name, c.name); arps.forEach(a => { assert.ok(LEVEL_NAMES[a.lv]); texts.add(a.text); });
    inversionsOf(c, next).forEach(x => texts.add(x.text)); const f = functionOf(c, tonic, field); assert.ok('TSD'.includes(f.func)); texts.add(f.text); texts.add(f.title);
  }
}
assert.ok(count > 5000); Object.values(LEVEL_NAMES).forEach(t => texts.add(t));
for (const t of texts) { const out = tr(t); assert.ok(out && out !== t || ['Volume'].includes(t), `no Portuguese for: ${t}`); assert.ok(!/\b(the|and|with|from|goes)\b/i.test(out), `English left in: ${out}`); }

// One idea over the 12-bar blues: eight eighths a bar, notes of that chord's scale, each chord starting on a note of its
// own, no jump over a 4th inside a bar.
const bars = progressionChords(9, 'major', PROGRESSIONS.major.find(p => p.id === 'blues')), line = scaleLine(bars, bars.map(() => 4), 'blues');
assert.equal(line.length, 96);
line.forEach((n, i) => {
  const c = bars[n.bar], s = scalesFor(c, { next: bars[(n.bar + 1) % 12] }).find(x => x.id === 'blues');
  assert.equal(n.start, i * 6); assert.ok(n.midi >= 55 && n.midi <= 79 && s.notes.some(x => x.pc === n.midi % 12));
  if (i % 8 === 0) assert.ok([0, 2, 4, 6].some(k => c.scale.notes[k].pc === n.midi % 12), 'beat 1 on the chord'); else assert.ok(Math.abs(n.midi - line[i - 1].midi) <= 4);
});
assert.equal(scaleLine(bars.slice(0, 2), [2, 8], 'nothing').length, 20, 'an idea the chord has not got: its own scale');
console.log(`Improvisation: ${count} scales over every chord in every key, functions, arpeggios, inversions, the line and ${texts.size} texts in Portuguese checked`);
