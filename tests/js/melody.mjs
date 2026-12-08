// Melody over the Harmony page's chords (web/melody.js): what each note of a chord's scale feels like, the guide notes
// into the next chord, the arpeggio from the 3rd, the mode's colour note, a phrase over a progression and its fingering.
import assert from 'node:assert/strict';
import { chordOf, progressionChords, PROGRESSIONS } from '../../web/harmony.js';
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

// A phrase: four notes a bar, beat 1 a 3rd or 7th of the bar's chord, beat 4 at most two half steps from the next
// bar's beat 1 (the first bar's after the last), nothing outside the range, no clashing note held on beat 3.
let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const field of ['major', 'minor']) for (const p of PROGRESSIONS[field]) for (const tonic of [0, 4, 9]) for (const tetrad of [true, false]) {
  const chords = progressionChords(tonic, field, p, tetrad), notes = phrase(chords, { rnd });
  assert.equal(notes.length, chords.length * 4, `${p.id}: four notes a bar`);
  notes.forEach(x => assert.ok(x.midi >= 55 && x.midi <= 79, `${p.id}: in range`));
  chords.forEach((c, i) => {
    const bar = notes.filter(x => x.bar === i), next = notes.find(x => x.bar === (i + 1) % chords.length && x.beat === 0);
    const guide = c.tones.filter(t => /^[b#]?[37]$/.test(t.iv)).map(t => t.pc);
    assert.ok((guide.length ? guide : c.tones.map(t => t.pc)).includes(bar[0].pc), `${p.id} bar ${i}: beat 1 a guide note of ${c.name}`);
    assert.equal(bar[0].role, 'target');
    assert.ok(Math.abs(bar[3].midi - next.midi) <= 2 && bar[3].midi !== next.midi, `${p.id} bar ${i}: beat 4 leads into the next target`);
    const avoid = feelings(c).filter(f => f.kind === 'avoid').map(f => f.note.pc);
    assert.ok(!avoid.includes(bar[2].pc), `${p.id} bar ${i}: no clash on beat 3`);
    assert.ok(c.tones.some(t => t.pc === bar[1].pc), `${p.id} bar ${i}: beat 2 a chord note`);
    assert.ok(bar[1].midi !== next.midi && bar[2].midi !== next.midi, `${p.id} bar ${i}: the next bar's note is kept for its beat 1`);
  });
  // Every note on the neck, at the right pitch, the hand moving little.
  const placed = fingering(notes);
  placed.forEach(x => { assert.ok(x.string >= 0 && x.fret >= 0 && x.fret <= 15); assert.equal(GUITAR_OPEN[x.string] + x.fret, x.midi); });
  for (let i = 1; i < placed.length; i++) if (placed[i].fret && placed[i - 1].fret) assert.ok(Math.abs(placed[i].fret - placed[i - 1].fret) <= 7, `${p.id}: no leap of the hand`);
}
assert.deepEqual(phrase([]), []);
// Another seed gives another phrase; the same seed the same one.
const ii = progressionChords(0, 'major', PROGRESSIONS.major.find(x => x.id === 'iivi'));
const run = s => { let z = s; return phrase(ii, { rnd: () => { z = (z * 16807) % 2147483647; return z / 2147483647; } }).map(x => x.midi).join(); };
assert.equal(run(5), run(5)); assert.notEqual(run(5), run(77));
// The phrase as notes to play: one per beat, the lead voice.
const ev = phraseEvents(phrase(ii, { rnd }), 0.5);
assert.equal(ev.length, 16); assert.equal(ev[5].at, 2.5); assert.ok(ev.every(e => e.kind === 'lead'));

console.log('Melody: feelings over every chord, modes and colour notes, guide notes, the arpeggio from the 3rd, phrases over every progression in three keys and their fingering checked.');
