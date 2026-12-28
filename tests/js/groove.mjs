// The drum lessons (web/groove.js) with made-up players: every lesson can be played and passed, the delay of the kit is
// found from the hits, each kind of mistake is named, and what comes next follows from the round.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const version = readFileSync(new URL('../../web/app.js', import.meta.url), 'utf8').match(/export const VERSION = '([^']+)'/)[1];
const G = await import(new URL(`../../web/groove.js?v=${version}`, import.meta.url));
const { PROGRESSIONS } = await import(new URL(`../../web/harmony.js?v=${version}`, import.meta.url)), { COMPS } = await import(new URL(`../../web/rhythm.js?v=${version}`, import.meta.url));

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;
/** A player: each note with its own error (s): sd, a delay, and edit(note) -> null (not played), { p } or { dt }. */
const play = (round, { sd = 0.012, delay = 0, edit = () => ({}) } = {}) => round.mine.map(n => { const e = edit(n); return e && { at: n.at + delay + gauss() * sd + (e.dt || 0), p: e.p || n.p }; }).filter(Boolean);
const find = (round, hits, guess = 0, wide = true) => { const lag = G.findLag(round.mine, hits, guess, wide); return { lag, g: G.grade(round, hits, { lag }) }; };

// ---- the lessons themselves
assert.equal(new Set(G.LESSONS.map(l => l.id)).size, G.LESSONS.length);
for (const l of G.LESSONS) {
  assert.ok(l.bpm[0] >= G.SLOWEST && l.bpm[0] < l.bpm[1], l.id); assert.ok(PROGRESSIONS.major.some(p => p.id === l.band[0]), `${l.id}: ${l.band[0]}`); assert.ok(COMPS.some(c => c.id === l.band[1]), l.id);
  for (const b of l.bars) for (const [p, r] of Object.entries(b)) { assert.ok(G.LANES.includes(p), p); assert.ok([12, 16].includes(r.length) && /^[x.]+$/.test(r), `${l.id} ${p}`); }
  // two hands and two feet: never three strokes of the hands at once
  for (const b of l.bars) { const at = {}; for (const s of G.strokes(b)) if (s.p !== 'kick') at[s.t] = (at[s.t] || 0) + 1; assert.ok(Math.max(0, ...Object.values(at)) <= 2, `${l.id}: two hands`); }
  const steps = G.stepsOf(l); assert.deepEqual(steps.slice(-2).map(s => s.id), ['all', 'band']);
  for (const st of steps) for (const bpm of l.bpm) {
    const R = G.roundOf(l, st, bpm); assert.ok(R.mine.length >= 8, `${l.id} ${st.id}`); assert.equal(R.bars % l.bars.length, 0, 'whole times the beat');
    assert.equal(R.mine.length + R.rest.length, st.bars.reduce((a, b) => a + b.length, 0) * R.bars / st.bars.length, 'what is not asked for is played by the page');
    // a steady player passes, with any delay a tablet may have, not known beforehand
    for (const delay of [0, 0.06, 0.15]) { const hits = play(R, { delay }), { lag, g } = find(R, hits), room = 0.45 * Math.min(...R.mine.slice(1).map((n, i) => n.at - R.mine[i].at).filter(d => d > 1e-6));
      if (delay < room) { assert.ok(Math.abs(lag - delay) < 0.02, `${l.id} ${st.id} ${bpm} bpm: delay ${delay} found as ${lag}`); assert.ok(g.pct > 0.95, `${l.id} ${st.id} ${bpm}: ${g.pct}`); } }
  }
}
const rock = G.lessonOf('rock'), all = G.stepOf(rock, 'all'), R = G.roundOf(rock, all, 80);
assert.equal(R.mine.length, 8 * 12); assert.deepEqual(R.mine.slice(0, 3).map(n => [n.p, n.t]), [['hihat', 0], ['kick', 0], ['hihat', 6]]);
assert.equal(G.roundOf(rock, G.stepOf(rock, 'hihat'), 80).rest.length, 8 * 4, 'the hi-hat alone: the page plays kick and snare');

// ---- a pad: General MIDI, what the player taught, and the hi-hat's pedal, which is nobody's stroke
assert.deepEqual([36, 38, 42, 46, 48, 49, 51, 44].map(n => G.padOf(n)), ['kick', 'snare', 'hihat', 'hihat', 'tom', 'cymbal', 'cymbal', 'pedal']);
assert.equal(G.padOf(31, { 31: 'snare' }), 'snare');

// ---- a known delay moves little from one round to the next, and nothing played leaves it alone
assert.equal(G.findLag(R.mine, [], 0.08), 0.08);
{ const { lag } = find(R, play(R, { delay: 0.1 }), 0.08, false); assert.ok(Math.abs(lag - 0.1) < 0.01); }

// ---- each mistake by its name
const kickOn3 = n => n.p === 'kick' && n.t === 24;
let { g } = find(R, play(R, { edit: n => (kickOn3(n) && n.bar % 4 ? null : n.p === 'snare' && n.bar < 3 ? null : n.p === 'hihat' && n.i % 5 === 0 ? null : {}) }));
assert.ok(g.pct < G.PASS); assert.deepEqual(G.advice(g), { id: 'spot', p: 'kick', t: 24, bad: 6, n: 8 }); assert.deepEqual(G.placeOf(24), { on: 3 });
({ g } = find(R, play(R, { edit: n => (n.p === 'kick' ? { p: 'snare' } : {}) })));
assert.deepEqual([g.wrong[0], G.advice(g).id], [{ want: 'kick', got: 'snare', times: 16 }, 'wrong'], 'the snare where the kick goes'); assert.equal(g.notes.filter(x => x.state === 'wrong').every(x => x.by === 'snare'), true);
({ g } = find(R, [...play(R), ...R.mine.filter(n => n.p === 'hihat').map(n => ({ at: n.at + 0.19, p: 'hihat' }))].sort((a, b) => a.at - b.at)));
assert.equal(G.advice(g).id, 'extra'); assert.ok(g.pct < G.PASS, 'hitting everything all the time is not playing the beat');
({ g } = find(R, play(R, { edit: n => ({ dt: -0.1 * n.at / R.length }) }))); assert.equal(G.advice(g).id, 'rush'); assert.ok(g.drift < -0.07);
({ g } = find(R, play(R, { edit: n => (n.p === 'kick' ? { dt: 0.045 } : {}) }))); assert.ok(g.pct >= G.PASS); assert.equal(G.advice(g).id, 'limb'); assert.equal(G.advice(g).p, 'kick'); assert.ok(G.advice(g).ms > 35, 'the kick after the hand');
({ g } = find(R, play(R))); assert.equal(G.advice(g), null, 'nothing to say about a good round');
g = G.grade(R, []); assert.deepEqual([g.pct, G.advice(g).id], [0, 'silent']);
// chance does not pass: as many hits as notes, anywhere
{ const wild = R.mine.map(n => ({ at: rnd() * R.length, p: n.p })).sort((a, b) => a.at - b.at); assert.ok(find(R, wild).g.pct < 0.6, String(find(R, wild).g.pct)); }
// a pad that fires twice counts once, and pieces nobody asked for are left alone
{ const hits = play(R).flatMap(h => [h, { ...h, at: h.at + 0.02 }]); assert.equal(find(R, hits).g.extra, 0); }
{ const H = G.roundOf(rock, G.stepOf(rock, 'hihat'), 80); assert.equal(find(H, [...play(H), ...play({ mine: H.rest })].sort((a, b) => a.at - b.at)).g.extra, 0, 'playing the whole beat early is fine'); }
// a round under way: only what is past is missed
{ const half = G.grade(R, play(R).filter(h => h.at < 6), { upTo: 6 }); assert.ok(half.n < R.mine.length * 0.4 && half.pct > 0.95); assert.equal(half.notes.at(-1).state, null); }
assert.deepEqual([[18, { between: [2, 3] }], [42, { between: [4, 1] }], [9, { before: 2 }], [3, { after: 1 }], [20, { before: 3 }], [48 + 12, { on: 2 }]].map(([t, w]) => [G.placeOf(t), w]).filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)), []);

// ---- what comes next
const good = { hits: 90, pct: 0.86, spots: [] }, great = { hits: 90, pct: 0.97, spots: [] }, bad = { hits: 90, pct: 0.6, spots: [{ t: 24, p: 'kick', n: 8, bad: 6 }] }, awful = { ...bad, pct: 0.3 };
let s = G.fresh(rock), say; const go = x => { ({ state: s, say } = G.advance(rock, s, x)); return say; };
assert.deepEqual([s.step, s.bpm], ['hihat', 60]); assert.equal(go({ hits: 0, pct: 0, spots: [] }), 'silent'); assert.equal(s.fails, 0);
assert.deepEqual([go(good), s.step, go(good), s.step, go(good), s.step], ['step', 'hs', 'step', 'hk', 'step', 'all']); assert.deepEqual(s.passed, ['hihat', 'hs', 'hk']);
assert.deepEqual([go(good), s.bpm, go(great), s.bpm], ['faster', 65, 'faster', 75]);
assert.deepEqual([go(bad), s.bpm], ['again', 75]); assert.deepEqual([go(bad), s.step, s.bpm, s.spot], ['spot', 'spot', 65, 24], 'twice: only the hard spot, slower');
assert.deepEqual([go(good), s.step, s.bpm, s.spot], ['back', 'all', 70, null]);
assert.deepEqual([go(awful), s.bpm], ['slower', 65], 'far from it: slower at once');
for (let i = 0; s.step === 'all' && i < 20; i++) go(good); assert.deepEqual([s.step, s.bpm, say], ['band', 95, 'step'], 'at the tempo of the lesson comes the band');
assert.equal(go(good), 'done'); assert.equal(s.done, true); assert.equal(G.nextLesson('rock').id, 'push'); assert.equal(G.nextLesson(G.LESSONS.at(-1).id), null);
s = { ...G.fresh(rock), bpm: G.SLOWEST }; assert.equal(go(awful), 'again', 'there is a slowest');
// the hard spot: two beats, twice a bar, with everything in them
{ const sp = G.spotStep(G.lessonOf('pop'), 18); assert.equal(sp.from, 1); assert.deepEqual(sp.bars[0].filter(x => x.p === 'kick').map(x => x.t), [6, 12, 30, 36]); assert.ok(G.roundOf(G.lessonOf('pop'), sp, 50).mine.length > 40); }
for (const l of G.LESSONS) for (const b of l.bars.keys()) for (const x of G.strokes(l.bars[b])) { const sp = G.spotStep(l, b * G.BAR + x.t); assert.ok(sp.bars[0].some(y => y.p === x.p && y.t + sp.from * G.TPB === x.t), `${l.id}: the hard spot has the stroke it is about`); }

// ---- what the browser keeps
const kept = { lesson: 'pop', lessons: { pop: { ...G.fresh(G.lessonOf('pop')), step: 'spot', spot: 18, bpm: 70, back: 80 }, gone: {}, rock: { step: 'x', bpm: 'y' } }, log: { pop: { box: 1, due: 5, day: 4, best: 0.9, tries: 2 }, rock: { box: 'a' } }, map: { 31: 'snare', 200: 'kick', 33: 'cow' }, days: { 20000: 300, x: 3 }, lag: 0.08 };
const back = G.cleanSaved(JSON.parse(JSON.stringify(kept)));
assert.deepEqual([back.lesson, back.lessons.pop.step, back.lessons.pop.spot, back.lessons.rock.step, back.lessons.rock.bpm, Object.keys(back.lessons).length, Object.keys(back.log), back.map, back.days, back.lag], ['pop', 'spot', 18, 'hihat', 60, 2, ['pop'], { 31: 'snare' }, { 20000: 300 }, 0.08]);
for (const x of [null, [], 'x', 3, { lessons: 5, log: [], map: null }]) assert.equal(G.cleanSaved(x).lesson, 'first');
assert.deepEqual([G.streak({ 10: 5, 9: 5, 7: 5 }, 10), G.streak({ 9: 5, 8: 5 }, 10), G.streak({ 7: 5 }, 10)], [2, 2, 0]);
console.log('Drum lessons: twelve beats taken apart and joined, rounds graded with the kit\'s delay found by itself, mistakes named, the next step');
