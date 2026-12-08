// Melody over the Harmony page's chords (web/melody.js): what each note of a chord's scale feels like, the guide notes
// into the next chord, the arpeggio from the 3rd, the mode's colour note, a phrase over a progression and its fingering.
import assert from 'node:assert/strict';
import { chordOf, progressionChords, PROGRESSIONS } from '../../web/harmony.js';
import { LEVELS, slotsOf, totalBeats } from '../../web/rhythm.js';
import { feelings, guideLines, upperArpeggio, phrase, fingering, phraseEvents, MODE_INFO, degreeName, FEEL_KINDS, GUITAR_OPEN } from '../../web/melody.js';

const mod = (n, m) => ((n % m) + m) % m;
const kinds = c => Object.fromEntries(feelings(c).map(f => [f.deg, f.kind]));

// Feelings: in C major, over C7M the 4th clashes and the 7th leans up to the root; over G7 the 4th clashes too
// (a half step above the 3rd); over Dm7 the 6th (Dorian) is the mode's colour, not a clash.
const C = chordOf(0, 'major', { d: 0 }), Dm = chordOf(0, 'major', { d: 1 }), G7 = chordOf(0, 'major', { d: 4 });
assert.deepEqual(kinds(C), { 1: 'rest', 2: 'color', 3: 'chord', 4: 'avoid', 5: 'chord', 6: 'color', 7: 'guide' });
assert.equal(kinds(G7)[4], 'avoid'); assert.equal(kinds(G7).b7, 'guide');
const dor = feelings(Dm).find(f => f.deg === '6'); assert.equal(dor.kind, 'color'); assert.ok(dor.colour, "the Dorian's 6th is its colour note");
assert.ok(feelings(C).every(f => FEEL_KINDS.includes(f.kind) && f.text), 'every note has a kind and a text');
// The V7 of A minor (Phrygian dominant): its b9 and b13 pull into the next chord.
const E7 = chordOf(9, 'minor', { d: 4, q: '7' }), e7 = kinds(E7);
assert.equal(E7.scale.mode, 'Phrygian dominant'); assert.equal(e7.b2, 'pull'); assert.equal(e7.b6, 'pull');
// Every mode has a colour note found in its scale.
for (const field of ['major', 'minor']) for (let d = 0; d < 7; d++) {
  const c = chordOf(5, field, { d }), info = MODE_INFO[c.scale.mode];
  assert.ok(info && c.scale.notes.some(n => n.iv === info.color), `${c.name}: the colour note of ${c.scale.mode}`);
}
assert.equal(degreeName('b13'), 'b6'); assert.equal(degreeName('#11'), '#4'); assert.equal(degreeName('9'), '2'); assert.equal(degreeName('b3'), 'b3');

// Guide notes: II–V–I in C. Dm7's 7th (C) falls a half step onto G7's 3rd (B); its 3rd (F) stays as G7's 7th; then
// G7's 7th (F) falls onto C's 3rd (E) and G7's 3rd (B) stays as C7M's 7th.
const fmt = gl => gl.map(g => `${g.from.name}${g.to.name}${g.st}`).join(' ');
assert.equal(fmt(guideLines(Dm, G7)), 'FF0 CB-1');
assert.equal(fmt(guideLines(G7, C)), 'BB0 FE-1');
assert.deepEqual(guideLines(C, null), []);

// The arpeggio from the 3rd: Em7 over C7M, F7M over Dm7, Bm7(b5) over G7.
assert.equal(upperArpeggio(C).name, 'Em7'); assert.equal(upperArpeggio(Dm).name, 'F7M'); assert.equal(upperArpeggio(G7).name, 'Bm7(b5)');
assert.deepEqual(upperArpeggio(C).notes.map(n => n.iv), ['3', '5', '7', '9']);

// A phrase, in every rhythm and with chords of 2, 4 and 8 beats: each chord starts on a 3rd or 7th of it (on its
// beat 1, or held over from half a beat before in syncopation), its last note leads into the next chord's target
// (at most two half steps from it, never on it), the next target is not played before its time, no clashing note,
// nothing outside the range, nothing overlapping, and the rhythm of each level.
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const SPOTS = { quarters: [0], eighths: [0, 6], mixed: [0, 6], sync: [0, 6], swing: [0, 4, 6, 8], space: [0, 6] };
let ants = 0, rests = 0, trips = 0;
for (const { id: level } of LEVELS) for (const field of ['major', 'minor']) for (const p of PROGRESSIONS[field]) for (const tonic of [0, 4, 9]) for (const tetrad of [true, false]) {
  const chords = progressionChords(tonic, field, p, tetrad), beats = chords.map((_, i) => (tonic === 4 ? [4, 2, 8, 4][i % 4] : 4));
  const notes = phrase(chords, { rnd, level, beats }), slots = slotsOf(beats), T = totalBeats(slots) * 12, tag = `${level} ${p.id} ${tonic}`;
  notes.forEach((x, k) => {
    assert.ok(x.midi >= 55 && x.midi <= 79, `${tag}: in range`);
    assert.ok(SPOTS[level].includes(x.at % 12), `${tag}: a note at tick ${x.at}`);
    if (k) assert.ok(notes[k - 1].start + notes[k - 1].dur <= x.start, `${tag}: no overlap`);
    if (k && notes[k - 1].start + notes[k - 1].dur < x.start) rests++;
    if (x.at % 12 === 4) trips++;
  });
  assert.ok(notes[notes.length - 1].start + notes[notes.length - 1].dur <= T);
  if (level === 'quarters') assert.equal(notes.length, beats.reduce((a, b) => a + b, 0), `${tag}: one note a beat`);
  if (level === 'eighths') assert.equal(notes.length, beats.reduce((a, b) => a + b, 0) * 2, `${tag}: two notes a beat`);
  chords.forEach((c, i) => {
    const s0 = slots[i].start * 12, own = notes.filter(x => x.bar === i), held = notes.find(x => x.bar === i - 1 && x.ant);
    const nt = notes.find(x => x.bar === (i + 1) % chords.length && x.at === 0) || notes.find(x => x.bar === i && x.ant);
    const guide = c.tones.filter(t => /^[b#]?[37]$/.test(t.iv)).map(t => t.pc), pool = guide.length ? guide : c.tones.map(t => t.pc);
    const first = own[0]?.at === 0 ? own[0] : held;
    assert.ok(first && pool.includes(first.pc) && first.role === 'target', `${tag} chord ${i}: starts on a guide note of ${c.name}`);
    if (first === held) { ants++; assert.equal(held.start, s0 - 6); assert.ok(held.start + held.dur > s0, 'held over the change'); }
    const played = own.filter(x => !x.ant), last = played[played.length - 1];
    if (played.length > (first === held ? 0 : 1)) {
      assert.equal(last.role, 'approach', `${tag} chord ${i}: ends on an approach`);
      assert.ok(Math.abs(last.midi - nt.midi) <= 2 && last.midi !== nt.midi, `${tag} chord ${i}: the approach leads into the next target`);
    }
    const avoid = feelings(c).filter(f => f.kind === 'avoid').map(f => f.note.pc);
    for (const x of own.filter(x => x.role === 'chord' || x.role === 'scale')) {
      assert.ok(!avoid.includes(x.pc), `${tag} chord ${i}: no clash`);
      assert.ok(x.midi !== nt.midi, `${tag} chord ${i}: the next target is kept for its own beat`);
    }
  });
  // Every note on the neck, at the right pitch, the hand moving little.
  const placed = fingering(notes);
  placed.forEach(x => { assert.ok(x.string >= 0 && x.fret >= 0 && x.fret <= 15); assert.equal(GUITAR_OPEN[x.string] + x.fret, x.midi); });
  for (let i = 1; i < placed.length; i++) if (placed[i].fret && placed[i - 1].fret) assert.ok(Math.abs(placed[i].fret - placed[i - 1].fret) <= 7, `${tag}: no leap of the hand`);
}
assert.ok(ants > 50 && rests > 50 && trips > 50, `anticipations ${ants}, rests ${rests}, triplets ${trips}`);
assert.deepEqual(phrase([]), []);
// Another seed gives another phrase; the same seed the same one.
const ii = progressionChords(0, 'major', PROGRESSIONS.major.find(x => x.id === 'iivi'));
const run = s => { let z = s; return phrase(ii, { rnd: () => { z = (z * 16807) % 2147483647; return z / 2147483647; } }).map(x => x.midi).join(); };
assert.equal(run(5), run(5)); assert.notEqual(run(5), run(77));
// The phrase as notes to play: the lead voice, at its time; with swing the "and" falls two thirds into the beat.
const ev = phraseEvents(phrase(ii, { rnd }), 0.5);
assert.equal(ev.length, 16); assert.equal(ev[5].at, 2.5); assert.ok(ev.every(e => e.kind === 'lead'));
const sw = phraseEvents(phrase(ii, { rnd, level: 'eighths' }), 0.6, true);
assert.ok(Math.abs(sw[1].at - 0.4) < 1e-9 && Math.abs(sw[2].at - 0.6) < 1e-9, 'swung eighths');

console.log('Melody: feelings over every chord, modes and colour notes, guide notes, the arpeggio from the 3rd, phrases in every rhythm over every progression in three keys (chords of 2, 4 and 8 beats) and their fingering checked.');
