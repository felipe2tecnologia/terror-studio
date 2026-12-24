// The training over any progression (web/train.js): the rungs and the changes of every progression of the page, every
// idea of every language over every chord in every key, the round and its checks, how a played note is judged, the
// example, what is remembered from one day to the next, and that every text has its Portuguese.
import assert from 'node:assert/strict';
import { chordOf, progressionChords, PROGRESSIONS } from '../../web/harmony.js';
import { FEEL_KINDS } from '../../web/melody.js';
import { compOf, TPB } from '../../web/rhythm.js';
import { LANGS, IDEAS, MORE_BEATS, langOf, ideasFor, isBlue, isForm, chordsIn, changesIn, stepsOf, round, checkAt, hearNote, score, ideaLine, record, stateOf, dueIn, cleanLog, dayOf, PASS, REVIEW } from '../../web/train.js';
import { makeTranslator } from '../../web/i18n.js';
import pt from '../../web/lang/pt-BR.js';

const tr = makeTranslator(pt), mod = (n, m) => ((n % m) + m) % m;
const barsOf = (id, field = 'major', tonic = 0, tetrad = true) => progressionChords(tonic, field, PROGRESSIONS[field].find(p => p.id === id), tetrad).map(base => ({ base, chord: base, beats: 4 }));
const names = l => l.map(n => n.name).join(' '), ids = l => l.map(s => s.id);
const slot = (bars, key, lang, idea, id) => round(stepsOf(bars, lang, idea).find(s => s.id === id), bars, key, idea).slots;
const C = { tonic: 0, field: 'major' }, A = { tonic: 9, field: 'major' };

// ---- the rungs. II–V–I: three chords, three changes, and it shrinks from 4 bars a chord to half a bar.
const two = barsOf('iivi'), blues = barsOf('blues', 'major', 9), pop = barsOf('pop');
assert.deepEqual(chordsIn(two).map(i => two[i].base.name), ['Dm7', 'G7', 'C7M']);
assert.deepEqual(changesIn(two).map(c => `${two[c.a].base.name}>${two[c.b].base.name}`), ['Dm7>G7', 'G7>C7M', 'C7M>Dm7']);
assert.deepEqual(ids(stepsOf(two, 'jazz')), ['c:IIm7', 'c:V7', 'c:I7M', 'p:IIm7>V7', 'p:V7>I7M', 'p:I7M>IIm7', 'f:IIm7', 'f:V7', 'f:I7M', 'w:4', 'w:2', 'w:1', 'w:0.5']);
assert.deepEqual(stepsOf(two, 'jazz').find(s => s.id === 'w:4').plan, [{ i: 0, beats: 16 }, { i: 1, beats: 16 }, { i: 2, beats: 32 }]);
assert.deepEqual(stepsOf(two, 'jazz').find(s => s.id === 'w:0.5').plan.map(p => p.beats), [2, 2, 4]);
// The 12-bar blues has five changes, keeps its twelve bars and gets faster.
assert.deepEqual(changesIn(blues).map(c => `${blues[c.a].base.label}>${blues[c.b].base.label}`), ['I7>IV7', 'IV7>I7', 'I7>V7', 'V7>IV7', 'V7>I7']);
assert.ok(isForm(blues) && !isForm(two) && isBlue(blues) && !isBlue(two));
assert.deepEqual(stepsOf(blues, 'blues').filter(s => s.rung === 4).map(s => [s.id, s.tempo, s.plan.length]), [['t:70', 0.7, 12], ['t:85', 0.85, 12], ['t:100', 1, 12], ['t:115', 1.15, 12]]);
// Same rungs in another key; one chord alone has only the first; call and response has no rung 3.
assert.deepEqual(ids(stepsOf(barsOf('iivi', 'major', 5), 'jazz')), ids(stepsOf(two, 'jazz')));
assert.deepEqual(ids(stepsOf([two[0]], 'modal')), ['c:IIm7']); assert.deepEqual(stepsOf([], 'jazz'), []);
assert.ok(!stepsOf(blues, 'blues', 'call').some(s => s.rung === 3) && stepsOf(blues, 'blues', 'box').some(s => s.rung === 3));
// My sequence with half bars: never shorter than two beats, always whole bars.
const mine = [[1, 2], [4, 2], [0, 4]].map(([d, beats]) => { const base = chordOf(0, 'major', { d }); return { base, chord: base, beats }; });
assert.deepEqual(stepsOf(mine, 'jazz').filter(s => s.rung === 4).map(s => s.times), [4, 2, 1]);

// ---- the languages differ: over A7 to D7, jazz moves C# to C and G to F#; the blues stays in A minor.
const g = slot(blues, A, 'jazz', 'guide', 'p:I7>IV7');
assert.equal(names(g[0].aim), 'C# G'); assert.equal(names(g[1].aim), 'F# C');
const b = slot(blues, A, 'blues', 'box', 'p:I7>IV7');
assert.equal(names(b[0].notes), 'A C D E G'); assert.equal(names(b[1].notes), 'A C D E G'); assert.deepEqual(b[0].title, { root: 'A', name: 'Minor pentatonic' });
assert.equal(names(slot(blues, A, 'blues', 'blue', 'c:I7')[0].notes), 'A C D Eb E G');
const mix = slot(blues, A, 'blues', 'mix', 'p:I7>IV7'); assert.equal(names(mix[0].notes), 'A B C# E F#'); assert.equal(names(mix[1].notes), 'A C D E G');
assert.equal(slot(blues, A, 'blues', 'upper', 'c:I7')[0].title.chord, 'C#m7(b5)');
// Over a pop progression the pentatonic of the key is the major one; over a chord borrowed from the minor, the minor one.
assert.equal(names(slot(pop, C, 'rock', 'box', 'c:VIm7')[0].notes), 'C D E G A');
const bor = barsOf('modal'); assert.ok(bor[1].base.borrowed); assert.deepEqual(slot(bor, C, 'rock', 'box', `c:${bor[1].base.label}`)[0].title, { root: 'C', name: 'Minor pentatonic' });
// The V7 that goes home takes the altered; the approach falls into the 3rd of the next chord; the mode's colour.
assert.equal(slot(two, C, 'jazz', 'tension', 'p:V7>I7M')[0].title.name, 'Altered'); assert.equal(slot(blues, A, 'jazz', 'tension', 'c:I7')[0].title.name, 'Lydian dominant');
const ap = slot(two, C, 'jazz', 'approach', 'p:IIm7>V7'); assert.equal(names(ap[0].aim), 'F'); assert.ok(['Bb', 'C'].every(n => ap[0].notes.some(x => x.name === n) || n === 'Bb' && ap[0].notes.some(x => x.pc === 10)));
assert.equal(names(slot(two, C, 'modal', 'colour', 'c:IIm7')[0].aim), 'B'); assert.equal(names(slot(two, C, 'modal', 'pentup', 'c:IIm7')[0].notes), 'A C D E G');
// Ideas only where they make sense: major and minor mixed in a blues, the V7's own note in a minor key that has one.
assert.ok(ids(ideasFor('blues', blues)).includes('mix') && !ids(ideasFor('blues', pop)).includes('mix'));
const mb = barsOf('blues', 'minor', 9), epic = barsOf('epic', 'minor', 9); assert.ok(ids(ideasFor('blues', mb)).includes('lead') && !ids(ideasFor('rock', epic)).includes('lead'));
assert.equal(names(slot(mb, { tonic: 9, field: 'minor' }, 'blues', 'lead', 'c:V7')[0].aim), 'G#');

// ---- every key, progression, language, idea and rung: right intervals and names, something to land on inside the idea,
// a round of a sensible length with enough to judge, the example inside the idea and on time.
const SEMI = { 1: 0, b9: 1, 9: 2, '#9': 3, b3: 3, 3: 4, 11: 5, '#11': 6, b5: 6, 5: 7, b13: 8, 13: 9, b7: 10, 7: 11 }, PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = n => mod(PC[n[0]] + [...n.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : -1), 0), 12);
const texts = new Set(); let rounds = 0;
for (const L of LANGS) { texts.add(L.name); texts.add(L.text); assert.equal(compOf(L.comp).id, L.comp); }
for (const I of Object.values(IDEAS)) { texts.add(I.name); texts.add(I.text); }
for (const field of ['major', 'minor']) for (let tonic = 0; tonic < 12; tonic++) for (const tetrad of tonic % 4 ? [true] : [true, false]) for (const p of [...PROGRESSIONS[field], null]) {
  const bars = p ? barsOf(p.id, field, tonic, tetrad) : [0, 1, 2, 3, 4, 5, 6].map(d => { const base = chordOf(tonic, field, { d }, tetrad); return { base, chord: base, beats: 4 }; }), key = { tonic, field };
  for (const L of LANGS) for (const I of ideasFor(L.id, bars)) {
    const steps = stepsOf(bars, L.id, I.id); assert.equal(new Set(ids(steps)).size, steps.length); assert.ok([1, 2, 4].every(r => steps.some(s => s.rung === r)));
    for (const s of steps) {
      const R = round(s, bars, key, I.id), tag = `${p?.id || 'all seven'} in ${tonic} ${field}, ${L.id} ${I.id} ${s.id}`; rounds++;
      assert.ok(Number.isInteger(R.lap) && R.bars === R.lap * R.laps && R.bars >= 16 && R.bars <= 36, `${tag}: ${R.bars} bars`);
      assert.ok(R.checks.filter(c => c.kind !== 'rest').length >= 2, `${tag}: ${R.checks.length} checks`);
      for (const x of R.slots) {
        assert.ok(x.notes.length >= 2 && x.aim.length >= 1, tag); assert.equal(new Set(x.notes.map(n => n.pc)).size, x.notes.length, tag);
        assert.ok(x.aim.every(n => x.notes.some(m => m.pc === n.pc)), `${tag}: lands inside the idea`); assert.ok(x.title.chord || (x.title.root && x.title.name), tag);
        for (const n of x.notes) { assert.equal(mod(n.pc - x.chord.root.pc, 12), SEMI[n.iv], `${tag}: ${n.name} ${n.iv} over ${x.chord.name}`); assert.equal(pcOf(n.name), n.pc, `${tag}: ${n.name}`); assert.ok(FEEL_KINDS.includes(n.kind), tag); }
        if (x.title.name) texts.add(x.title.name);
      }
      const line = ideaLine(R, I.id); assert.ok(line.length, `${tag}: an example`);
      line.forEach((n, i) => {
        const x = R.slots[n.bar]; assert.ok(n.midi >= 54 && n.midi <= 79 && x.ask, tag); assert.ok(n.start >= x.start * TPB && n.start + n.dur <= (x.start + x.beats) * TPB, tag);
        if (i) assert.ok(n.start >= line[i - 1].start + line[i - 1].dur, `${tag}: one note at a time`);
        assert.ok(x.notes.some(m => m.pc === n.midi % 12), `${tag}: ${n.midi} over ${x.chord.name}`);
        if (n.start % 48 === 0) assert.ok(x.aim.some(m => m.pc === n.midi % 12), `${tag}: beat 1 lands`);
      });
      if (I.check === 'land') for (const c of R.checks) if (c.at % 48 === 0) assert.ok(line.some(n => n.start === c.at), `${tag}: the example lands where it is asked`);
    }
  }
}
assert.ok(rounds > 5000);

// ---- how a note is judged. Dm7 to G7 at 100 bpm (a beat is 600 ms, a tick 50): F or C on beat 1.
{
  const R = round(stepsOf(two, 'jazz', 'guide').find(s => s.id === 'p:IIm7>V7'), two, C, 'guide', { laps: 1 }), was = [], hit = (m, t) => hearNote(R, was, m, t, 50);
  assert.deepEqual(R.checks.map(c => [c.at, c.kind]), [[0, 'land'], [48, 'land'], [96, 'land'], [144, 'land']]);
  assert.equal(hit(65, 1), 0); assert.equal(was[0].r, 'ok'); assert.equal(hit(60, 20), 0); assert.equal(was[0].r, 'ok', 'a note after the landing only counts as in');
  hit(64, 46); assert.equal(was[1]?.r ?? null, null, 'a slide into the note is not a mistake'); hit(65, 51); assert.equal(was[1].r, 'late');
  hit(62, 95); assert.equal(was[2].r, 'wrong', 'D is in G7 but is not its 3rd or 7th');
  hit(71, 97); assert.equal(was[2].r, 'ok', 'the right note takes the place of the wrong one'); hit(62, 145); assert.equal(was[3].r, 'wrong');
  const S = score(R, was); assert.deepEqual([S.right, S.onTime, S.of, S.pct], [3, 2, 4, 0.75]); assert.equal(checkAt(R, 91), 2); assert.equal(checkAt(R, 89), 1);
}
{ // free bars: what is played stays in the idea; silence is not a mistake, but too little is nothing to judge
  const R = round(stepsOf(blues, 'blues', 'box').find(s => s.id === 'c:I7'), blues, A, 'box', { laps: 2 }), was = [], hit = (m, bar, t = 5) => hearNote(R, was, m, bar * 48 + t, 60);
  assert.equal(R.checks.length, 8); [69, 72, 74, 76, 79].forEach((m, k) => hit(m, 0, k * 6)); hit(69, 2); hit(73, 2); hit(69, 4);
  assert.deepEqual([was[0].r, was[2].r, was[4].r, was[1]], ['ok', 'wrong', 'ok', undefined]);
  let S = score(R, was); assert.deepEqual([S.right, S.of, S.few, S.hit, S.all], [2, 3, true, 7, 8]); assert.equal(S.pct, 0);
  hit(69, 5); hit(69, 6); S = score(R, was); assert.deepEqual([S.right, S.of, S.few, S.pct], [4, 5, false, 0.8]);
}
{ // call and response: two bars of the page, two of yours; the example is only the call. Space: a bar on, a bar off.
  const R = round(stepsOf(blues, 'blues', 'call').find(s => s.id === 'c:I7'), blues, A, 'call', { laps: 2 });
  assert.deepEqual(R.checks.map(c => c.kind), ['rest', 'rest', 'in', 'in', 'rest', 'rest', 'in', 'in']); assert.deepEqual([...new Set(ideaLine(R, 'call').map(n => Math.floor(n.start / 48)))], [0, 1, 4, 5]);
  const was = []; assert.equal(score(R, was).pct, 0, 'nothing played is not a pass'); for (const b of [2, 3, 6, 7]) hearNote(R, was, 69, b * 48 + 4, 60);
  assert.equal(score(R, was).pct, 1); hearNote(R, was, 69, 4 * 48, 60); assert.equal(score(R, was).right, 8, 'a phrase may end on the next beat 1'); hearNote(R, was, 69, 4 * 48 + 20, 60); assert.equal(score(R, was).right, 7);
  const early = []; for (const b of [2, 3, 6, 7]) hearNote(R, early, 69, b * 48 - (b % 4 === 2 ? 3 : -4), 60);
  assert.equal(score(R, early).right, 8, 'an answer that starts a little before its bar is the answer, not noise over the call'); hearNote(R, early, 69, 48 + 20, 60); assert.equal(score(R, early).right, 7);
  const Q = round(stepsOf(two, 'modal', 'space').find(s => s.id === 'c:IIm7'), two, C, 'space', { laps: 1 });
  assert.deepEqual(Q.checks.map(c => c.kind), ['in', 'rest', 'in', 'rest', 'in', 'rest', 'in', 'rest']); assert.deepEqual([...new Set(ideaLine(Q, 'space').map(n => Math.floor(n.start / 48)))], [0, 2, 4, 6]);
}
{ // only the chord of rung 3 is asked
  const R = round(stepsOf(blues, 'jazz', 'guide').find(s => s.id === 'f:IV7'), blues, A, 'guide');
  assert.deepEqual([...new Set(R.checks.map(c => c.bar % 12))], [1, 4, 5, 9]); assert.equal(checkAt(R, 3 * 48 + 5), -1); assert.equal(hearNote(R, [], 69, 3 * 48, 50), -1);
}

// ---- from one day to the next: passed today, confirmed on another day, first try; then further and further apart.
{
  let e = record(undefined, 0.5, 100); assert.deepEqual([stateOf(undefined, 100), stateOf(e, 100), e.best], ['new', 'tried', 0.5]);
  e = record(e, 0.8, 100); assert.deepEqual([stateOf(e, 100), e.due], ['today', 101]); assert.equal(PASS, 0.8);
  e = record(e, 0.2, 100); assert.equal(stateOf(e, 100), 'today', 'the same day does not undo it'); assert.equal(stateOf(e, 101), 'due');
  const lost = record(e, 0.6, 101); assert.equal(stateOf(lost, 101), 'tried'); assert.equal(stateOf(record(lost, 1, 101), 101), 'today');
  e = record(e, 1, 103); assert.deepEqual([stateOf(e, 103), e.due - 103], ['kept', REVIEW[1]]);
  const apart = []; for (let k = 0; k < 5; k++) { const d = e.due; e = record(e, 1, d); apart.push(e.due - d); } assert.deepEqual(apart, [7, 21, 60, 60, 60]);
  const log = { 'a|b|c|d|e': { box: 1, due: 90, day: 89 }, 'a|b|c|d|f': { box: 2, due: 80, day: 70 }, 'a|b|c|d|g': { box: 1, due: 101, day: 100 }, bad: { box: 1, due: 1, day: 1 }, 'a|b|c|d|h': { box: 'x' } };
  assert.deepEqual(Object.keys(cleanLog(log)), ['a|b|c|d|g', 'a|b|c|d|e', 'a|b|c|d|f']); assert.deepEqual(dueIn(cleanLog(log), 100), ['a|b|c|d|f', 'a|b|c|d|e']);
  assert.deepEqual([cleanLog(null), cleanLog([]), cleanLog('x')], [{}, {}, {}]); assert.equal(Object.keys(cleanLog(log, 1)).length, 1);
  assert.equal(dayOf(new Date(2026, 11, 25, 0, 5)) - dayOf(new Date(2026, 11, 24, 23, 55)), 1, 'the day changes at midnight here');
}

// The training's own drums have the shape of the Looper's, and every language's beat exists.
const { BEATS } = await import('../../web/looper_view.js');
for (const b of Object.values(MORE_BEATS)) { assert.ok(b.rows.length <= 9 && b.rows.every(r => r === '' || /^[x.]{16}$/.test(r))); }
for (const L of LANGS) assert.ok(MORE_BEATS[L.beat] || BEATS[L.beat], L.beat);
for (const t of [...texts, ...Object.keys(MORE_BEATS)]) { const out = tr(t); assert.ok(out && (out !== t || ['Jazz', 'Blues', 'Modal', 'Swing'].includes(t)), `no Portuguese for: ${t}`); assert.ok(!/\b(the|and|with|from|goes)\b/i.test(out), `English left in: ${out}`); }
console.log(`Training: ${rounds} rounds (every progression, key, language, idea and rung), the changes, how notes are judged, the example, the reviews and ${texts.size} texts in Portuguese checked`);
