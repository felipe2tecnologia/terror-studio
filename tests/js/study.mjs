// The Study page and the site's instrument: the piano and bass voices and how a chord is voiced, the keyboard drawing,
// the chords the Looper plays with the drums, the circle of fifths, the timing practice (grid, numbers, note attacks)
// and the ear training's questions.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root = new URL('../../web/', import.meta.url);
const app = await fs.readFile(new URL('app.js', root), 'utf8');
const version = app.match(/export const VERSION = '([^']+)'/)[1];
const load = name => import(new URL(`${name}?v=${version}`, root));
const keys = await load('keys.js'), piano = await load('piano.js'), circle = await load('circle.js'), timing = await load('timing.js'), ear = await load('ear.js');
const { LoopEngine } = await load('looper_engine.js');
const { fieldChords, chordOf, keyName } = await load('harmony.js');
const mod = (n, m) => ((n % m) + m) % m;
const pcs = list => [...new Set(list.map(m => mod(m, 12)))].sort((a, b) => a - b);

// ---- the instrument
assert.equal(keys.hz(69), 440); assert.ok(Math.abs(keys.hz(60) - 261.63) < 0.01);
assert.equal(keys.midiName(60), 'C4'); assert.equal(keys.midiName(42), 'F#2'); assert.equal(keys.midiName(70), 'Bb4');
assert.equal(keys.chordNoteName(68, [{ pc: 8, name: 'G#' }]), 'G#4'); assert.equal(keys.chordNoteName(59, [{ pc: 11, name: 'Cb' }]), 'Cb4'); assert.equal(keys.chordNoteName(60, [{ pc: 0, name: 'B#' }]), 'B#3'); assert.equal(keys.chordNoteName(70, []), 'Bb4');
for (let root = 0; root < 12; root++) for (const iv of [[0, 4, 7], [0, 3, 7, 10], [0, 4, 7, 11, 2]]) {
  const want = iv.map(i => mod(root + i, 12)), v = keys.voicing(want, root);
  assert.deepEqual(pcs(v.notes), [...want].sort((a, b) => a - b), `every chord tone is played (root ${root})`);
  assert.ok(v.notes.every((m, i) => i === 0 || m > v.notes[i - 1]), 'ascending');
  assert.ok(v.notes[0] >= 50 && v.notes[v.notes.length - 1] <= 79, `around middle C: ${v.notes}`);
  assert.ok(v.notes[v.notes.length - 1] - v.notes[0] < 24, 'close position');
  assert.equal(mod(v.bass, 12), root); assert.ok(v.bass >= 36 && v.bass < 48, 'the bass an octave and more below');
}
assert.equal(mod(keys.voicing([0, 4, 7], 4).bass, 12), 4, 'an inversion keeps its bass note');
// From chord to chord the hand moves little: the I–VIm–IIm–V of C stays within a fourth of where it started.
const prog = [0, 5, 1, 4].map(d => fieldChords(0, 'major', true)[d]), vo = keys.voicings(prog), centre = v => v.notes.reduce((a, b) => a + b, 0) / v.notes.length;
for (let i = 1; i < vo.length; i++) assert.ok(Math.abs(centre(vo[i]) - centre(vo[i - 1])) <= 5, `voice leading ${i}: ${vo[i - 1].notes} -> ${vo[i].notes}`);
{
  const v = new keys.Voice(57, 8000, { kind: 'keys' }); let peak = 0, n = 0, x;
  while ((x = v.next()) !== null && n < 8000 * 20) { peak = Math.max(peak, Math.abs(x)); n++; if (n === 4000) v.release(0.05); }
  assert.ok(peak > 0.05 && peak < 1, `a note sounds and stays under full scale (${peak})`);
  assert.ok(n >= 4000 && n < 4000 + 8000 * 0.06, 'a released note fades within its release time');
  const b = new keys.Voice(36, 8000, { kind: 'bass' }); let m = 0; while (b.next() !== null) m++;
  assert.ok(m > 8000 && m < 8000 * 8, 'a bass note dies away by itself');
}
{
  const out = keys.render(keys.chordEvents(keys.voicing([0, 4, 7], 0), 0, 1), 8000, 3);
  assert.equal(out.length, 24000); const peak = out.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
  assert.ok(peak > 0.1 && peak <= 0.9 + 1e-6, `rendered chord level ${peak}`);
  assert.ok(Math.abs(out[23999]) < 1e-3, 'released and quiet at the end');
}

// ---- the keyboard drawing
{
  const { svg } = piano.pianoSvg({ from: 48, to: 59, marks: new Map([[48, { role: 'root', label: '1' }], [51, { role: 'chord', label: 'b3' }]]) });
  assert.equal((svg.match(/class="pkw/g) || []).length, 7); assert.equal((svg.match(/class="pkb/g) || []).length, 5);
  assert.ok(svg.includes('data-midi="48"') && svg.includes('data-midi="51"'));
  assert.equal((svg.match(/class="hmdot /g) || []).length, 2); assert.ok(svg.includes('>b3<') && svg.includes('>C3<'));
  assert.ok(piano.isWhite(60) && !piano.isWhite(61));
}

// ---- the Looper plays the chords of a progression with the drums, on beats 1 and 3
{
  const RATE = 8000, e = new LoopEngine(RATE, 2);
  e.setTempo({ bpm: 120, beats: 4, fixedBars: 2 });
  e.drumStart(0); e.setChords([{ notes: [60, 64, 67], bass: 36 }, { notes: [62, 65, 69], bass: 38 }]);
  assert.equal(e.snapshot().chords, 2);
  const bar = e.barFrames(), out = [];
  const run = to => { while (e.t < to) { const o = [new Float32Array(64), new Float32Array(64)]; e.process([], o, 64); out.push(...o[0]); } };
  run(2 * bar + 200);
  const rms = (a, b) => Math.sqrt(out.slice(a, b).reduce((s, x) => s + x * x, 0) / (b - a));
  assert.ok(rms(0, bar) > 0.01, 'the chords sound with the drums (no drum hits in the pattern)');
  assert.ok(rms(bar + 10, bar + 400) > rms(bar - 400, bar - 10), 'a new chord is struck at the bar');
  // Without the chords switched on, nothing sounds (the pattern is empty).
  e.setTempo({ chords: false }); out.length = 0; run(e.t + bar);
  assert.ok(rms(Math.round(0.1 * RATE), out.length) < 1e-4, 'chords off: silence once the last ones fade');
  // Kept with the session, and gone with Clear the section.
  const saved = e.serialize(); assert.deepEqual(saved.sections[0].chords.map(c => c.bass), [36, 38]);
  const f = new LoopEngine(RATE, 2); assert.ok(f.restore(saved)); assert.equal(f.snapshot().chords, 2);
  e.clearAll(); assert.equal(e.snapshot().chords, 0);
  // Bad data is left out rather than played.
  e.setChords([{ notes: [60, 'x', 500], bass: -3 }]); assert.deepEqual(e.sec.chords, [{ notes: [60], bass: null }]);
  e.setChords([]); assert.equal(e.sec.chords, null);
}

// ---- the circle of fifths
{
  assert.deepEqual(circle.OUTER.map((n, p) => keyName(circle.pcOf(p), 'major')), circle.OUTER, 'the outer ring spells the keys as the Harmony page does');
  for (let p = 0; p < 12; p++) {
    assert.equal(circle.posOf(circle.pcOf(p)), p);
    const s = circle.signature(p), n = s.sharps || s.flats;
    assert.equal(s.notes.length, n); if (p <= 6) assert.equal(s.sharps, p); if (p >= 6) assert.equal(s.flats, 12 - p);
    // The slice's chords are the chords of the key: same roots and kinds as the Harmony page gives.
    const k = circle.keyAt(p), field = fieldChords(k.tonic, 'major', false);
    for (const x of circle.slice(p)) {
      const c = field[x.d], pc = x.ring === 'outer' ? circle.pcOf(x.pos) : circle.minorPc(x.pos);
      assert.equal(c.root.pc, pc, `${k.name} ${x.label}`);
      assert.equal(x.ring === 'inner', c.quality === 'm', `${k.name} ${x.label} ring`);
    }
    // A minor key's slice: Im inside, bIII outside at the same place.
    const m = circle.keyAt(p, 'minor'), mf = fieldChords(m.tonic, 'minor', false);
    for (const x of circle.slice(p, 'minor')) assert.equal(mf[x.d].root.pc, x.ring === 'outer' ? circle.pcOf(x.pos) : circle.minorPc(x.pos), `${m.name} ${x.label}`);
  }
  assert.deepEqual(circle.slice(0).map(x => `${x.label}@${x.ring}${x.pos}`), ['I@outer0', 'IV@outer11', 'V@outer1', 'IIm@inner11', 'VIm@inner0', 'IIIm@inner1', 'VII°@outer5']);
  assert.deepEqual(circle.dominants(0).map(d => `${d.name}>${d.target}`), ['C7>F', 'D7>G', 'A7>Dm', 'E7>Am', 'B7>Em']);
  assert.deepEqual(circle.dominants(1).map(d => d.name), ['G7', 'A7', 'E7', 'B7', 'F#7']);
  assert.deepEqual(circle.neighbours(0), { sharp: { pos: 1, name: 'G', from: 'F', to: 'F#' }, flat: { pos: 11, name: 'F', from: 'B', to: 'Bb' } });
  assert.deepEqual(circle.neighbours(3).sharp, { pos: 4, name: 'E', from: 'D', to: 'D#' });
  assert.equal(circle.signatureLabel(0), '0'); assert.equal(circle.signatureLabel(2), '2#'); assert.equal(circle.signatureLabel(6), '6# / 6b'); assert.equal(circle.signatureLabel(9), '3b');
  assert.equal(circle.keyAt(0, 'minor').name, 'Am'); assert.equal(circle.keyAt(9, 'minor').name, 'Cm'); assert.equal(circle.keyAt(6).name, 'F#');
  const names = (t, f, id) => circle.circleChords(t, f, circle.CIRCLE_PROGS[f].find(p => p.id === id)).map(c => c.name).join(' ');
  assert.equal(names(0, 'major', 'circle'), 'C7M F7M Bm7(b5) Em7 Am7 Dm7 G7 C7M');
  assert.equal(names(9, 'minor', 'circle'), 'Am7 Dm7 G7 C7M F7M Bm7(b5) E7 Am7');
  assert.equal(names(7, 'major', 'cadence'), 'G C D G'); assert.equal(names(4, 'minor', 'cadence'), 'Em Am B Em', 'the V of a minor key is major (harmonic minor)');
}

// ---- timing practice
{
  assert.deepEqual(timing.nearestGrid(1012, 1000, 250), { idx: 0, err: 12 });
  assert.deepEqual(timing.nearestGrid(1240, 1000, 250), { idx: 1, err: -10 });
  assert.equal(timing.verdict(9), 'on'); assert.equal(timing.verdict(-15), 'early'); assert.equal(timing.verdict(22), 'late');
  const s = timing.stats([-10, 0, 10, 20]);
  assert.equal(s.n, 4); assert.equal(s.mean, 5); assert.ok(Math.abs(s.sd - Math.sqrt(125)) < 1e-9); assert.equal(s.abs, 10); assert.equal(s.in10, 0.75); assert.equal(s.in20, 1);
  assert.equal(s.score, Math.round(100 * (0.75 + 1 + 0.75 + 0.5) / 4));
  assert.equal(timing.stats([]).score, 0); assert.equal(timing.stats([0, 0]).score, 100); assert.equal(timing.stats([80]).score, 0);
  assert.equal(timing.median([5, 1, 9]), 5); assert.equal(timing.median([4, 1, 9, 2]), 3);
  assert.equal(timing.pieceOf(36), 'kick'); assert.equal(timing.pieceOf(38), 'snare'); assert.equal(timing.pieceOf(42), 'hihat'); assert.equal(timing.pieceOf(48), 'tom'); assert.equal(timing.pieceOf(49), 'cymbal'); assert.equal(timing.pieceOf(60), 'other');
  const by = timing.byPiece([{ piece: 'kick', err: 4 }, { piece: 'kick', err: -4 }, { piece: 'snare', err: 12 }]);
  assert.deepEqual(Object.keys(by), ['all', 'kick', 'snare']); assert.equal(by.kick.mean, 0); assert.equal(by.all.n, 3);
  assert.ok(timing.clickOn(-1, 'gap') && timing.clickOn(0, 'gap') && timing.clickOn(1, 'gap') && !timing.clickOn(2, 'gap') && !timing.clickOn(3, 'gap') && timing.clickOn(4, 'gap') && timing.clickOn(3, 'all'));
  // The track: every note of a run in order, and what happened to each one.
  const notes8 = timing.runNotes(8, 2);   // 8 bars of eighths
  assert.equal(notes8.length, 64); assert.deepEqual(notes8[9], { i: 9, bar: 1, beat: 0, k: 1, at: 4.5 });
  const trip = timing.runNotes(1, 3); assert.equal(trip.length, 12); assert.equal(trip[4].beat, 1); assert.equal(trip[4].k, 1); assert.ok(Math.abs(trip[4].at - 4 / 3) < 1e-9);
  assert.deepEqual(timing.noteStates([{ idx: 0, err: 3 }, { idx: 1, err: -25 }, { idx: 1, err: 6 }, { idx: 3, err: 18 }, { idx: 9, err: 0 }, { idx: -1, err: 0 }], 4), ['on', 'on', 'miss', 'late'], 'the best hit of a note counts; outside the run is left out');
  // Note attacks: plucked notes over a little noise are found within a millisecond, and the noise alone gives none.
  const RATE = 44100, N = RATE * 3, buf = new Float32Array(N); let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  for (let i = 0; i < N; i++) buf[i] = rnd() * 0.004;
  const quiet = new timing.OnsetDetector(RATE); assert.deepEqual(quiet.process(buf.slice(0, RATE)), [], 'noise alone');
  const at = [0.5, 0.9, 1.3, 1.62, 2.2];
  for (const s0 of at) { const st = Math.round(s0 * RATE); for (let i = 0; i < RATE * 0.35 && st + i < N; i++) { const t = i / RATE; buf[st + i] += 0.25 * Math.exp(-t / 0.15) * (Math.sin(2 * Math.PI * 147 * t) + 0.5 * Math.sin(2 * Math.PI * 294 * t) + 0.2 * Math.sin(2 * Math.PI * 441 * t)); } }
  const d = new timing.OnsetDetector(RATE), found = [];
  for (let i = 0; i < N; i += 128) found.push(...d.process(buf.subarray(i, i + 128), i));
  assert.equal(found.length, at.length, `one attack per note: ${found.map(f => (f / RATE).toFixed(3))}`);
  found.forEach((f, i) => assert.ok(Math.abs(f / RATE - at[i]) < 0.002, `attack ${i} at ${f / RATE}`));
  // Legato eighths at 120 bpm: every note rings into the next one and swells (two close partials beat), as on the GP-5
  // recording where the old finder missed 18 notes of 63 (here it misses 4 of 10); with the wait taken from the tempo
  // every note is found once. In a wash this thick a mark can land up to 12 ms early (measured), hence the 15 ms.
  const L = new Float32Array(RATE * 3.2), legato = Array.from({ length: 10 }, (_, k) => 0.3 + k * 0.25), pitch = [110, 147, 165, 196, 220];
  for (let i = 0; i < L.length; i++) L[i] = rnd() * 0.004;
  legato.forEach((s0, k) => { const st = Math.round(s0 * RATE), f0 = pitch[k % pitch.length]; for (let i = 0; st + i < L.length; i++) { const t = i / RATE; L[st + i] += 0.2 * Math.exp(-t / 0.4) * (Math.sin(2 * Math.PI * f0 * t) + 0.4 * Math.sin(2 * Math.PI * 3 * f0 * t) + 0.4 * Math.sin(2 * Math.PI * (3 * f0 + 7) * t)); } });
  const ld = new timing.OnsetDetector(RATE, { holdMs: Math.max(50, Math.min(200, 0.45 * 250)) }), lf = [];
  for (let i = 0; i < L.length; i += 128) lf.push(...ld.process(L.subarray(i, i + 128), i));
  assert.equal(lf.length, legato.length, `legato: one attack per note: ${lf.map(f => (f / RATE).toFixed(3))}`);
  lf.forEach((f, i) => assert.ok(Math.abs(f / RATE - legato[i]) < 0.015, `legato attack ${i} at ${f / RATE}`));
}

// ---- ear training
{
  let seed = 3; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (const kind of ear.EXERCISES) for (const level of [1, 2, 3]) for (let i = 0; i < 40; i++) {
    const q = ear.question(kind, level, { dir: 'mixed' }, rnd);
    assert.equal(q.kind, kind); assert.equal(q.level, level);
    assert.ok(q.events.length && q.events.every(e => Number.isFinite(e.at) && e.midi >= 24 && e.midi <= 96), `${kind} ${level}: playable notes`);
    if (kind === 'intervals') { assert.ok(q.choices.includes(q.answer)); assert.equal(Math.abs(q.notes[1] - q.notes[0]), q.answer); assert.ok(['up', 'down', 'together'].includes(q.dir)); }
    if (kind === 'chords') { assert.ok(q.choices.includes(q.answer)); assert.deepEqual(q.notes.map(m => m - q.root), ear.CHORD_TYPES[q.answer].iv); }
    if (kind === 'degrees') {
      assert.ok(q.choices.includes(q.answer));
      const want = fieldChords(q.tonic, 'major', false)[q.answer];
      assert.deepEqual(pcs(q.notes), pcs(want.tones.map(t => t.pc)), 'the last chord is the degree asked');
      assert.equal(Math.max(...q.events.map(e => e.at)) > 3, true, 'after the cadence');
    }
    if (kind === 'echo') {
      assert.equal(q.answer.length, level); assert.equal(q.names.length, level);
      const scale = chordOf(q.tonic, 'major', { d: 0 }).scale.notes.map(n => n.pc);
      assert.ok(q.answer.every(pc => scale.includes(pc)), 'notes of the key');
      if (level === 1) assert.ok([0, 2, 4].includes(q.degrees[0]), 'level 1: root, 3rd or 5th');
    }
    if (kind === 'over') {
      assert.ok(q.choices.includes(q.answer)); assert.ok(q.note > Math.max(...q.notes.slice(1)), 'the note above the chord');
      const name = ear.answerName(q, q.answer), st = { 1: 0, 9: 2, 3: 4, 11: 5, 5: 7, 13: 9, 7: 11 }[q.answer] + (name[0] === 'b' ? -1 : name[0] === '#' ? 1 : 0);
      assert.equal(((q.note - q.root) % 12 + 12) % 12, st, `${name} over ${q.type}`); assert.ok(ear.overFeel(q));
    }
    if (kind !== 'echo') { assert.ok(ear.check(q, q.answer)); const other = q.choices.find(c => c !== q.answer); if (other !== undefined) { assert.ok(!ear.check(q, other)); assert.ok(ear.alternative(q, other).events.length); } }
  }
  const up = ear.question('intervals', 3, { dir: 'down' }, rnd); assert.ok(up.notes[0] > up.notes[1], 'down: the high note first');
  const fixed = ear.question('degrees', 3, { tonic: 7 }, rnd); assert.equal(fixed.tonic, 7); assert.equal(fixed.labels[4], 'V');
  assert.equal(ear.answerName({ kind: 'intervals' }, 7), 'Perfect 5th'); assert.equal(ear.answerName({ kind: 'chords' }, 'm7'), 'Minor 7th (m7)');
  const echo = { answer: [0, 4, 7] };
  assert.deepEqual(ear.checkEcho(echo, [48]), { done: false, ok: false, wrong: -1 });
  assert.deepEqual(ear.checkEcho(echo, [60, 52, 79]), { done: true, ok: true, wrong: -1 }, 'any octave counts');
  assert.deepEqual(ear.checkEcho(echo, [60, 53]), { done: true, ok: false, wrong: 1 });
  const f = new ear.NoteFollower(3), got = [];
  for (const m of [null, 60, 60, 60, 60, 61, 60, 60, 60, null, 60, 60, 60, 64, 64, 64]) { const x = f.push(m); if (x !== null) got.push(x); }
  assert.deepEqual(got, [60, 60, 64], 'a note counts once it holds; again only after silence or another note');
}
console.log('Study: the instrument and its voicings, the keyboard, the Looper\'s chords, the circle of fifths, timing and ear training checked.');
