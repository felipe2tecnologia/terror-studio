// Rhythm on the Harmony page (web/rhythm.js) and its score (web/score.js): chords placed in time, the comping patterns
// (the anticipation, a change of chord always heard), the music laid out in seconds with swing, the figures a score
// shows (dotted notes, ties over the beat and the bar line, triplets, rests), key signatures, what the Looper gets and
// plays, and the score drawn as SVG.
import assert from 'node:assert/strict';
import { TPB, BAR, COMPS, compOf, LEVELS, slotsOf, totalBeats, slotAt, compHits, arrange, notate, keySignature, looperBars, secOf, phraseRhythm } from '../../web/rhythm.js';
import { scoreSvg, staffPos, keyAlters } from '../../web/score.js';
import { phrase, fingering } from '../../web/melody.js';
import { progressionChords, PROGRESSIONS, FIELDS } from '../../web/harmony.js';
import { voicings } from '../../web/keys.js';
import { LoopEngine } from '../../web/looper_engine.js';

// Chords in time: 4, 2, 2 and 8 beats.
const sl = slotsOf([4, 2, 2, 8]);
assert.deepEqual(sl.map(s => s.start), [0, 4, 6, 8]); assert.equal(totalBeats(sl), 16);
assert.equal(slotAt(sl, 0), 0); assert.equal(slotAt(sl, 5 * TPB), 1); assert.equal(slotAt(sl, 6 * TPB), 2); assert.equal(slotAt(sl, 15 * TPB), 3); assert.equal(slotAt(sl, 16 * TPB), 0);

// Every pattern: hits inside the progression, in order, none overlapping, every chord heard from its first beat.
for (const c of COMPS) {
  for (const bass of [false, true]) {
    const h = compHits(sl, c, { bass });
    h.forEach((x, k) => { assert.ok(x.start >= 0 && x.dur > 0 && x.start + x.dur <= 16 * TPB, c.id); if (k) assert.ok(h[k - 1].start + h[k - 1].dur <= x.start, `${c.id}: overlap`); });
    for (const s of sl) assert.ok(h.some(x => x.i === s.i && x.start >= s.start * TPB - 6 && x.start <= s.start * TPB + TPB), `${c.id}: chord ${s.i} heard`);
  }
  assert.ok(c.name && c.text, c.id);
}
assert.equal(compOf('nope').id, 'halves');
// Beats 1 and 3 is how the chords sounded before: two halves a bar.
assert.deepEqual(compHits(slotsOf([4, 4]), compOf('halves')).map(h => [h.start, h.dur, h.i]), [[0, 24, 0], [24, 24, 0], [48, 24, 1], [72, 24, 1]]);
// The anticipation: the next chord on the "and" of 4, held over the bar line; the next bar's beat 1 is not struck again.
const push = compHits(slotsOf([4, 4, 4]), compOf('push'));
assert.deepEqual(push.filter(h => h.push).map(h => [h.start, h.dur, h.i]), [[42, 18, 1], [90, 18, 2], [138, 6, 0]]);
assert.ok(!push.some(h => h.start === 48 || h.start === 96), 'tied over, not struck');
assert.ok(push.find(h => h.start === 0).afterPush, 'the first beat is left out by the Looper when the progression repeats');
// A chord that starts with no hit in its first beat gets one: two-beat chords under the Charleston.
const ch = compHits(slotsOf([2, 2]), compOf('charleston'));
assert.ok(ch.some(h => h.start === 24 && h.i === 1));
// Reggae: the chord on 2 and 4 only, the bass on 1.
assert.deepEqual(compHits(slotsOf([4]), compOf('reggae')).map(h => h.start), [12, 36]);
assert.deepEqual(compHits(slotsOf([4]), compOf('reggae'), { bass: true }).map(h => h.start), [0, 24]);
// Bossa nova: a two-bar pattern.
assert.deepEqual(compHits(slotsOf([4, 4]), compOf('bossa')).map(h => h.start), [0, 18, 36, 60, 78]);

// Seconds: a beat is beatS; with swing the "and" of a beat falls two thirds in.
assert.equal(secOf(12, 0.5), 0.5); assert.equal(secOf(6, 0.6), 0.3); assert.ok(Math.abs(secOf(6, 0.6, true) - 0.4) < 1e-12); assert.ok(Math.abs(secOf(4, 0.6, true) - 0.2) < 1e-12);
// The music laid out: one chunk a bar, the chords' starts marked, keys and bass for each hit, the melody in its place.
const chords = progressionChords(0, 'major', PROGRESSIONS.major[0]), vo = voicings(chords);
const s4 = slotsOf([4, 4, 4, 4]), mel = phrase(chords, { rnd: () => 0.3 });
const m = arrange({ slots: s4, voicings: vo, comp: compOf('quarters'), melody: mel, bpm: 120 });
assert.equal(m.chunks.length, 4); assert.equal(m.length, 8); assert.equal(m.beatS, 0.5);
assert.deepEqual(m.marks.map(x => [x.at, x.i]), [[0, 0], [2, 1], [4, 2], [6, 3]]);
assert.equal(m.chunks[1].at, 2);
assert.equal(m.chunks[0].events.filter(e => e.kind === 'keys').length, 4 * vo[0].notes.length);
assert.equal(m.chunks[0].events.filter(e => e.kind === 'bass').length, 2);
assert.equal(m.chunks[0].events.filter(e => e.kind === 'lead').length, 4);
assert.ok(m.chunks.every(c => c.events.every(e => e.at >= 0 && e.at < 2.1 && e.dur > 0)));
const swung = arrange({ slots: s4, voicings: vo, comp: compOf('shuffle'), bpm: 120 });
assert.ok(swung.swing && swung.chunks[0].events.some(e => e.kind === 'keys' && Math.abs(e.at - 1 / 3) < 0.02), 'the shuffle swings the "and"s');

// Figures: a bar of quarters; eighths; a dotted quarter and an eighth; a syncopated quarter kept whole inside half a
// bar; a note over the middle of the bar cut in two and tied; over the bar line, tied into the next bar; rests.
const fig = (items, total = BAR) => notate(items, total).map(b => b.map(p => `${p.rest ? 'r' : ''}${p.len}${p.tieOut ? '~' : ''}`).join(' '));
const it = (...pairs) => pairs.map(([start, dur]) => ({ start, dur }));
assert.deepEqual(fig(it([0, 12], [12, 12], [24, 12], [36, 12])), ['12 12 12 12']);
assert.deepEqual(fig(it([0, 18], [18, 6], [24, 24])), ['18 6 24']);
assert.deepEqual(fig(it([0, 6], [6, 12], [18, 6], [24, 24])), ['6 12 6 24']);
assert.deepEqual(fig(it([0, 12], [12, 24], [36, 12])), ['12 12~ 12 12']);
assert.deepEqual(fig(it([0, 42], [42, 18], [60, 36]), 96), ['36~ 6 6~', '12 12~ 24']);
assert.deepEqual(fig(it([12, 6], [36, 6])), ['r12 6 r6 r12 6 r6']);
assert.deepEqual(fig(it([0, 48])), ['48']); assert.deepEqual(fig([]), ['r48']);
assert.deepEqual(fig(it([0, 6], [6, 6], [12, 4], [16, 4], [20, 4], [24, 24])), ['6 6 4 4 4 24']);
const pieces = notate(it([0, 18], [18, 6], [24, 4], [28, 4], [32, 4], [36, 12]), BAR)[0];
assert.deepEqual(pieces.map(p => [p.base, p.dots, !!p.triplet]), [[12, 1, false], [6, 0, false], [6, 0, true], [6, 0, true], [6, 0, true], [12, 0, false]]);
// Every phrase in every rhythm cuts into figures that add up to its bars.
for (const { id } of LEVELS) for (const p of PROGRESSIONS.minor) {
  const cs = progressionChords(9, 'minor', p), ns = phrase(cs, { level: id, rnd: () => 0.42 }), T = cs.length * BAR;
  const bars = notate(ns, T);
  assert.equal(bars.length, cs.length);
  for (const b of bars) {
    assert.equal(b.reduce((a, x) => a + x.len, 0), BAR, `${id} ${p.id}: a full bar`);
    for (const x of b) assert.ok([48, 24, 12, 6, 3].includes(x.base) && x.dots <= 1, `${id}: a figure ${x.len}`);
  }
}
// The phrase's rhythms: the chord's first note on beat 1, an anticipation at the end when asked, the held note marked.
for (const { id } of LEVELS) for (const beats of [2, 4, 8]) {
  const r = phraseRhythm(id, beats, () => 0.7, { ant: id === 'sync', tieIn: true });
  assert.equal(r[0].at, 0); assert.ok(r[0].tied);
  assert.ok(r.every((x, k) => !k || r[k - 1].at + r[k - 1].dur <= x.at) && r[r.length - 1].at + r[r.length - 1].dur <= beats * TPB, `${id} ${beats}`);
  if (id === 'sync') assert.ok(r[r.length - 1].ant && r[r.length - 1].at === beats * TPB - 6);
}

// Key signatures, as the page spells the keys: F# major six sharps, Eb minor six flats, A minor none.
assert.deepEqual([0, 7, 2, 9, 4, 11, 6, 5, 10, 3, 8, 1].map(t => keySignature(t, 'major')), [0, 1, 2, 3, 4, 5, 6, -1, -2, -3, -4, -5]);
assert.deepEqual([9, 4, 11, 6, 1, 8, 3, 2, 7, 0, 5, 10].map(t => keySignature(t, 'minor')), [0, 1, 2, 3, 4, 5, -6, -1, -2, -3, -4, -5]);
assert.equal(FIELDS.minor.names[3], 'Eb');
assert.deepEqual(keyAlters(3), { F: 1, C: 1, G: 1 }); assert.deepEqual(keyAlters(-2), { B: -1, E: -1 });
// Where a note is written: the guitar an octave above its sound; E4 on the bottom line is 30.
assert.deepEqual(staffPos(52, 'E'), { d: 30, alter: 0, letter: 'E' });
assert.deepEqual(staffPos(63, 'Eb'), { d: 37, alter: -1, letter: 'E' });
assert.deepEqual(staffPos(60, 'B#'), { d: 34 + 0, alter: 1, letter: 'B' });
assert.equal(staffPos(59, 'Cb').d, 35);

// The Looper, bar by bar: the chord on beat 1, the one from beat 3 when it changes there, the hits of each.
const lb = looperBars(slotsOf([4, 2, 2, 8]), compOf('push'));
assert.equal(lb.length, 4);
assert.deepEqual(lb.map(b => [b.i, b.mid]), [[0, undefined], [1, 2], [3, undefined], [3, undefined]]);
assert.ok(lb[0].hits.some(h => h[0] === 42 && h[3] === 2), 'the push plays the next bar\'s chord');
assert.ok(lb[1].hits.some(h => h[0] >= 24 && h[3] === 1), 'beat 3 plays the chord from beat 3');
assert.ok(lb[0].hits.find(h => h[0] === 0)[4] === 1, 'afterPush');
// ... and plays them: the next bar's chord comes in on the "and" of 4 of bar 1.
{
  const RATE = 8000, e = new LoopEngine(RATE, 2), out = [];
  e.setTempo({ bpm: 120, beats: 4 }); e.len = 4 * RATE; e.drumStart(0);
  const two = [{ notes: [60, 64, 67], bass: 36, hits: [[0, 36, 1, 0], [42, 6, 1, 2]], bassHits: [] }, { notes: [65, 69, 72], bass: 41, hits: [[0, 12, 1, 0, 1], [12, 36, 1, 0]], bassHits: [] }];
  e.setChords(two);
  assert.equal(e.sec.chords[1].hits[0][4], 1);
  const struck = [];
  const orig = e.strike.bind(e); e.strike = (h, c, nx, bf) => { struck.push([Math.round((e.t) / RATE * 100) / 100, h[0], h[3], c === e.sec.chords[0] ? 0 : 1]); return orig(h, c, nx, bf); };
  const io = [new Float32Array(128), new Float32Array(128)], inp = [new Float32Array(128), new Float32Array(128)];
  for (let k = 0; k < Math.ceil(8 * RATE / 128); k++) e.process(inp, io, 128);
  const ticks = struck.map(s => `${s[1]}/${s[2]}`);
  assert.deepEqual(ticks.slice(0, 4), ['0/0', '42/2', '12/0', '0/0'], ticks.join(' '));
  e.setChords([{ notes: [60], bass: 36, mid: { notes: [62], bass: 38 }, hits: [[0, 24, 1, 0], [24, 24, 1, 1], [99, 1, 1]] }]);
  assert.deepEqual(e.sec.chords[0].mid, { notes: [62], bass: 38 }); assert.equal(e.sec.chords[0].hits.length, 2, 'a hit out of the bar is dropped');
}

// The score: a phrase in A minor (no accidentals in the key), staff and tablature, every number in place.
const am = progressionChords(9, 'minor', PROGRESSIONS.minor[0]), ph = fingering(phrase(am, { level: 'sync', rnd: () => 0.25 }));
const sc = scoreSvg({ notes: ph, chords: slotsOf([4, 4, 4, 4]).map(s => ({ start: s.start * TPB, name: am[s.i].name, color: am[s.i].color })), total: 4 * BAR, sig: 0, sel: { start: 48, end: 96 } });
assert.ok(!/NaN|undefined/.test(sc.svg), 'no broken numbers');
assert.equal(sc.cols.length, 4); assert.ok(sc.cols.every(c => c.x1 > c.x0 && c.X(0) > c.x0 && c.X(47) < c.x1));
assert.equal((sc.svg.match(/class="schead /g) || []).length, notate(ph, 4 * BAR).flat().filter(p => !p.rest).length, 'a head for each figure');
assert.equal((sc.svg.match(/class="sctabno /g) || []).length, notate(ph, 4 * BAR).flat().filter(p => !p.rest && !p.tieIn).length, 'a fret for each note played');
assert.equal((sc.svg.match(/class="scchord"/g) || []).length, 4);
assert.ok(sc.svg.includes('class="scsel"') && sc.svg.includes('class="screpeat"'));
// Two lines of four bars; the second page starts at bar 9.
const long = scoreSvg({ notes: [], total: 12 * BAR, from: 8, perLine: 4, lines: 2, slash: true });
assert.deepEqual(long.cols.map(c => c.bar), [8, 9, 10, 11]);
// A rhythm chart: slashes, stems up, ties for the push.
const chart = scoreSvg({ notes: compHits(slotsOf([4, 4]), compOf('push')), total: 2 * BAR, slash: true });
assert.ok(chart.svg.includes('schead slash') && chart.svg.includes('class="sctie"') && !chart.svg.includes('sctabno'));
// Accidentals: Bb major's B and E are in the key; an E natural gets its sign, once in the bar.
const acc = scoreSvg({ notes: [{ start: 0, dur: 12, midi: 64, name: 'E', role: 'chord' }, { start: 12, dur: 12, midi: 64, name: 'E', role: 'chord' }, { start: 24, dur: 12, midi: 62, name: 'D', role: 'chord' }, { start: 36, dur: 12, midi: 63, name: 'Eb', role: 'chord' }], total: BAR, sig: -2 });
assert.equal((acc.svg.match(/♮/g) || []).length, 1); assert.equal((acc.svg.match(/class="scacc"[^>]*>♭/g) || []).length, 2 + 1);

console.log(`Rhythm: chords in time, ${COMPS.length} comping patterns, ${LEVELS.length} phrase rhythms, swing, the figures of a score, key signatures, the Looper's comping and the score drawn checked.`);

// A progression is whole bars: the last chord lasts to the bar line.
{
  const { wholeBars } = await import('../../web/rhythm.js');
  assert.deepEqual(wholeBars([2, 8]), [2, 10]);
  assert.deepEqual(wholeBars([2, 2, 4]), [2, 2, 4]);
  assert.deepEqual(wholeBars([4, 2]), [4, 4]);
  assert.deepEqual(wholeBars([]), []);
  console.log('whole bars ok');
}
