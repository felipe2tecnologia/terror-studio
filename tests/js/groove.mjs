// The drum lessons (web/groove.js, groove_lessons.js, beat_editor.js) with made-up players: every lesson and every exercise
// can be played and passed, the delay of the kit is found from the hits, each kind of mistake is named, what comes next
// follows from the round, and today's practice fits the player.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const version = readFileSync(new URL('../../web/app.js', import.meta.url), 'utf8').match(/export const VERSION = '([^']+)'/)[1];
const load = f => import(new URL(`../../web/${f}?v=${version}`, import.meta.url));
const G = await load('groove.js'), { PROGRESSIONS } = await load('harmony.js'), { COMPS } = await load('rhythm.js'), { gridOf, barsFrom } = await load('beat_editor.js');

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 0.87;
const LOUD = { X: 120, x: 85, g: 30 };
/** A player: each note with its own error (s): sd, a delay, and edit(note) -> null (not played), { p }, { dt } or { vel }. */
const play = (round, { sd = 0.012, delay = 0, edit = () => ({}) } = {}) => round.mine.map(n => { const e = edit(n); return e && { at: n.at + delay + gauss() * sd + (e.dt || 0), p: e.p || n.p, vel: e.vel || LOUD[n.v] }; }).filter(Boolean);
const find = (round, hits, guess = 0, wide = true) => { const lag = G.findLag(round.mine, hits, guess, wide); return { lag, g: G.grade(round, hits, { lag }) }; };
const roundOf = (l, more, bpm = l.bpm[0]) => G.roundOf(G.compose(l, more), bpm);

// ---- the lessons themselves
assert.equal(new Set(G.LESSONS.map(l => l.id)).size, G.LESSONS.length); assert.equal(new Set(G.LESSONS.map(l => l.name)).size, G.LESSONS.length, 'no two lessons of one name');
assert.ok(G.LESSONS.length >= 140 && G.TRACKS.length === 14); for (const t of G.TRACKS) assert.ok(t.lessons.length >= 8, t.id);
let ways = 0;
for (const l of G.LESSONS) {
  const { T, n, u } = G.meterOf(l), steps = G.stepsOf(l), bars = G.barsOf(l); assert.equal(T, n * u);
  assert.ok(l.bpm[0] >= G.SLOWEST && l.bpm[0] < l.bpm[1] && l.bpm[1] <= G.FASTEST, l.id); assert.ok(l.level >= 1 && l.level <= 5 && l.name && l.tip, l.id);
  if (l.band) { assert.ok(PROGRESSIONS.major.some(p => p.id === l.band[0]), `${l.id}: ${l.band[0]}`); assert.ok(COMPS.some(c => c.id === l.band[1]), l.id); }
  for (const b of l.bars || []) for (const [k, r] of Object.entries(b)) if (k !== 'H') { assert.ok(G.LETTER[k], `${l.id} ${k}`); assert.ok(T % r.length === 0 && /^[xXg.]+$/.test(r), `${l.id} ${k}: ${r}`); }
  for (const b of bars) {
    const at = {}; for (const s of b) if (!['kick', 'pedal'].includes(s.p)) at[s.t] = (at[s.t] || 0) + 1; assert.ok(Math.max(0, ...Object.values(at)) <= 2, `${l.id}: two hands`);
    const hands = b.filter(s => s.hand); if (hands.length) assert.equal(hands.length, b.filter(s => !['kick', 'pedal'].includes(s.p)).length, `${l.id}: a hand for every stroke`);
  }
  assert.ok(steps.some(s => s.id === 'all'), l.id); assert.equal(steps.at(-1).id, l.band ? 'band' : 'all');
  // every step and every exercise, slow and at tempo: a steady player passes, whatever delay a tablet may have
  for (const more of [...steps.map(s => ({ ex: 'parts', step: s.id })), ...G.exercisesOf(l).filter(x => x.id !== 'parts').map(x => ({ ex: x.id, seed: 3 }))]) for (const bpm of l.bpm) {
    const R = roundOf(l, more, bpm), id = `${l.id} ${more.ex} ${more.step || ''} ${bpm}`; ways++;
    assert.ok(R.mine.length >= 4, `${id}: ${R.mine.length} strokes`); assert.ok(R.length < 80, `${id}: ${R.length} s`); assert.ok(R.mine.every(x => x.at >= 0 && x.at < R.length && G.PIECES.includes(x.p)), id);
    if (more.ex === 'parts') assert.equal(R.bars % G.stepOf(l, more.step).bars.length, 0, `${id}: whole times the beat`);
    for (const delay of [0, 0.06, 0.15]) { const hits = play(R, { delay, sd: 0.008 }), room = 0.45 * Math.min(...R.mine.slice(1).map((x, i) => x.at - R.mine[i].at).filter(d => d > 1e-6)); if (delay >= room || hits.length < 6) continue;
      const { lag, g } = find(R, hits); assert.ok(Math.abs(lag - delay) < 0.02, `${id}: delay ${delay} found as ${lag}`); assert.ok(g.pct > 0.93, `${id}: ${g.pct}`); }
  }
}
assert.ok(ways > 2500, String(ways));

// ---- the exercises, one by one
const rock = G.lessonOf('rock'), sameBar = (a, b) => JSON.stringify(a) === JSON.stringify(b), bars = (l, ex, more = {}) => G.compose(l, { ex, ...more }).bars;
{ const c = G.compose(rock, { ex: 'parts', step: 'hihat' }), H = G.roundOf(c, 80); assert.equal(H.rest.length, 8 * 4, 'the hi-hat alone: the page plays kick and snare'); assert.ok(c.bars.every(b => b.click)); assert.ok(G.compose(rock, { ex: 'parts', step: 'band' }).bars.every(b => !b.click), 'no click with the band'); assert.equal(G.compose(rock, { ex: 'parts', step: 'band', band: 12 }).bars.length, 12); }
{ const seen = new Set(); for (let s = 1; s < 30; s++) { const v = bars(rock, 'vary', { seed: s }); assert.equal(v.length, 8); for (let i = 0; i < 8; i += 2) assert.ok(sameBar(v[i].s, v[i + 1].s), 'each twice'); for (const b of v) assert.deepEqual(b.s.filter(x => x.p === 'snare').map(x => x.t), [12, 36], 'the 2 and the 4 stay'); seen.add(JSON.stringify(v)); } assert.ok(seen.size > 25, 'another one each time'); assert.ok(sameBar(bars(rock, 'vary', { seed: 5 }), bars(rock, 'vary', { seed: 5 })), 'a seed gives the same again'); }
for (const l of G.LESSONS.filter(x => G.exercisesOf(x).some(e => e.id === 'fills'))) for (let s = 1; s < 8; s++) { const f = bars(l, 'fills', { seed: s }), at = {}; assert.equal(f[4].s[0].p, 'crash', l.id); assert.ok(f[4].s.some(x => x.p === 'kick' && !x.t), l.id); assert.ok(!sameBar(f[3].s, f[2].s), `${l.id}: a fill`); for (const x of [...f[3].s.map(y => ({ ...y, b: 3 })), ...f[4].s.map(y => ({ ...y, b: 4 }))]) if (!['kick', 'pedal'].includes(x.p)) { const k = `${x.b}|${x.t}`; at[k] = (at[k] || 0) + 1; assert.ok(at[k] <= 2, `${l.id} ${s}: two hands in the fill`); } }
for (const l of G.LESSONS.filter(x => G.exercisesOf(x).some(e => e.id === 'vary'))) for (let s = 1; s < 12; s++) for (const b of bars(l, 'vary', { seed: s })) { const at = {}; for (const x of b.s) if (!['kick', 'pedal'].includes(x.p)) at[x.t] = (at[x.t] || 0) + 1; assert.ok(Math.max(...Object.values(at)) <= 2, `${l.id} ${s}: two hands in the variation`); if (b.s.some(x => x.p === 'pedal')) assert.ok(!b.s.some(x => x.p === 'hihat'), `${l.id}: the left foot has the hi-hat`); }
assert.deepEqual(bars(rock, 'dark').map(b => b.click), [true, true, false, false, true, true, false, false]); assert.deepEqual(bars(rock, 'memory').map(b => b.show), [true, true, false, false, false, false, false, false]);
{ const e = bars(rock, 'echo'); assert.deepEqual(e.map(b => b.who), ['page', 'you', 'page', 'you', 'page', 'you', 'page', 'you']); for (let i = 0; i < 8; i += 2) assert.ok(sameBar(e[i].s, e[i + 1].s), 'what is heard is what is asked'); assert.ok(e.every(b => !b.show)); }
{ const R = roundOf(rock, { ex: 'solo' }), T = R.barS; assert.deepEqual(R.score.bars.map(b => b.who), ['you', 'you', 'you', 'free', 'you', 'you', 'you', 'free']); const own = [0.1, 0.4, 0.8, 1.3].map(d => ({ at: 3 * T + d, p: 'tom1' })), { g } = find(R, [...play(R), ...own].sort((a, b) => a.at - b.at)); assert.equal(g.extra, 0, 'the free bar is free'); assert.equal(g.free.length, 4); assert.ok(g.pct > 0.95); }
{ const R = roundOf(rock, { ex: 'echo' }), { g } = find(R, [...play(R), ...play({ mine: R.rest })].sort((a, b) => a.at - b.at)); assert.equal(g.extra, 0, 'playing along with what is heard costs nothing'); }

// ---- odd meters
{ const w = G.LESSONS.find(l => l.meter && G.meterOf(l).n === 3 && G.meterOf(l).u === G.TPB), R = roundOf(w, { step: 'all' }, 60); assert.equal(R.barS, 3); assert.equal(R.clicks.filter(c => !c.count).length, 24); assert.equal(R.lead, 3); }

// ---- a pad: General MIDI, or what the player taught
assert.deepEqual([36, 38, 37, 42, 46, 48, 45, 43, 49, 51, 44, 99].map(n => G.padOf(n)), ['kick', 'snare', 'rim', 'hihat', 'openhat', 'tom1', 'tom2', 'floor', 'crash', 'ride', 'pedal', 'other']); assert.equal(G.padOf(31, { 31: 'snare' }), 'snare');
const R = roundOf(rock, { step: 'all' }, 80); assert.deepEqual([R.mine.length, R.mine.slice(0, 3).map(n => [n.p, n.t])], [8 * 12, [['hihat', 0], ['kick', 0], ['hihat', 6]]]);
{ const { g } = find(R, play(R, { edit: n => (n.p === 'hihat' ? { p: 'openhat' } : {}) })); assert.ok(g.pct > 0.95, 'a hi-hat is a hi-hat, however open'); }
{ const J = roundOf(G.lessonOf('j1'), { step: 'all' }), { g } = find(J, play(J, { edit: n => (n.p === 'ride' ? { p: 'crash' } : {}) })); assert.ok(g.pct > 0.95, 'a kit with one cymbal can play the ride'); }

// ---- a known delay moves little from one round to the next, and nothing played leaves it alone
assert.equal(G.findLag(R.mine, [], 0.08), 0.08);
{ const { lag } = find(R, play(R, { delay: 0.1 }), 0.08, false); assert.ok(Math.abs(lag - 0.1) < 0.01); }

// ---- each mistake by its name
const kickOn3 = n => n.p === 'kick' && n.t === 24;
let { g } = find(R, play(R, { edit: n => (kickOn3(n) && n.bar % 4 ? null : n.p === 'snare' && n.bar < 3 ? null : n.p === 'hihat' && n.i % 5 === 0 ? null : {}) }));
assert.ok(g.pct < G.PASS); assert.deepEqual(G.advice(g), { id: 'spot', p: 'kick', t: 24, bad: 6, n: 8 }); assert.deepEqual(G.placeOf(24), { on: 3 });
({ g } = find(R, play(R, { edit: n => (n.p === 'kick' ? { p: 'snare' } : {}) })));
assert.deepEqual([g.wrong[0], G.advice(g).id], [{ want: 'kick', got: 'snare', times: 16 }, 'wrong'], 'the snare where the kick goes'); assert.ok(g.notes.filter(x => x.state === 'wrong').every(x => x.by === 'snare'));
({ g } = find(R, play(R, { edit: n => (n.p === 'snare' ? { p: 'tom1' } : {}) }))); assert.deepEqual(g.wrong[0], { want: 'snare', got: 'tom1', times: 16 }, 'a pad this beat does not have');
({ g } = find(R, [...play(R), ...R.mine.filter(n => n.p === 'hihat').map(n => ({ at: n.at + 0.19, p: 'hihat' }))].sort((a, b) => a.at - b.at)));
assert.equal(G.advice(g).id, 'extra'); assert.ok(g.pct < G.PASS, 'hitting everything all the time is not playing the beat');
({ g } = find(R, play(R, { edit: n => ({ dt: -0.1 * n.at / R.length }) }))); assert.equal(G.advice(g).id, 'rush'); assert.ok(g.drift < -0.07);
({ g } = find(R, play(R, { edit: n => (n.p === 'kick' ? { dt: 0.045 } : {}) }))); assert.ok(g.pct >= G.PASS); assert.equal(G.advice(g).id, 'limb'); assert.equal(G.advice(g).p, 'kick'); assert.ok(G.advice(g).ms > 35, 'the kick after the hand');
({ g } = find(R, play(R))); assert.equal(G.advice(g), null, 'nothing to say about a good round');
g = G.grade(R, []); assert.deepEqual([g.pct, G.advice(g).id], [0, 'silent']);
{ const O = roundOf(G.lessonOf('open'), { step: 'all' }); ({ g } = find(O, play(O, { edit: n => (n.p === 'openhat' ? { p: 'hihat' } : {}) }))); assert.ok(g.pct > 0.95); assert.equal(G.advice(g).id, 'open'); assert.equal(G.advice(g).times, G.advice(g).n); ({ g } = find(O, play(O))); assert.notEqual(G.advice(g)?.id, 'open'); }
{ const F = roundOf(G.LESSONS.find(l => l.bars && l.bars.every(b => /X/.test(b.s || '') && /g/.test(b.s || ''))), { step: 'all' }); ({ g } = find(F, play(F, { edit: () => ({ vel: 90 }) }))); assert.equal(G.advice(g).id, 'flat', 'loud and soft alike'); ({ g } = find(F, play(F))); assert.notEqual(G.advice(g)?.id, 'flat'); }
// chance does not pass: as many hits as notes, anywhere
for (let i = 0; i < 20; i++) { const wild = R.mine.map(n => ({ at: rnd() * R.length, p: n.p })).sort((a, b) => a.at - b.at), { g: w } = find(R, wild); assert.ok(w.pct < 0.65, String(w.pct)); }
// a pad that fires twice counts once, and pieces the page plays are left alone
{ const hits = play(R).flatMap(h => [h, { ...h, at: h.at + 0.02 }]); assert.equal(find(R, hits).g.extra, 0); }
{ const H = roundOf(rock, { step: 'hihat' }, 80); assert.equal(find(H, [...play(H), ...play({ mine: H.rest })].sort((a, b) => a.at - b.at)).g.extra, 0, 'playing the whole beat early is fine'); }
// a round under way: only what is past is missed
{ const half = G.grade(R, play(R).filter(h => h.at < 6), { upTo: 6 }); assert.ok(half.n < R.mine.length * 0.4 && half.pct > 0.95); assert.equal(half.notes.at(-1).state, null); }
for (const [t, w, m] of [[18, { between: [2, 3] }], [42, { between: [4, 1] }], [9, { before: 2 }], [3, { after: 1 }], [20, { before: 3 }], [48 + 12, { on: 2 }], [16, { on: 5 }, { n: 6, u: 4 }]]) assert.deepEqual(G.placeOf(t, m), w);

// ---- what comes next, by parts
const good = { hits: 90, pct: 0.86, spots: [] }, great = { hits: 90, pct: 0.97, spots: [] }, bad = { hits: 90, pct: 0.6, spots: [{ t: 24, p: 'kick', n: 8, bad: 6 }] }, awful = { ...bad, pct: 0.3 }, none = { hits: 0, pct: 0, spots: [] };
const lo = rock.bpm[0], hi = rock.bpm[1]; let s = G.fresh(rock), say; const go = x => { ({ state: s, say } = G.advance(rock, s, x)); return say; };
assert.deepEqual([s.step, s.bpm], ['hihat', lo]); assert.equal(go(none), 'silent'); assert.equal(s.fails, 0);
assert.deepEqual([go(good), s.step, go(good), s.step, go(good), s.step], ['step', 'hs', 'step', 'hk', 'step', 'all']); assert.deepEqual(s.passed, ['hihat', 'hs', 'hk']);
assert.deepEqual([go(good), s.bpm, go(great), s.bpm], ['faster', lo + 5, 'faster', lo + 15]);
assert.deepEqual([go(bad), s.bpm], ['again', lo + 15]); assert.deepEqual([go(bad), s.step, s.bpm, s.spot], ['spot', 'spot', lo + 5, 24], 'twice: only the hard spot, slower');
assert.deepEqual([go(good), s.step, s.bpm, s.spot], ['back', 'all', lo + 10, null]);
assert.deepEqual([go(awful), s.bpm], ['slower', lo + 5], 'far from it: slower at once');
for (let i = 0; s.step === 'all' && i < 20; i++) go(good); assert.deepEqual([s.step, s.bpm, say], ['band', hi, 'step'], 'at the tempo of the lesson comes the band');
assert.equal(go(good), 'done'); assert.equal(s.done, true); assert.equal(G.nextLesson(G.LESSONS.at(-1).id), null); assert.equal(G.nextLesson('my1'), null); assert.equal(G.nextLesson(G.LESSONS[0].id).id, G.LESSONS[1].id);
s = { ...G.fresh(rock), bpm: G.SLOWEST }; assert.equal(go(awful), 'again', 'there is a slowest');
// the hard spot: two beats, twice a bar, with everything in them
for (const l of G.LESSONS.filter(x => x.bars)) { const { T } = G.meterOf(l); G.barsOf(l).forEach((b, k) => { for (const x of b) { const sp = G.spotStep(l, k * T + x.t); if (sp) assert.ok(sp.bars[0].some(y => y.p === x.p && y.t + sp.from * G.TPB === x.t), `${l.id}: the hard spot has the stroke it is about`); } }); }
// ---- and in the other exercises
{ let e = G.freshEx(rock); const ex = (id, x) => { const r = G.advanceEx(rock, id, e, x); e = r.state; return r.say; };
  assert.deepEqual([ex('vary', none), ex('vary', good), e.bpm, e.seed], ['silent', 'faster', lo + 5, 2]); assert.deepEqual([ex('vary', bad), ex('vary', bad), e.bpm], ['again', 'slower', lo]); e.bpm = hi; assert.deepEqual([ex('vary', great), e.bpm], ['new', hi], 'at its tempo: another one');
  e.bpm = hi + 30; assert.deepEqual([ex('vary', great), e.bpm], ['new', hi + 30], 'faster than the lesson by hand: it stays there');
  e = G.freshEx(rock); for (let i = 0; i < 60 && e.bpm < G.FASTEST; i++) ex('speed', great); assert.equal(e.bpm, G.FASTEST, 'Speed has no goal'); e = { ...G.freshEx(rock), bpm: 130, best: 125 }; assert.deepEqual([ex('speed', awful), e.bpm, e.best], ['top', 115, 125]); }

// ---- today's practice
const none0 = () => G.cleanSaved(null), learn = (o, ...ids) => { for (const id of ids) o.lessons[id] = { ...G.fresh(G.lessonOf(id)), done: true }; return o; };
for (const [o, max] of [[none0(), 1], [learn(none0(), 'first', 'rock', 'quarters', 'one', 'two', 'push'), 4], [learn(none0(), ...G.LESSONS.map(l => l.id)), 5]]) for (let d = 20000; d < 20060; d++) {
  const plan = G.dailyPlan(o, d, ['first', 'rock', 'pop'].filter(x => o.lessons[x])); assert.ok(plan.length >= 5 && plan.length <= 8);
  for (const b of plan) { const l = G.lessonOf(b.lesson); assert.equal(l.id, b.lesson); assert.ok(G.BLOCK[b.why], b.why); assert.ok(G.exercisesOf(l).some(x => x.id === b.ex), `${b.lesson} ${b.ex}`); if (b.step) assert.ok(G.stepsOf(l).some(x => x.id === b.step), `${b.lesson} ${b.step}`); assert.ok(l.level <= max, `day ${d}: ${l.id} is level ${l.level}`); }
}
assert.ok(new Set(Array.from({ length: 24 }, (_, d) => JSON.stringify(G.dailyPlan(learn(none0(), 'first', 'rock', 'pop', 'push'), 20000 + d)))).size > 10, 'not the same every day');
assert.ok(G.blockOver('Warm-up', { good: 2, rounds: 2 }) && G.blockOver('Warm-up', { good: 0, rounds: 4 }) && !G.blockOver('Warm-up', { good: 1, rounds: 3 }));
for (let i = 1; i < 60; i++) { const x = G.surprise(none0(), G.random(i)); assert.ok(G.lessonOf(x.lesson).level <= 1 && G.exercisesOf(G.lessonOf(x.lesson)).some(e => e.id === x.ex)); }

// ---- the player's own beats, and the grid they are written on
const own = { id: 'my123', name: '  <b>x</b> ', bpm: [80, 110], bars: [{ h: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', k: 'x.......x.......', z: 'x...', t: '................' }] }, mine = G.ownBeat(own);
assert.deepEqual([mine.name, Object.keys(mine.bars[0]), mine.own, mine.bpm], ['<b>x</b>', ['h', 's', 'k'], true, [80, 110]]); assert.deepEqual(G.stepsOf(mine).map(x => x.id), ['hihat', 'hs', 'hk', 'all', 'band']);
for (const x of [null, 3, {}, { id: 'rock', bars: own.bars }, { id: 'my1', bars: [] }, { id: 'my1', bars: [{}] }, { id: 'my1', bars: [{ h: '<img>' }] }, { id: 'my1', bars: Array(5).fill(own.bars[0]) }]) assert.equal(G.ownBeat(x), null);
{ let n = 0; const plain = l => G.barsOf(l).map(b => b.map(({ hand, ...x }) => x)); for (const l of G.LESSONS) { const g2 = gridOf(l); if (!g2) continue; n++; assert.deepEqual(plain({ bars: barsFrom(g2) }), plain(l), `${l.id} on the grid and back`); } assert.ok(n > 80, String(n)); }

// ---- what the browser keeps
const kept = { lesson: 'my123', ex: 'dark', mine: [own, { id: 'x' }], lessons: { pop: { ...G.fresh(G.lessonOf('pop')), step: 'spot', spot: 18, bpm: 70, back: 80 }, gone: {}, rock: { step: 'x', bpm: 'y' }, my123: { step: 'hs', bpm: 90, passed: ['hihat', 'no'] } }, exs: { rock: { dark: { bpm: 90, ok: 2, best: 85, seed: 3 }, no: {} } }, log: { pop: { box: 1, due: 5, day: 4, best: 0.9, tries: 2 }, rock: { box: 'a' } }, map: { 31: 'snare', 200: 'kick', 33: 'cow', 47: 'tom', 60: 'tom', 34: 'cymbal' }, days: { 20000: 300, x: 3 }, lag: 0.08, day: { d: 20000, i: 1, good: 1, rounds: 2, res: [true], plan: G.dailyPlan(none0(), 20000) } };
const back = G.cleanSaved(JSON.parse(JSON.stringify(kept)));
assert.deepEqual([back.lesson, back.ex, back.mine.length, back.lessons.pop.step, back.lessons.pop.spot, back.lessons.rock.step, back.lessons.rock.bpm, back.lessons.my123.passed, Object.keys(back.lessons).length, back.exs.rock, Object.keys(back.log), back.days, back.lag, back.day.i],
  ['my123', 'dark', 1, 'spot', 18, 'hihat', lo, ['hihat'], 3, { dark: { bpm: 90, ok: 2, fails: 0, seed: 3, best: 85 } }, ['pop'], { 20000: 300 }, 0.08, 1]);
assert.deepEqual(back.map, { 31: 'snare', 34: 'crash', 60: 'tom1' }, 'the pads taught to the first version');
assert.equal(G.cleanSaved({ day: { d: 1, i: 0, plan: [{ lesson: 'gone', ex: 'parts', why: 'Warm-up' }] } }).day, null); assert.deepEqual(G.cleanSaved(JSON.parse(JSON.stringify(back))), back, 'kept as it is the next time');
for (const x of [null, [], 'x', 3, { lessons: 5, log: [], map: null, mine: 'x', exs: 3, day: 'y' }]) assert.equal(G.cleanSaved(x).lesson, 'first');
assert.deepEqual([G.streak({ 10: 5, 9: 5, 7: 5 }, 10), G.streak({ 9: 5, 8: 5 }, 10), G.streak({ 7: 5 }, 10)], [2, 2, 0]);
console.log(`Drum lessons: ${G.LESSONS.length} beats in ${G.TRACKS.length} tracks, ${ways} rounds played and passed, mistakes named, today's practice, own beats, what is kept`);
