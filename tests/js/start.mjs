// The first page (web/start.js): the notes and chords it shows, the grooves part by part and the looper's one button.
import assert from 'node:assert/strict';
import { TASKS, taskOf, PROGS, cleanStart, progression, degrees, palette, pentaOf, boxes, target, order, lapsFor, GROOVES, PARTS, grooveSteps, gridOf, partOf, cellAt, ball, pageOf, SLOW, FAST, MOST } from '../../web/start.js';
import { placeOf } from '../../web/places.js';
import { GUITAR } from '../../web/regions.js';
import { BEATS } from '../../web/looper_view.js';
import { BALL } from '../../web/start_view.js';
import { makeTranslator } from '../../web/i18n.js';
import PT from '../../web/lang/pt-BR.js';

// The five tasks: each one has its page, and a page of the full site for the rest.
assert.deepEqual(TASKS.map(t => t.id), ['improvise', 'drums', 'looper', 'compose', 'tones']);
for (const t of TASKS) { assert.deepEqual([placeOf('start/' + t.id).view, placeOf('start/' + t.id).task], ['start', t.id]); assert.notEqual(placeOf(t.full).view, 'start'); }
assert.equal(taskOf('nothing'), null); assert.equal(placeOf('start/nothing').task, null);

// Each progression as it is written, with the note to land on.
const s = cleanStart(null), said = (id, from = s) => { const p = progression(from, id), pent = pentaOf(p); return [p.key, pent.name, ...p.chords.map(c => { const t = target(c, pent); return `${c.name} ${c.label} ${t.name} ${t.as}`; })]; };
assert.deepEqual(said('pop'), ['C', 'Am', 'C I E major 3rd', 'G V G chord root', 'Am VIm C minor 3rd', 'F IV A major 3rd']);
assert.deepEqual(said('rock'), ['Em', 'Em', 'Em Im G minor 3rd', 'C bVI E major 3rd', 'G bIII B major 3rd', 'D bVII D chord root']);
assert.deepEqual(said('iivi'), ['C', 'Am', 'Dm7 IIm7 D chord root', 'G7 V7 G chord root', 'C7M I7M E major 3rd', 'C7M I7M E major 3rd']);
const blues = said('blues'); assert.equal(blues.length, 14); assert.deepEqual([blues[0], blues[1], blues[2], blues[6], blues[10]], ['A', 'Am', 'A7 I7 A chord root', 'D7 IV7 D chord root', 'E7 V7 E chord root']);
assert.equal(degrees(progression(s, 'pop').chords), 'I – V – VIm – IV'); assert.equal(degrees(progression(s, 'blues').chords), 'I7 – IV7 – V7');

// In every key: the box starts on the tonic of the pentatonic on the 6th string, two notes a string, inside four frets or five; every
// target is a note of the chord and of the pentatonic; nothing falls outside the 19 frets.
const near = l => new Set(l.map(n => n.pc));
for (let k = 0; k < 12; k++) for (const p of PROGS) {
  const now = progression({ ...s, keys: { ...s.keys, [p.id]: k } }, p.id), pent = pentaOf(now), [one, two] = boxes(pent);
  assert.equal(pent.notes.length, 5); assert.equal(near(pent.notes).size, 5); assert.deepEqual([one.notes[0].pc, one.notes[0].string], [pent.home, 0]);
  for (const b of [one, two]) {
    assert.equal(b.notes.length, 12); assert.ok(b.lo > 0 && b.hi <= 19 && b.hi - b.lo <= 4, `${p.id} ${k}: ${b.lo}-${b.hi}`);
    for (const n of b.notes) { assert.equal((GUITAR[n.string] + n.fret) % 12, n.pc); assert.ok(near(pent.notes).has(n.pc)); }
  }
  assert.ok(two.lo > one.lo && two.lo - one.lo <= 3);
  for (const c of now.chords) { const t = target(c, pent); assert.ok(near(pent.notes).has(t.pc) && c.tones.some(x => x.pc === t.pc), `${c.name} in ${now.key}`); }
}
assert.deepEqual([boxes(pentaOf(progression(s, 'pop')))[0].lo, boxes(pentaOf(progression(s, 'pop')))[1].lo, boxes(pentaOf(progression(s, 'rock')))[0].lo], [5, 7, 12]);

// Your own progression: every chord of the key has a target, in both fields.
for (const field of ['major', 'minor']) for (let tonic = 0; tonic < 12; tonic++) {
  const m = { tonic, field, bars: [0, 1, 2, 3, 4, 5, 6] }, now = progression({ ...s, mine: m }, 'mine'), pent = pentaOf(now);
  assert.deepEqual(now.chords.map(c => c.name), palette(m).map(c => c.name)); for (const c of now.chords) assert.notEqual(target(c, pent).as, 'chord note', `${c.name} in ${now.key}`);
}
assert.deepEqual(palette({ tonic: 0, field: 'major' }).map(c => c.name), ['C7M', 'Dm7', 'Em7', 'F7M', 'G7', 'Am7', 'Bm7(b5)']);

// What was kept in the browser is never trusted.
assert.deepEqual(cleanStart({ prog: 'mine', mine: { bars: ['x', 9] }, bpm: 9999, groove: 'x', keys: { pop: 40 } }), cleanStart(null)); assert.equal(cleanStart({ prog: 'mine', mine: { bars: [1] } }).prog, 'pop');
const own = cleanStart({ prog: 'mine', mine: { tonic: 2, field: 'minor', bars: [0, 9, 3, 'a', 4, 0, 0, 0, 0, 0, 0] }, bpm: 120, groove: 'Funk', keys: { blues: 4 } });
assert.deepEqual([own.prog, own.mine.bars.length, own.bpm, own.groove, own.keys.blues, own.keys.pop], ['mine', MOST, 120, 'Funk', 4, 0]);
assert.deepEqual(order(4, 2, 2), [2, 3, 0, 1, 2, 3, 0, 1]);
for (const n of [2, 4, 12]) for (const bpm of [SLOW, 80, FAST]) assert.ok(lapsFor(n, bpm) * n * 240 / bpm >= 600);

// The grooves: beats the Looper has, one more part on each step, and texts that say what is on the grid.
for (const g of GROOVES) {
  const beat = BEATS[g.id], { cells, rows } = gridOf(beat); assert.ok(beat, g.id); assert.deepEqual(rows.map(r => r.length), [cells, cells, cells]); assert.equal(grooveSteps(g).length, PARTS.length);
  assert.equal(cells, g.hat === 'sixteenths' ? 16 : 8); const beats = r => rows[r].map((on, i) => (on ? i / (cells / 4) + 1 : 0)).filter(Boolean);
  if (/on 1 and 3$/.test(g.kick)) assert.deepEqual(beats(0), [1, 3]); if (/"and" of 2/.test(g.kick)) assert.deepEqual(beats(0), [1, 2.5, 3]); if (/every beat/.test(g.kick)) assert.deepEqual(beats(0), [1, 2, 3, 4]);
  if (/on 2 and 4$/.test(g.snare)) assert.deepEqual(beats(1), [2, 4]); else assert.ok([2, 4].every(b => beats(1).includes(b)));
  assert.equal(rows[2].filter(Boolean).length, cells); assert.equal(!!beat.swing, g.hat === 'shuffle');
  const one = partOf(beat, PARTS[0]); assert.deepEqual((one.rows || one).map(r => !!r), [false, false, true]);
}
assert.deepEqual([0, 0.4, 0.5, 1, 3.9].map(p => cellAt(p, 8)), [0, 0, 1, 2, 7]); assert.deepEqual([0.5, 0.7].map(p => cellAt(p, 8, 0.66)), [0, 1]); assert.deepEqual([0.25, 0.5, 0.8, 3.99].map(p => cellAt(p, 16)), [1, 2, 3, 15]);

// The looper's button, state by state.
const T = (state, layers = 0) => ({ state, layers }), E = T('empty'), st = (...tracks) => ({ sel: 0, fixedBars: 0, count: null, tracks });
const at = (x, o) => { const b = ball(x, o); return [b.at, b.cmd, b.undo, b.clear, b.runs]; };
assert.deepEqual(at(null, { on: false }), ['off', 'audio', false, false, false]); assert.deepEqual(at(st(E, E), { asleep: true }), ['asleep', 'audio', false, false, false]);
assert.deepEqual(at(st(E, E)), ['empty', 'record', false, false, false]); assert.equal(ball(st(E), { tempo: { countBars: 1, beats: 4 } }).n, 4);
assert.deepEqual([ball({ ...st(T('count')), count: { beat: 1, of: 4 } }).at, ball({ ...st(T('count')), count: { beat: 1, of: 4 } }).n], ['count', 4]);
assert.deepEqual(at(st(T('rec'), E)), ['base', 'record', false, false, false]); assert.deepEqual(at(st(T('play', 1), E)), ['play', 'record', false, true, true]); assert.deepEqual(at(st(T('play', 2), E)), ['play', 'record', true, true, true]);
assert.deepEqual(at(st(T('dub', 2), E)), ['layer', 'record', false, false, true]); assert.deepEqual(at(st(T('stop', 2), E)), ['stop', 'playAll', true, true, false]);
assert.deepEqual(at(st(E, T('play', 1))), ['play', 'record', false, false, true]);      // another track plays: the next one is recorded over it
assert.deepEqual(at({ ...st(E, E), drum: { play: true } }), ['empty', 'record', false, false, true]); assert.deepEqual(at({ ...st(T('stop', 1)), drum: { play: true } }), ['stop', 'playAll', false, true, true]);

assert.deepEqual([pageOf([...Array(30).keys()], 9).at, pageOf([...Array(30).keys()], 2).items.length, pageOf([], 3).pages], [2, 6, 1]);

// Every text of these lists has its Portuguese, and the looper's button has words for each of its states.
const pt = makeTranslator(PT), texts = [...TASKS.flatMap(t => [t.name, t.text]), ...PROGS.map(p => p.name), 'My progression', ...GROOVES.flatMap(g => [g.id, ...grooveSteps(g).flat()]),
  ...Object.values(BALL).flat().map(x => (typeof x === 'function' ? x({ n: 4 }) : x)), BALL.empty[1]({ n: 0 }), BALL.base[1]({ n: 0 })].filter(t => !/^[\dIV–]+$/.test(t));   // (II–V–I is the same in both)
for (const t of texts) assert.ok(PT.text[t] !== undefined || (pt(t) && pt(t) !== t), t);
for (const k of ['off', 'asleep', 'empty', 'count', 'base', 'arm', 'layer', 'play', 'stop']) assert.equal(BALL[k].length, 3);
console.log('start ok');
